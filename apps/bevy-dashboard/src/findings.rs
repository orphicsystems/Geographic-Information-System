//! Background scoped finding reads. There is no analytical execution or command path.
use bevy::prelude::Resource;
use bevy_egui::egui;
use serde_json::Value;
use std::{sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{Duration,Instant}};
use crate::view::{Investigation,text};
pub const DIMENSIONS:[&str;7]=["integrity","attribution","time","semantics","plausibility","corroboration","decision"];
#[derive(Clone,Debug,PartialEq,Eq)]pub struct Scope{pub product:String,pub projection_ref:String,pub cutoff:String}
impl Scope{
 pub fn from_projection(p:&Value)->Option<Self>{
  if p["dataMode"]!="recorded"{return None;}
  let scope=Self{product:p["parameters"][0]["value"].as_str()?.into(),projection_ref:p["admissionRef"].as_str()?.into(),cutoff:p["cutoff"].as_str()?.into()};
  if !matches!(scope.product.as_str(),"materials"|"corridor"|"procurement")||scope.projection_ref.is_empty()||scope.projection_ref.len()>256||instant(&Value::String(scope.cutoff.clone())).is_err(){return None;}Some(scope)
 }
}
fn instant(v:&Value)->Result<String,String>{
 let t=v.as_str().ok_or("finding-clock")?;if !t.is_ascii(){return Err("finding-clock".into());}
 if t.len()==20&&crate::map_contract::valid_time(t){return Ok(t.replace('Z',".000Z"));}
 if t.len()==24&&t.as_bytes()[19]==b'.'&&t.as_bytes()[20..23].iter().all(u8::is_ascii_digit)&&t.ends_with('Z')&&crate::map_contract::valid_time(&(t[..19].to_owned()+"Z")){return Ok(t.to_owned());}Err("finding-clock".into())
}
fn refs(v:&Value,max:usize)->bool{v.as_array().is_some_and(|a|!a.is_empty()&&a.len()<=max&&a.iter().all(|x|x.as_str().is_some_and(|s|!s.is_empty()&&s.len()<=256)))}
pub fn validate(value:Value,scope:&Scope)->Result<Value,String>{
 if value["schema"]!="wls.findings-context.v1"||value["product"]!=scope.product||value["projectionRef"]!=scope.projection_ref||value["cutoff"]!=scope.cutoff||value["physicalTruthAttested"]!=false{return Err("finding-view-binding".into());}
 let boundary=instant(&value["cutoff"])?;let reports=value["reports"].as_array().ok_or("finding-reports")?;if reports.len()>32{return Err("finding-report-limit".into());}
 for r in reports{
  if r["verificationRef"].as_str().is_none_or(|s|s.is_empty()||s.len()>256){return Err("finding-reference".into());}
  if r["document"].is_null(){continue;}
  let d=&r["document"];
  if d["schema"]!="wls.retained-verification.v1"||d["physicalTruthAttested"]!=false||d["product"]!=scope.product||!refs(&d["targetRefs"],128)||instant(&d["authoredAt"])? >boundary||instant(&d["cutoff"])? >boundary{return Err("finding-document-binding".into());}
  let records=d["lineage"]["records"].as_array().ok_or("finding-lineage")?;
  if records.len()>128||!records.iter().any(|r|r["id"]==scope.projection_ref){return Err("finding-projection-lineage".into());}
  let checks=d["findings"].as_array().ok_or("finding-dimensions")?;let mut seen=std::collections::BTreeSet::new();
  if checks.len()!=7{return Err("finding-dimensions".into());}
  for c in checks{
   let dimension=c["dimension"].as_str().ok_or("finding-dimension")?;
   if !DIMENSIONS.contains(&dimension)||!seen.insert(dimension)||!matches!(c["outcome"].as_str(),Some("pass"|"fail"|"unknown"))||c["verifierId"].as_str().is_none_or(|s|s.is_empty()||s.len()>256)||c["basis"].as_str().is_none_or(|s|s.len()>4096)||!refs(&c["evidenceRefs"],128){return Err("finding-scope-contract".into());}
  }
 }
 Ok(value)
}
#[derive(Resource,Default)]pub struct FindingsState{pub scope:Option<Scope>,pub context:Option<Value>,pub error:Option<String>,pub loading:bool}
impl FindingsState{
 pub fn accept(&mut self,scope:Scope,result:Result<Value,String>)->bool{
  if self.scope.as_ref()!=Some(&scope){return false;}
  self.loading=false;match result.and_then(|v|validate(v,&scope)){Ok(v)=>{self.context=Some(v);self.error=None;},Err(e)=>{self.context=None;self.error=Some(e);}}true
 }
 pub fn draw(&self,ui:&mut egui::Ui,projection:&Value,row:&Value){
  egui::CollapsingHeader::new("Scoped verification findings").default_open(true).show(ui,|ui|{
   ui.small("Each outcome applies to named targets and its stated check. No overall truth badge.");
   let scope=Scope::from_projection(projection);
   if scope!=self.scope||self.context.is_none(){
    let reason=if projection["dataMode"]!="recorded"{"No retained recorded finding is bound to this synthetic selection."}else if self.loading{"Loading retained findings; no check is implied."}else{self.error.as_deref().unwrap_or("No retained findings are available for this projection.")};ui.label(reason);
    for dimension in DIMENSIONS{ui.label(format!("{dimension}: unknown / unperformed"));}return;
   }
   let Some(context)=&self.context else{return;};let mut shown=0;
   if let Some(reports)=context["reports"].as_array(){for r in reports{
    if r["document"].is_null(){ui.label(format!("{} · reference only · {}",text(r,"verificationRef"),text(r,"disposition")));continue;}
    let d=&r["document"];let related=d["lineage"]["records"].as_array().is_some_and(|rs|rs.iter().any(|x|x["id"]==row["admissionRef"]||x["id"]==row["id"]));if !related{continue;}shown+=1;
    ui.small(text(r,"verificationRef"));ui.label(format!("Targets: {}",d["targetRefs"]));
    if let Some(checks)=d["findings"].as_array(){for c in checks{
     let outcome=text(c,"outcome");let color=match outcome{"fail"=>egui::Color32::LIGHT_RED,"unknown"=>egui::Color32::YELLOW,_=>egui::Color32::LIGHT_BLUE};
     ui.colored_label(color,format!("{}: {outcome}",text(c,"dimension")));ui.collapsing(format!("Basis and verifier · {}",text(c,"dimension")),|ui|{ui.label(text(c,"basis"));ui.small(format!("Verifier: {} · Evidence: {}",text(c,"verifierId"),c["evidenceRefs"]));});
    }}
    ui.label(format!("Declared underlying sources: {} · independence: {}",d["sourceIndependence"]["declaredUnderlyingSourceCount"],text(&d["sourceIndependence"],"independentCorroboration")));
   }}if shown==0{ui.label("No retained finding covers this selected record's lineage. Checks remain unknown.");}
  });
 }
}
type Response=(Scope,Result<Value,String>);
#[derive(Resource)]pub struct FindingsBridge{tx:SyncSender<Scope>,latest:Arc<Mutex<Option<Response>>>,last_scope:Option<Scope>,last_request:Instant}
impl Default for FindingsBridge{
 fn default()->Self{let(tx,rx)=sync_channel::<Scope>(1);let latest=Arc::new(Mutex::new(None));let output=latest.clone();std::thread::spawn(move||while let Ok(scope)=rx.recv(){
  let encode=|s:&str|s.bytes().map(|b|if b.is_ascii_alphanumeric()||b"-_.~".contains(&b){(b as char).to_string()}else{format!("%{b:02X}")}).collect::<String>();
  let path=format!("/v2/findings-context?product={}&projectionRef={}&cutoff={}",encode(&scope.product),encode(&scope.projection_ref),encode(&scope.cutoff));
  let result=crate::view::fetch_read(&path);if let Ok(mut slot)=output.lock(){*slot=Some((scope,result));}
 });Self{tx,latest,last_scope:None,last_request:Instant::now()}}
}
impl FindingsBridge{
 pub fn poll(&mut self,view:&mut Investigation,state:&mut FindingsState){
  let scope=view.projection.as_ref().and_then(Scope::from_projection);
  if scope!=state.scope{state.scope=scope.clone();state.context=None;state.error=None;state.loading=false;}
  if let Ok(mut slot)=self.latest.lock(){if let Some((key,result))=slot.take(){let denied=result.as_ref().is_err_and(|e|e=="rights_blocked");if state.accept(key,result)&&denied{view.projection=None;view.previous_projection=None;view.selected_id=None;view.error=Some("rights_blocked".into());state.scope=None;return;}}}
  if let Some(scope)=scope{if self.last_scope.as_ref()!=Some(&scope)||self.last_request.elapsed()>=Duration::from_secs(2){
   self.last_scope=Some(scope.clone());self.last_request=Instant::now();match self.tx.try_send(scope){Ok(())=>state.loading=true,Err(_)=>state.error=Some("findings-queue-full".into())}
  }}
 }
}
#[cfg(test)]mod tests{
 use super::*;use serde_json::json;
 fn scope()->Scope{Scope{product:"corridor".into(),projection_ref:"fixture:projection".into(),cutoff:"2026-10-19T12:00:00Z".into()}}
 fn context()->Value{json!({"schema":"wls.findings-context.v1","product":"corridor","projectionRef":"fixture:projection","cutoff":"2026-10-19T12:00:00Z","physicalTruthAttested":false,"reports":[{"verificationRef":"fixture:v","disposition":"internal-display-only","document":{"schema":"wls.retained-verification.v1","product":"corridor","physicalTruthAttested":false,"targetRefs":["fixture:projection"],"cutoff":"2026-10-19T11:00:00Z","authoredAt":"2026-10-19T11:01:00.000Z","lineage":{"records":[{"id":"fixture:projection"}]},"findings":DIMENSIONS.map(|d|json!({"dimension":d,"outcome":"unknown","verifierId":"fixture:verifier","basis":"No check performed","evidenceRefs":["fixture:projection"]}))}}]})}
 #[test]fn dimensions_scope_and_unknown_remain_distinct(){let c=validate(context(),&scope()).unwrap();assert!(c["reports"][0]["document"]["findings"].as_array().unwrap().iter().all(|c|c["outcome"]=="unknown"));for change in 0..4{let mut c=context();match change{0=>c["projectionRef"]=json!("other"),1=>c["reports"][0]["document"]["findings"][1]["dimension"]=json!("integrity"),2=>c["reports"][0]["document"]["authoredAt"]=json!("2026-10-20T00:00:00Z"),_=>c["reports"][0]["document"]["findings"][0]["outcome"]=json!("verified-truth")};assert!(validate(c,&scope()).is_err());}}
 #[test]fn late_response_and_rights_failure_cannot_keep_wrong_context(){let mut s=FindingsState{scope:Some(scope()),..Default::default()};let mut old=scope();old.projection_ref="other".into();assert!(!s.accept(old,Ok(context())));assert!(s.context.is_none());assert!(s.accept(scope(),Ok(context())));assert!(s.context.is_some());s.accept(scope(),Err("rights_blocked".into()));assert!(s.context.is_none());}
}
