use crate::codec;
use bevy::prelude::Resource;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Write},
    net::{SocketAddr, TcpStream},
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
        mpsc::{SyncSender, sync_channel},
    },
    time::Duration,
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SavedView {
    pub schema: String,
    pub projection_id: String,
    pub release_ref: String,
    pub cutoff: String,
    pub product: String,
    pub selected_id: Option<String>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub read:Option<crate::saved_read::SavedRead>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub scientific:Option<crate::saved_scientific::SavedScientific>,
    #[serde(default,skip_serializing_if="Option::is_none")]
    pub graph:Option<crate::saved_graph::SavedGraph>,
}
#[derive(Resource, Default)]
pub struct Investigation {
    pub projection: Option<Value>,
    pub previous_projection: Option<Value>,
    pub selected_id: Option<String>,
    pub generation: u64,
    pub loading: bool,
    pub selection_stale: bool,
    pub error: Option<String>,
}
impl Investigation {
    pub fn accept(&mut self, generation: u64, response: Result<Value, String>) {
        if generation != self.generation {
            return;
        }
        self.loading = false;
        match response {
            Ok(v) => {
                let rows = v["rows"].as_array();
                let same_product=self.projection.as_ref().is_some_and(|old|old["parameters"][0]["value"]==v["parameters"][0]["value"]);
                let missing=self.selected_id.is_some()&&!rows.is_some_and(|r|r.iter().any(|x|x["id"].as_str()==self.selected_id.as_deref()));
                self.selection_stale=same_product&&missing;
                if !same_product||self.selected_id.is_none(){self.selected_id=rows.and_then(|r|r.first()).and_then(|r|r["id"].as_str()).map(str::to_owned);self.selection_stale=false;}
                self.previous_projection=if same_product&&self.projection.as_ref().is_some_and(|old|old["dataMode"]==v["dataMode"]){self.projection.take()}else{None};
                self.projection = Some(v);
                self.error = None;
            }
            Err(e) => {
                if e == "rights_blocked" {
                    self.projection = None;
                    self.previous_projection=None;
                    self.selected_id = None;
                    self.selection_stale=false;
                }
                self.error = Some(e);
            } // Preserve last valid pinned view with visible failure.
        }
    }
    pub fn select(&mut self, id: &str) -> Result<(), String> {
        if self
            .projection
            .as_ref()
            .and_then(|p| p["rows"].as_array())
            .is_some_and(|rows| rows.iter().any(|r| r["id"] == id))
        {
            self.selected_id = Some(id.to_owned());
            self.selection_stale=false;
            Ok(())
        } else {
            Err("unknown_domain_id".into())
        }
    }
    pub fn saved(&self) -> Result<SavedView, String> {
        let p = self.projection.as_ref().ok_or("no_projection")?;
        if self.selection_stale{return Err("selection_unavailable_at_cutoff".into());}
        Ok(SavedView {
            schema: "wls.view.v1".into(),
            projection_id: text(p, "id").into(),
            release_ref: text(p, "releaseRef").into(),
            cutoff: text(p, "cutoff").into(),
            product: p["parameters"][0]["value"].as_str().unwrap_or("").into(),
            selected_id: self.selected_id.clone(),
            read:None,
            scientific:None,
            graph:None,
        })
    }
    pub fn restore(&mut self, saved: SavedView) -> Result<(), String> {
        let current = self.saved()?;
        if !matches!(saved.schema.as_str(),"wls.view.v1"|"wls.view.v2"|"wls.view.v3"|"wls.view.v4"|"wls.view.v5")
            || saved.projection_id != current.projection_id
            || saved.release_ref != current.release_ref
            || saved.cutoff != current.cutoff
            || saved.product != current.product
        {
            return Err("pinned_view_mismatch".into());
        }
        if let Some(id) = saved.selected_id {
            self.select(&id)?;
        } else {
            self.selected_id = None;
        }
        Ok(())
    }
}
pub fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().or_else(||if key=="title"{v["summary"].as_str()}else{None}).unwrap_or("unknown")
}
pub fn validate_projection(v: Value) -> Result<Value, String> {
    let recorded = v["schemaId"] == "wls.ProjectionEnvelope.v2"
        && v["schemaVersion"] == "2.0.0"
        && v["dataMode"] == "recorded"
        && v["canonicalAdmission"] == true
        && v["admissionRef"].as_str().is_some()
        && v["executionRef"].as_str().is_some()
        && v["inputCutoff"].as_str().is_some();
    if !recorded
        && (v["schemaId"] != "wls.ProjectionEnvelope.v1"
            || v["schemaVersion"] != "1.0.0"
            || v["dataMode"] != "synthetic-main"
            || v["canonicalAdmission"] != false
            || !v["admissionRef"].is_null())
    {
        return Err("unsupported_fixture_contract".into());
    }
    let rows = v["rows"].as_array().ok_or("missing_rows")?;
    if rows.len() > 100 {
        return Err("row_limit".into());
    }
    let mut ids = std::collections::HashSet::new();
    for row in rows {
        let id = row["id"].as_str().ok_or("missing_id")?;
        if !ids.insert(id) {
            return Err("duplicate_id".into());
        }
        if !(recorded && row["latitude"].is_null() && row["longitude"].is_null()) {
            let lat = row["latitude"].as_f64().ok_or("missing_latitude")?;
            let lon = row["longitude"].as_f64().ok_or("missing_longitude")?;
            if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
                return Err("invalid_coordinate".into());
            }
        }
        if row["summary"] != row["assertion"]["value"]
            || row["availableAt"] != row["assertion"]["availableAt"]
            || row["availableAt"] != row["assertion"]["clocks"]["usable"]["value"]
        {
            return Err("binding_mismatch".into());
        }
        let supports = row["assertion"]["support"]
            .as_array()
            .ok_or("missing_support")?;
        if supports.is_empty() {
            return Err("missing_support".into());
        }
        for support in supports {
            let raw = support["exactText"].as_str().ok_or("missing_exact_text")?;
            if support["digest"] != format!("sha256:{:x}", Sha256::digest(raw.as_bytes()))
                || (!recorded && row["summary"] != raw)
            {
                return Err("evidence_integrity_failed".into());
            }
            if recorded {
                let start = codec::safe_u64(&support["byteStart"]).ok_or("missing_byte_span")?;
                let end = codec::safe_u64(&support["byteEnd"]).ok_or("missing_byte_span")?;
                if end <= start
                    || end - start != raw.len() as u64
                    || support["artifactDigest"].as_str().is_none()
                    || row["admissionRef"].as_str().is_none()
                    || row["qualificationRef"].as_str().is_none()
                {
                    return Err("recorded_support_binding_failed".into());
                }
            }
        }
    }
    if v["nextCursor"] != Value::Null {
        return Err("pagination_required_not_silently_truncated".into());
    }
    Ok(v)
}
pub fn require_same_vertical_frame(a: &str, b: &str) -> Result<(), String> {
    if a != b || !matches!(a, "WGS84-ellipsoid" | "NAVD88") {
        Err("unqualified_vertical_transform".into())
    } else {
        Ok(())
    }
}
pub fn fetch(product: &str, cutoff: &str) -> Result<Value, String> {
    if !matches!(product, "corridor" | "materials" | "procurement")
        || crate::results::utc_millis(cutoff).is_none()
    {
        return Err("invalid_view_request".into());
    }
    validate_projection(fetch_read(&format!("/v1/projection?product={product}&cutoff={cutoff}&limit=100"))?)
}
pub(crate) fn fetch_saved(view:&SavedView,deadline:std::time::Instant)->Result<Value,String>{
    if !matches!(view.product.as_str(),"corridor"|"materials"|"procurement")
        ||crate::results::utc_millis(&view.cutoff).is_none(){return Err("invalid_view_request".into());}
    let id=view.projection_id.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
    let path=format!("/v1/projection?product={}&cutoff={}&limit=100&snapshot={id}",view.product,view.cutoff);
    if path.len()>4096{return Err("saved_view_request_budget".into());}
    validate_projection(http_read(&path,None,read_remaining(deadline,Duration::from_secs(2))?)?)
}
pub(crate) fn fetch_read(path:&str)->Result<Value,String>{
    if path.len()>4096||path.contains(['\r','\n'])||!(path.starts_with("/v1/projection?")||path.starts_with("/v2/findings-context?")||path.starts_with("/v1/retrieval-artifact?id=")){return Err("invalid_read_route".into());}
    http_read(path,None,Duration::from_secs(2))
}
pub(crate) fn fetch_scientific(scope:&crate::retained_science::Scope,reference:Option<&str>)->Result<Value,String>{
 fetch_scientific_before(scope,reference,std::time::Instant::now()+Duration::from_secs(10))
}
pub(crate) fn fetch_scientific_before(scope:&crate::retained_science::Scope,reference:Option<&str>,deadline:std::time::Instant)->Result<Value,String>{
 let encode=|s:&str|s.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
 let mut path=format!("/v2/scientific-context?product={}&projectionRef={}&cutoff={}",
  encode(&scope.product),encode(&scope.projection_ref),encode(&scope.cutoff));
 if let Some(r)=reference{path.push_str("&ref=");path.push_str(&encode(r));}
 if path.len()>4096{return Err("scientific_request_budget".into());}
 http_read(&path,None,read_remaining(deadline,Duration::from_secs(10))?)
}
fn read_remaining(deadline:std::time::Instant,max:Duration)->Result<Duration,String>{
 deadline.checked_duration_since(std::time::Instant::now()).filter(|d|!d.is_zero()).map(|d|d.min(max)).ok_or("saved_read_deadline".into())
}
pub(crate) fn fetch_analysis(scope:&crate::retained_science::Scope)->Result<Value,String>{
 let encode=|s:&str|s.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
 let path=format!("/v2/analysis-context?product={}&projectionRef={}&cutoff={}",
  encode(&scope.product),encode(&scope.projection_ref),encode(&scope.cutoff));
 if path.len()>4096{return Err("analysis_request_budget".into());}
 http_read(&path,None,Duration::from_secs(10))
}
pub(crate) fn fetch_graph(scope:&crate::retained_science::Scope,reference:Option<&str>,deadline:std::time::Instant)->Result<Value,String>{
 let encode=|s:&str|s.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
 let mut path=format!("/v2/domain-context?product={}&projectionRef={}&cutoff={}",encode(&scope.product),encode(&scope.projection_ref),encode(&scope.cutoff));
 if let Some(r)=reference{path.push_str("&ref=");path.push_str(&encode(r));}
 if path.len()>4096{return Err("graph_request_budget".into());}
 let timeout=read_remaining(deadline,Duration::from_secs(10))?;
 http_read(&path,None,timeout)
}
fn retrieval_artifact(reference:&str)->Result<Value,String>{
 if reference.is_empty()||reference.len()>256{return Err("retrieval_candidate_ref".into());}
 let encoded=reference.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
 let artifact=fetch_read(&format!("/v1/retrieval-artifact?id={encoded}"))?;
 if artifact["schema"]!="wls.retrieval-artifact.v1"||artifact["id"]!=reference||artifact["content_digest"].as_str()!=Some(codec::digest(&artifact["value"])?.as_str()){return Err("retrieval_candidate_binding".into());}Ok(artifact)
}
pub(crate) fn fetch_retrieval(payload:&Value,retained_only:bool)->Result<Value,String>{
    crate::retrieval_wire::validate(payload).map_err(str::to_owned)?;
    let body=serde_json::to_vec(payload).map_err(|_|"retrieval_request_json")?;
    if body.len()>16384{return Err("retrieval_request_budget".into());}
    let result=http_read(if retained_only{"/v1/retrieval/reopen"}else{"/v1/retrieval"},Some(&body),Duration::from_secs(12))?;
    crate::retrieval_wire::validate(&result).map_err(str::to_owned)?;
    let candidate=if let Some(reference)=result["outputs"][0]["ref"].as_str(){
        retrieval_artifact(reference)?
    }else{Value::Null};
    let (mapping,sidecar)=if result["evidence_packet_adapter"].is_object(){
        let a=&result["evidence_packet_adapter"];let mapping=retrieval_artifact(a["mapping_manifest_ref"].as_str().ok_or("retrieval_packet_mapping")?)?;let sidecar=retrieval_artifact(a["retrieval_sidecar_ref"].as_str().ok_or("retrieval_packet_sidecar")?)?;
        if candidate["id"]!=a["native_packet_ref"]||candidate["value"]["schema"]!="wls.evidence-packet.v1"||candidate["value"]["externalDelivery"]!=false||candidate["value"]["packetDigest"]!=a["native_packet_digest"]||mapping["value"]["schema"]!="wls.retrieval-packet-mapping.v1"||mapping["value"]["native_packet_digest"]!=a["native_packet_digest"]||sidecar["value"]["schema"]!="wls.retrieval-packet-sidecar.v1"||sidecar["value"]["native_packet_ref"]!=a["native_packet_ref"]||sidecar["value"]["native_packet_digest"]!=a["native_packet_digest"]||sidecar["value"]["mapping_manifest_ref"]!=a["mapping_manifest_ref"]{return Err("retrieval_packet_binding".into());}
        for k in ["normalized_request_ref","semantic_snapshot_ref","build_manifest_ref","current_access_attestation_ref","candidate_manifest_ref","exposure_manifest_ref"]{if sidecar["value"][k]!=result[k]{return Err("retrieval_packet_binding".into());}}(mapping,sidecar)
    }else{(Value::Null,Value::Null)};
    Ok(serde_json::json!({"schema":"wls.native-retrieval-view.v1","envelope":result,"selectedEvidence":candidate,"packetMapping":mapping,"packetSidecar":sidecar}))
}
fn query_port(value:Option<&str>)->Result<u16,String>{
    let Some(value)=value else{return Ok(8173);};
    if value.is_empty()||value.len()>5||!value.bytes().all(|b|b.is_ascii_digit()){return Err("invalid_query_port".into());}
    value.parse::<u16>().ok().filter(|p|*p>=1024).ok_or("invalid_query_port".into())
}
fn http_read(path:&str,body:Option<&[u8]>,timeout:Duration)->Result<Value,String>{
    // Trusted process configuration changes only the local port, never host,
    // route, request method, purpose or scientific owner pins.
    let configured=match std::env::var("WLS_QUERY_PORT"){
        Ok(value)=>Some(value),Err(std::env::VarError::NotPresent)=>None,
        Err(_)=>return Err("invalid_query_port".into()),
    };
    let port=query_port(configured.as_deref())?;
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let deadline = std::time::Instant::now() + timeout;
    let mut stream = TcpStream::connect_timeout(&address, timeout)
        .map_err(|_| "disconnected_fixture_service")?;
    stream
        .set_read_timeout(Some(timeout))
        .map_err(|_| "read_timeout_setup")?;
    stream
        .set_write_timeout(Some(timeout))
        .map_err(|_| "write_timeout_setup")?;
    let request=if let Some(b)=body{format!("POST {path} HTTP/1.0\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",b.len())}else{format!("GET {path} HTTP/1.0\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n")};
    stream
        .write_all(request.as_bytes())
        .map_err(|_| "fixture_write_failed")?;
    if let Some(b)=body{stream.write_all(b).map_err(|_|"retrieval_write_failed")?;}
    let mut raw = Vec::new();
    let mut chunk = [0u8; 16384];
    loop {
        let remaining = deadline
            .checked_duration_since(std::time::Instant::now())
            .ok_or("fixture_total_timeout")?;
        stream
            .set_read_timeout(Some(remaining))
            .map_err(|_| "read_timeout_setup")?;
        let count = stream.read(&mut chunk).map_err(|_| "fixture_read_failed")?;
        if count == 0 {
            break;
        }
        if raw.len() + count > 1_056_768 {
            return Err("response_size_limit".into());
        }
        raw.extend_from_slice(&chunk[..count]);
    }
    let split = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or("invalid_http")?;
    if split > 8192 {
        return Err("header_size_limit".into());
    }
    let head = std::str::from_utf8(&raw[..split]).map_err(|_| "invalid_http")?;
    if head.starts_with("HTTP/1.1 403 ") || head.starts_with("HTTP/1.0 403 ") {
        return Err("rights_blocked".into());
    }
    if !head.starts_with("HTTP/1.1 200 ") && !head.starts_with("HTTP/1.0 200 ") {
        return Err("fixture_query_refused".into());
    }
    if head.to_lowercase().contains("transfer-encoding:") {
        return Err("unsupported_http_framing".into());
    }
    let body = std::str::from_utf8(&raw[split + 4..]).map_err(|_| "invalid_utf8")?;
    codec::parse(body)
}
struct Request {
    generation: u64,
    product: String,
    cutoff: String,
}
type Response = (u64, Result<Value, String>);
#[derive(Resource)]
pub struct Bridge {
    tx: SyncSender<Request>,
    latest: Arc<Mutex<Option<Response>>>,
    generation: Arc<AtomicU64>,
}
impl Default for Bridge {
    fn default() -> Self {
        let (tx, rx) = sync_channel::<Request>(1);
        let latest = Arc::new(Mutex::new(None));
        let generation = Arc::new(AtomicU64::new(0));
        let output = latest.clone();
        let active = generation.clone();
        std::thread::spawn(move || {
            while let Ok(r) = rx.recv() {
                if active.load(Ordering::Acquire) != r.generation {
                    continue;
                }
                let response = fetch(&r.product, &r.cutoff);
                if active.load(Ordering::Acquire) == r.generation {
                    if let Ok(mut slot) = output.lock() {
                        *slot = Some((r.generation, response));
                    }
                }
            }
        });
        Self {
            tx,
            latest,
            generation,
        }
    }
}
impl Bridge {
    pub fn request(&self, state: &mut Investigation, product: &str, cutoff: &str) {
        let generation = state.generation + 1;
        // Invalidate the old response before dispatch; a full queue gives explicit retry.
        self.generation.store(generation, Ordering::Release);
        state.generation = generation;
        match self.tx.try_send(Request {
            generation,
            product: product.into(),
            cutoff: cutoff.into(),
        }) {
            Ok(()) => {
                state.loading = true;
                state.error = None;
            }
            Err(_) => {
                state.loading = false;
                state.error = Some("request_queue_full_retry".into());
            }
        }
    }
    pub fn poll(&self, state: &mut Investigation) {
        if let Ok(mut slot) = self.latest.lock() {
            if let Some((g, r)) = slot.take() {
                state.accept(g, r);
            }
        }
    }
    pub fn cancel(&self, state: &mut Investigation) {
        state.generation += 1;
        self.generation.store(state.generation, Ordering::Release);
        state.loading = false;
        state.error = Some("cancelled".into());
    }
}
#[cfg(test)]
mod tests {
    #[test]
    fn saved_preflight_expiry_refuses_every_transport_before_connecting() {
        use std::time::{Instant,Duration};
        let deadline=Instant::now()-Duration::from_millis(1);
        let scope=crate::retained_science::Scope{product:"materials".into(),projection_ref:"fixture:expired".into(),cutoff:"2026-10-20T00:00:00Z".into(),input_cutoff:"2026-10-19T00:00:00Z".into()};
        let saved=super::SavedView{schema:"wls.view.v1".into(),product:scope.product.clone(),cutoff:scope.cutoff.clone(),projection_id:scope.projection_ref.clone(),release_ref:"fixture:release".into(),selected_id:None,read:None,scientific:None,graph:None};
        assert_eq!(super::fetch_saved(&saved,deadline).unwrap_err(),"saved_read_deadline");
        assert_eq!(super::fetch_scientific_before(&scope,None,deadline).unwrap_err(),"saved_read_deadline");
        assert_eq!(super::fetch_graph(&scope,Some("fixture:source"),deadline).unwrap_err(),"saved_read_deadline");
        let end=Instant::now()+Duration::from_secs(10);
        assert_eq!(super::read_remaining(end,Duration::from_secs(2)).unwrap(),Duration::from_secs(2));
    }
    #[test]
    fn configured_query_port_is_only_a_bounded_local_port() {
        assert_eq!(super::query_port(None).unwrap(),8173);
        assert_eq!(super::query_port(Some("48173")).unwrap(),48173);
        for value in ["","0","80","65536","-1","8173/path","https://example.com","8173\r\nHost: other"] {
            assert!(super::query_port(Some(value)).is_err());
        }
    }
    use super::*;
    fn fixture() -> Value {
        let b = codec::parse(include_str!(
            "../../../fixtures/synthetic/investigations.json"
        ))
        .unwrap();
        b["projection"].clone()
    }
    #[test]
    fn a_missing_selection_is_not_replaced_with_an_unrelated_record(){
        let mut s=Investigation::default();s.accept(0,Ok(fixture()));let selected=s.selected_id.clone().unwrap();
        let mut next=fixture();next["rows"].as_array_mut().unwrap().retain(|r|r["id"]!=selected);s.accept(0,Ok(next.clone()));
        assert_eq!(s.selected_id.as_deref(),Some(selected.as_str()));assert!(s.selection_stale);assert!(s.saved().is_err());
        if let Some(id)=next["rows"][0]["id"].as_str(){s.select(id).unwrap();assert!(!s.selection_stale);}
    }
    #[test]
    fn rights_denial_removes_previously_visible_evidence() {
        let mut s = Investigation {
            projection: Some(fixture()),
            selected_id: Some("restricted".into()),
            ..Default::default()
        };
        s.accept(0, Err("rights_blocked".into()));
        assert!(s.projection.is_none() && s.selected_id.is_none());
    }
    #[test]
    fn obsolete_response_cannot_swap_panels() {
        let mut s = Investigation {
            generation: 2,
            ..Default::default()
        };
        s.accept(1, Ok(fixture()));
        assert!(s.projection.is_none());
        s.accept(2, Ok(fixture()));
        let id = s.saved().unwrap().projection_id;
        s.accept(1, Err("late".into()));
        assert_eq!(id, s.saved().unwrap().projection_id);
        assert!(s.error.is_none());
    }
    #[test]
    fn selection_and_saved_view_use_domain_ids() {
        let mut s = Investigation::default();
        s.accept(0, Ok(fixture()));
        s.select("fixture-row:401-restriction").unwrap();
        let v = s.saved().unwrap();
        s.select("fixture-row:weather").unwrap();
        s.restore(v).unwrap();
        assert_eq!(
            s.selected_id.as_deref(),
            Some("fixture-row:401-restriction")
        );
        assert!(s.select("ecs:2").is_err());
    }
    #[test]
    fn failed_refresh_retains_view_and_reason() {
        let mut s = Investigation::default();
        s.accept(0, Ok(fixture()));
        s.accept(0, Err("disconnected".into()));
        assert!(s.projection.is_some());
        assert_eq!(s.error.as_deref(), Some("disconnected"));
    }
    #[test]
    fn modified_support_or_admission_fails() {
        let mut v = fixture();
        assert!(validate_projection(v.clone()).is_ok());
        v["rows"][0]["assertion"]["support"][0]["exactText"] = Value::String("forged".into());
        assert!(validate_projection(v).is_err());
        let mut v = fixture();
        v["canonicalAdmission"] = Value::Bool(true);
        assert!(validate_projection(v).is_err());
    }
    #[test]
    fn unsupported_frames_refuse() {
        assert!(require_same_vertical_frame("WGS84-ellipsoid", "NAVD88").is_err());
        assert!(require_same_vertical_frame("NAVD88", "NAVD88").is_ok());
    }
    #[test]
    fn recorded_support_uses_byte_spans_and_missing_coordinates_stay_missing() {
        let mut v = fixture();
        v["schemaId"] = serde_json::json!("wls.ProjectionEnvelope.v2");
        v["schemaVersion"] = serde_json::json!("2.0.0");
        v["dataMode"] = serde_json::json!("recorded");
        v["canonicalAdmission"] = serde_json::json!(true);
        v["admissionRef"] = serde_json::json!("fixture:admitted-document");
        v["executionRef"] = serde_json::json!("fixture:ncp-occurrence");
        v["inputCutoff"] = v["cutoff"].clone();
        for row in v["rows"].as_array_mut().unwrap() {
            row["latitude"] = Value::Null;
            row["longitude"] = Value::Null;
            row["admissionRef"] = serde_json::json!("fixture:row-document");
            row["qualificationRef"] = serde_json::json!("fixture:review");
            for support in row["assertion"]["support"].as_array_mut().unwrap() {
                let n = support["exactText"].as_str().unwrap().len();
                support["byteStart"] = serde_json::json!(12);
                support["byteEnd"] = serde_json::json!(12 + n);
                support["artifactDigest"] = support["digest"].clone();
            }
        }
        assert!(validate_projection(v.clone()).is_ok());
        // Exercise the same shared numeric parser as HTTP, not json! storage.
        assert!(validate_projection(codec::parse(&v.to_string()).unwrap()).is_ok());
        let mut bad = v.clone();
        bad["rows"][0]["assertion"]["support"][0]["byteStart"] = serde_json::json!(12.5);
        assert!(validate_projection(codec::parse(&bad.to_string()).unwrap()).is_err());
        v["rows"][0]["assertion"]["support"][0]["byteEnd"] = serde_json::json!(0);
        assert!(validate_projection(v).is_err());
    }
}
