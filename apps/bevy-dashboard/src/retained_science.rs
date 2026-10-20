//! Scoped inspection of retained numerical receipts. No solver or admission path.
use bevy::prelude::Resource;
use bevy_egui::egui;
use serde_json::{Value,json};
use std::{sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{Duration,Instant}};
use crate::view::{Investigation,text};

pub(crate) const SUMMARY:[&str;16]=["occurrenceRef","occurrenceDigest","profile","inputRef","operationId",
 "executionId","executionDigest","nativeStatus","disposition","scientificStatus","resultRef",
 "resultDigest","nativeReceiptRef","createdAt","availableAt","admittedAt"];
const DETAIL:[&str;5]=["parameters","output","refusal","workerReceipt","physicalAcceptance"];
fn bad<T>()->Result<T,String>{Err("scientific_inspection_contract".into())}
fn exact(v:&Value,keys:&[&str])->Result<(),String>{
 if !v.as_object().is_some_and(|o|o.len()==keys.len()&&keys.iter().all(|k|o.contains_key(*k))){return bad();}Ok(())
}
fn string(v:&Value,max:usize)->Result<&str,String>{
 v.as_str().filter(|s|!s.trim().is_empty()&&s.len()<=max&&!s.contains('\0')).ok_or("scientific_inspection_contract".into())
}
fn hex(v:&Value,prefix:&str,n:usize)->bool{
 v.as_str().and_then(|s|s.strip_prefix(prefix)).is_some_and(|s|s.len()==n&&s.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)))
}
// Preserve the original RFC3339 text, including native microseconds/offset.
// Only admission/cutoff comparisons use milliseconds.
pub(crate) fn instant(v:&Value,native:bool)->Result<i64,String>{
 let s=string(v,64)?;if !s.is_ascii()||s.len()<20{return bad();}
 let (base,offset)=if let Some(b)=s.strip_suffix('Z'){(b,0)}else{
  let i=s.len().checked_sub(6).ok_or("scientific_inspection_contract")?;
  let z=&s[i..];let b=z.as_bytes();
  if !matches!(b[0],b'+'|b'-')||b[3]!=b':'||![b[1],b[2],b[4],b[5]].iter().all(u8::is_ascii_digit){return bad();}
  let h=z[1..3].parse::<i64>().map_err(|_|"scientific_inspection_contract")?;
  let m=z[4..6].parse::<i64>().map_err(|_|"scientific_inspection_contract")?;
  if h>23||m>59{return bad();}
  (&s[..i],(h*60+m)*60000*if b[0]==b'+'{1}else{-1})
 };
 if base.len()<19{return bad();}
 let fraction=if base.len()==19{""}else{
  if base.as_bytes()[19]!=b'.'{return bad();}
  let f=&base[20..];if f.is_empty()||f.len()>if native{6}else{3}||!f.bytes().all(|b|b.is_ascii_digit()){return bad();}f
 };
 let whole=crate::results::utc_millis(&(base[..19].to_owned()+"Z")).ok_or("scientific_inspection_contract")?;
 let padded=format!("{fraction:0<3}");let ms=padded[..3].parse::<i64>().map_err(|_|"scientific_inspection_contract")?;
 Ok(whole+ms-offset)
}
#[derive(Clone,Debug,PartialEq,Eq,serde::Serialize,serde::Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Scope{pub product:String,pub projection_ref:String,pub cutoff:String,pub input_cutoff:String}
impl Scope{
 pub fn from_projection(p:&Value)->Option<Self>{
  let s=crate::findings::Scope::from_projection(p)?;
  let input_cutoff=p["inputCutoff"].as_str()?.to_owned();
  if instant(&json!(input_cutoff),false).ok()?>instant(&json!(s.cutoff),false).ok()?{return None;}
  Some(Self{product:s.product,projection_ref:s.projection_ref,cutoff:s.cutoff,input_cutoff})
 }
}
fn envelope(v:&Value,s:&Scope,detail:bool)->Result<(),String>{
 // The same bounded numeric/depth policy applies to direct and HTTP ingress.
 let raw=serde_json::to_string(v).map_err(|_|"scientific_inspection_contract")?;
 crate::codec::parse(&raw)?;
 exact(v,&["schema","product","projectionRef","purpose","cutoff","inputCutoff","association",
  if detail{"entry"}else{"entries"},"limitations","limits"])?;
 if v["schema"]!=if detail{"wls.scientific-result-detail.v1"}else{"wls.scientific-result-history.v1"}
  ||!matches!(s.product.as_str(),"materials"|"corridor"|"procurement")||v["product"]!=s.product
  ||v["projectionRef"]!=s.projection_ref||v["cutoff"]!=s.cutoff||v["inputCutoff"]!=s.input_cutoff
  ||v["association"]!="owner-configured"||instant(&v["inputCutoff"],false)?>instant(&v["cutoff"],false)?{return bad();}
 string(&v["projectionRef"],256)?;string(&v["purpose"],256)?;
 let limits=json!({"pins":16,"occurrencesPerPin":8,"totalOccurrences":64,"pinBytes":32768,
  "readCalls":2048,"records":256,"inputBytes":16777216,"inventoryRows":10000,
  "outputBytes":1048576,"wallMs":8000,"concurrency":2});
 let keys=limits.as_object().unwrap().keys().map(String::as_str).collect::<Vec<_>>();
 exact(&v["limits"],&keys)?;
 for key in keys{if v["limits"][key].as_f64()!=limits[key].as_f64(){return bad();}}
 let a=v["limitations"].as_array().ok_or("scientific_inspection_contract")?;
 if a.is_empty()||a.len()>8{return bad();}for x in a{string(x,1024)?;}Ok(())
}
pub(crate) fn summary(v:&Value,cutoff:&str,detail:bool)->Result<(),String>{
 let mut keys=SUMMARY.to_vec();if detail{keys.extend(DETAIL);}exact(v,&keys)?;
 for k in ["occurrenceRef","inputRef","operationId","executionId"]{string(&v[k],256)?;}
 for k in ["occurrenceDigest","executionDigest"]{if !hex(&v[k],"sha256:",64){return bad();}}
 instant(&v["createdAt"],true)?;
 let boundary=instant(&json!(cutoff),false)?;
 if instant(&v["availableAt"],false)?>boundary||instant(&v["admittedAt"],false)?>boundary
  ||!hex(&v["executionId"],"execution-",32)
  ||v["occurrenceRef"]!=format!("wls:ncp:{}",text(v,"executionId")){return bad();}
 let affine=v["profile"]=="wls.retained-affine.v1";
 if if affine{v["operationId"]!="cbsr.affine-exact.v1"}else{
  v["profile"]!="wls.retained-bench.v1"||!matches!(v["operationId"].as_str(),Some("bench.evaluate.v1"|"bench.verify-replay.v1"))
 }{return bad();}
 if v["nativeStatus"]=="completed"{
  if v["disposition"]!="completed"||!hex(&v["resultRef"],"result-",32)||!hex(&v["resultDigest"],"sha256:",64){return bad();}
  if affine{
   if !matches!(v["scientificStatus"].as_str(),Some("accepted"|"held"|"refused"))||!hex(&v["nativeReceiptRef"],"sha256:",64){return bad();}
  }else if !v["scientificStatus"].is_null()||if v["operationId"]=="bench.evaluate.v1"{!v["nativeReceiptRef"].is_null()}else{!hex(&v["nativeReceiptRef"],"sha256:",64)}{return bad();}
 }else if v["nativeStatus"]!="refused"||!matches!(v["disposition"].as_str(),Some("refused"|"failed"|"cancelled"|"time-limited"))
  ||["resultRef","resultDigest","nativeReceiptRef","scientificStatus"].iter().any(|k|!v[k].is_null()){return bad();}Ok(())
}
pub fn validate_history(v:Value,s:&Scope)->Result<Value,String>{
 envelope(&v,s,false)?;let a=v["entries"].as_array().ok_or("scientific_inspection_contract")?;
 let mut seen=std::collections::BTreeSet::new();if a.len()>8{return bad();}
 for e in a{summary(e,&s.cutoff,false)?;if !seen.insert(text(e,"occurrenceRef")){return bad();}}Ok(v)
}
pub fn validate_detail(v:Value,s:&Scope,history:&Value,selected:&str)->Result<Value,String>{
 envelope(&v,s,true)?;summary(&v["entry"],&s.cutoff,true)?;
 let e=&v["entry"];let original=history["entries"].as_array()
  .and_then(|a|a.iter().find(|e|e["occurrenceRef"]==selected)).ok_or("scientific_inspection_contract")?;
 if v["purpose"]!=history["purpose"]||SUMMARY.iter().any(|k|e[k]!=original[k])
  ||e["physicalAcceptance"]!="not-established"||!e["parameters"].is_object(){return bad();}
 if e["nativeStatus"]=="refused"{
  if !e["refusal"].is_object()||!e["output"].is_null()||!e["workerReceipt"].is_null(){return bad();}
  string(&e["refusal"]["code"],256)?;string(&e["refusal"]["message"],4096)?;
 }else{
  let o=&e["output"];
  if !o.is_object()||!e["workerReceipt"].is_object()||!e["refusal"].is_null(){return bad();}
  if e["profile"]=="wls.retained-affine.v1"{
   if o["schema"]!="cbsr.affine-exact-result.v1"||o["operation_id"]!=e["operationId"]
    ||o["status"]!=e["scientificStatus"]||o["result_id"]!=e["nativeReceiptRef"]
    ||o["source_binding_verification"]!="caller_assertion_only"{return bad();}
   exact(&o["claims"],&["physical_validity","fault_isolation","evidence_admission","stability"])?;
   if o["claims"].as_object().unwrap().values().any(|v|v!=false)||!o["request"].is_object()||!o["candidate"].is_object(){return bad();}
   for k in ["state_units","state_labels"]{
    let a=o["request"][k].as_array().ok_or("scientific_inspection_contract")?;
    if a.is_empty()||a.len()>16{return bad();}for x in a{string(x,256)?;}
   }
   string(&o["request"]["frame_ref"],256)?;
   if e["scientificStatus"]=="accepted"{
    if !o["reconciled"].is_object()||!o["correction"].as_array().is_some_and(|a|!a.is_empty()&&a.len()<=16){return bad();}
   }else if !o["reconciled"].is_null()||!o["correction"].is_null(){return bad();}
  }else if e["operationId"]=="bench.evaluate.v1"{
   if o["claim_scope"]!="declared-reference-numerical-evaluation-only"{return bad();}
  }else if o["verification_id"]!=e["nativeReceiptRef"]||o["outcome"]!="indeterminate"||o["independent"]!=false
   ||o["checks"].as_array().and_then(|a|a.iter().find(|c|c["name"]=="numerical-replay")).is_none_or(|c|c["outcome"]!="indeterminate"){return bad();}
 }Ok(v)
}
pub fn status(e:&Value)->String{
 if e["nativeStatus"]!="completed"{return format!("Computation {} · no scientific receipt",text(e,"disposition"));}
 if e["profile"]=="wls.retained-affine.v1"{return format!("Computation completed · numerical receipt {}",text(e,"scientificStatus"));}
 if e["operationId"]=="bench.evaluate.v1"{"Computation completed · declared-reference evaluation".into()}
 else{"Computation completed · replay binding check".into()}
}

#[derive(Clone,Debug,PartialEq,Eq)]
struct Work{scope:Scope,view_generation:u64,generation:u64,selected:Option<String>,expected:Option<crate::saved_scientific::SavedScientific>}
type Response=(Work,Result<(Value,Option<Value>),String>);
#[derive(Default)]
struct State{
 scope:Option<Scope>,view_generation:u64,generation:u64,selected:Option<String>,
 history:Option<Value>,detail:Option<Value>,error:Option<String>,wanted:bool,
 expected:Option<crate::saved_scientific::SavedScientific>,
}
impl State{
 fn invalidate(&mut self){
  self.generation=self.generation.wrapping_add(1);self.history=None;self.detail=None;
  self.error=None;self.wanted=false;self.expected=None;
 }
 fn sync(&mut self,view:&Investigation){
  let scope=if view.loading{None}else{view.projection.as_ref().and_then(Scope::from_projection)};
  if self.scope!=scope||self.view_generation!=view.generation{
   self.invalidate();self.selected=None;self.scope=scope;self.view_generation=view.generation;
  }
 }
 fn request(&mut self,selected:Option<String>){
  self.invalidate();self.selected=selected;self.wanted=self.scope.is_some();
 }
 fn work(&self)->Option<Work>{
  Some(Work{scope:self.scope.clone()?,view_generation:self.view_generation,generation:self.generation,selected:self.selected.clone(),expected:self.expected.clone()})
 }
 fn accept(&mut self,work:&Work,result:Result<(Value,Option<Value>),String>)->bool{
  if self.work().as_ref()!=Some(work){return false;}
  match result{
   Ok((history,detail))=>{self.history=Some(history);self.detail=detail;self.error=None;}
   Err(e)=>{self.history=None;self.detail=None;self.error=Some(e);}
  }true
 }
}
#[derive(Resource)]
pub struct RetainedScience{
 state:State,tx:SyncSender<Work>,response:Arc<Mutex<Option<Response>>>,
 active:Option<Work>,last_checked:Option<Instant>,
}
impl Default for RetainedScience{
 fn default()->Self{
  let(tx,rx)=sync_channel::<Work>(1);let response=Arc::new(Mutex::new(None));let output=response.clone();
  std::thread::spawn(move||while let Ok(work)=rx.recv(){
   let result=(||{
    // A selected detail is read first; the all-entry history is checked last,
    // so the final read covers every displayed source dependency.
    let detail=work.selected.as_deref().map(|r|crate::view::fetch_scientific(&work.scope,Some(r))).transpose()?;
    let history=validate_history(crate::view::fetch_scientific(&work.scope,None)?,&work.scope)?;
    let detail=detail.map(|v|validate_detail(v,&work.scope,&history,work.selected.as_deref().unwrap())).transpose()?;
    if let Some(expected)=&work.expected{expected.verify(&work.scope,&history,detail.as_ref().ok_or("saved_scientific_unavailable")?)?;}
    Ok((history,detail))
   })();
   if let Ok(mut slot)=output.lock(){*slot=Some((work,result));}
  });
  Self{state:State::default(),tx,response,active:None,last_checked:None}
 }
}
impl RetainedScience{
 pub fn saved_selection(&mut self,view:&Investigation)->Result<Option<crate::saved_scientific::SavedScientific>,String>{
  self.state.sync(view);
  if self.state.selected.is_none(){return Ok(None);}
  let scope=self.state.scope.as_ref().ok_or("saved_scientific_unavailable")?;
  let history=self.state.history.as_ref().ok_or("saved_scientific_pending_or_unavailable")?;
  let detail=self.state.detail.as_ref().ok_or("saved_scientific_pending_or_unavailable")?;
  Ok(Some(crate::saved_scientific::SavedScientific::pin(scope,history,detail)?))
 }
 pub fn install_saved(&mut self,view:&Investigation,saved:&crate::saved_scientific::SavedScientific,history:Value,detail:Value)->Result<(),String>{
  let scope=view.projection.as_ref().and_then(Scope::from_projection).filter(|_|!view.loading).ok_or("saved_scientific_unavailable")?;
  saved.verify(&scope,&history,&detail)?;
  self.state.sync(view);
  self.state.request(Some(saved.reference().into()));
  self.state.expected=Some(saved.clone());
  self.state.history=Some(history);self.state.detail=Some(detail);self.state.wanted=false;
  self.last_checked=Some(Instant::now());Ok(())
 }
 pub fn clear_saved(&mut self,view:&Investigation){self.state.sync(view);self.state.request(None);self.last_checked=None;}
 pub fn history(&self)->Option<&Value>{self.state.history.as_ref()}
 pub fn detail(&self)->Option<&Value>{self.state.detail.as_ref()}
 pub fn error(&self)->Option<&str>{self.state.error.as_deref()}
 pub fn read_history(&mut self){self.state.request(None);}
 pub fn select_receipt(&mut self,reference:&str)->bool{
  if !self.state.history.as_ref().and_then(|h|h["entries"].as_array())
   .is_some_and(|a|a.iter().any(|e|e["occurrenceRef"]==reference)){return false;}
  self.state.request(Some(reference.into()));true
 }
 pub fn poll(&mut self,view:&Investigation){
  self.state.sync(view);
  let response=self.response.lock().ok().and_then(|mut s|s.take());
  if let Some((work,result))=response{
   if self.active.as_ref()==Some(&work){self.active=None;}
   if self.state.accept(&work,result){self.last_checked=Some(Instant::now());}
  }
  // Hide previous values during each refresh; a failed check leaves none.
  // One active request and one coalesced intent, never an accumulating queue.
  if self.active.is_none()&&self.state.history.is_some()
   &&self.last_checked.is_some_and(|t|t.elapsed()>=Duration::from_secs(5)){
   let expected=self.state.expected.clone();self.state.request(self.state.selected.clone());self.state.expected=expected;
  }
  if self.active.is_none()&&self.state.wanted{
   if let Some(work)=self.state.work(){
    match self.tx.try_send(work.clone()){
     Ok(())=>{self.active=Some(work);self.state.wanted=false;}
     Err(_)=>{self.state.error=Some("scientific_worker_unavailable".into());self.state.wanted=false;}
    }
   }
  }
 }
 pub fn draw(&mut self,ui:&mut egui::Ui,view:&Investigation){
  // UI scheduling can follow a view change before the next poll.
  self.state.sync(view);
  ui.small("Owner-linked retained numerical results. Physical acceptance is not established.");
  if let Some(s)=&self.state.scope{
   ui.small(format!("Product: {} · Projection: {} · Input cutoff: {} · View cutoff: {}",
    s.product,s.projection_ref,s.input_cutoff,s.cutoff));
  }
  ui.small("Current source access is rechecked on reads and every five seconds while shown; values clear during refresh.");
  if ui.add_enabled(self.state.scope.is_some(),egui::Button::new("Reload scientific results")).clicked(){
   self.read_history();
  }
  if self.state.scope.is_none(){ui.label("No admitted scientific read scope is available in this view.");}
  if self.state.wanted||self.active.as_ref().is_some_and(|w|self.state.work().as_ref()==Some(w)){ui.label("Reading retained scientific receipts and current permission…");}
  if let Some(e)=&self.state.error{ui.label(format!("Scientific results unavailable: {e}"));}
  let mut selection=None;
  if let Some(h)=&self.state.history{
   ui.small(format!("Purpose: {}",text(h,"purpose")));
   let entries=h["entries"].as_array().unwrap();
   if entries.is_empty(){ui.label("No scientific results are pinned to this exact investigation.");}
   for e in entries{
    let id=text(e,"occurrenceRef");
    if ui.push_id(id,|ui|ui.selectable_label(self.state.selected.as_deref()==Some(id),format!("{} · {} · {id}",status(e),text(e,"operationId")))).inner.clicked(){selection=Some(id.to_owned());}
   }
   for l in h["limitations"].as_array().unwrap(){ui.small(l.as_str().unwrap());}
  }
  if let Some(id)=selection{self.select_receipt(&id);}
  if let Some(v)=&self.state.detail{
   egui::ScrollArea::vertical().id_salt("retained-science-detail").max_height(280.0).show(ui,|ui|draw_detail(ui,&v["entry"]));
  }
 }
}
pub fn draw_detail(ui:&mut egui::Ui,e:&Value){
 ui.strong(status(e));ui.label("Physical acceptance: not established");
 for k in ["occurrenceRef","occurrenceDigest","inputRef","executionId","executionDigest",
  "resultRef","resultDigest","nativeReceiptRef","createdAt","availableAt","admittedAt"]{
  ui.monospace(format!("{k}: {}",e[k].as_str().unwrap_or("No retained value")));
 }
 if e["profile"]=="wls.retained-affine.v1"&&!e["output"].is_null(){
  ui.label("Source binding: caller assertion only. The original estimate is retained; no physical action is authorized.");
  ui.collapsing("Original and reconciled numerical state",|ui|{
   for k in ["candidate","reconciled","correction"]{ui.monospace(format!("{k}: {}",e["output"][k]));}
   for k in ["state_units","state_labels","frame_ref"]{ui.monospace(format!("{k}: {}",e["output"]["request"][k]));}
  });
 }else if e["operationId"]=="bench.verify-replay.v1"&&!e["output"].is_null(){
  ui.label("Replay remains indeterminate and non-independent. Retained binding checks do not establish fresh numerical agreement.");
 }
 ui.collapsing("Declared numerical request",|ui|{ui.monospace(e["parameters"].to_string());});
 ui.collapsing(if e["refusal"].is_null(){"Original native receipt"}else{"Retained computation refusal"},|ui|{
  ui.monospace(if e["refusal"].is_null(){&e["output"]}else{&e["refusal"]}.to_string());
 });
}

#[cfg(test)]
mod tests{
 use super::*;
 fn corpus()->Value{
  crate::codec::parse(include_str!("../../../contracts/golden-vectors/scientific-display-corpus.json")).unwrap()
 }
 fn scope(v:&Value)->Scope{Scope{product:text(v,"product").into(),projection_ref:text(v,"projectionRef").into(),
  cutoff:text(v,"cutoff").into(),input_cutoff:text(v,"inputCutoff").into()}}
 fn patch(root:&mut Value,path:&[Value],value:Value){
  let mut current=root;
  for k in &path[..path.len()-1]{
   current=if let Some(i)=k.as_u64(){&mut current[i as usize]}else{&mut current[k.as_str().unwrap()]};
  }
  let k=path.last().unwrap();
  if let Some(i)=k.as_u64(){current[i as usize]=value;}else{current[k.as_str().unwrap()]=value;}
 }
 #[test]fn shared_display_contract_vectors(){
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/scientific-display-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let corpus=corpus();let index=c["index"].as_u64().unwrap()as usize;
   let mut roots=json!({"scope":corpus["scope"],"history":corpus["history"],
    "value":if c["kind"]=="history"{corpus["history"].clone()}else{corpus["details"][index].clone()}});
   for p in c["patches"].as_array().unwrap(){patch(&mut roots[p["target"].as_str().unwrap()],p["path"].as_array().unwrap(),p["value"].clone());}
   let s=scope(&roots["scope"]);
   let result=if c["kind"]=="history"{validate_history(roots["value"].clone(),&s)}else{
    validate_history(roots["history"].clone(),&s).and_then(|h|{
     let selected=c["selectedIndex"].as_u64().unwrap_or(index as u64)as usize;
     validate_detail(roots["value"].clone(),&s,&h,text(&h["entries"][selected],"occurrenceRef"))
    })
   };
   assert_eq!(result.is_ok(),c["accept"]==true,"{}",c["id"]);
  }
 }
 #[test]fn microsecond_native_clocks_preserve_offsets_and_reject_invalid_calendar(){
  assert_eq!(instant(&json!("2026-10-19T01:30:00.123456+01:30"),true).unwrap(),
   instant(&json!("2026-10-19T00:00:00.123Z"),false).unwrap());
  for t in ["2026-02-30T00:00:00Z","2026-10-19T00:00:00+24:00","2026-10-19T00:00:00.1234567Z","é000-01-01T00:00:00Z"]{
   assert!(instant(&json!(t),true).is_err(),"{t}");
  }
  assert!(instant(&json!("2026-10-19T00:00:00.123456Z"),false).is_err());
 }
 #[test]fn stale_same_scope_selection_and_view_generation_never_repopulate(){
  let c=corpus();let s=scope(&c["scope"]);let mut state=State{scope:Some(s),..Default::default()};
  state.request(None);let first=state.work().unwrap();
  assert!(state.accept(&first,Ok((c["history"].clone(),None))));
  state.request(Some(text(&c["history"]["entries"][0],"occurrenceRef").into()));let selected=state.work().unwrap();
  state.request(Some(text(&c["history"]["entries"][1],"occurrenceRef").into()));let next=state.work().unwrap();
  assert!(!state.accept(&selected,Ok((c["history"].clone(),Some(c["details"][0].clone())))));
  assert!(state.history.is_none()&&state.detail.is_none());
  assert!(state.accept(&next,Ok((c["history"].clone(),Some(c["details"][1].clone())))));
  state.request(next.selected.clone());let refresh=state.work().unwrap();
  assert!(state.history.is_none()&&state.detail.is_none());
  assert!(state.accept(&refresh,Err("rights_blocked".into())));
  assert!(state.history.is_none()&&state.detail.is_none());
  assert!(!state.accept(&next,Ok((c["history"].clone(),Some(c["details"][1].clone())))));
  state.view_generation+=1;
  assert!(!state.accept(&refresh,Ok((c["history"].clone(),None))));
 }
 #[test]fn view_navigation_clears_scientific_selection_before_render(){
  let c=corpus();let s=scope(&c["scope"]);
  let mut view=Investigation{projection:Some(json!({"dataMode":"recorded","parameters":[{"value":s.product}],
   "admissionRef":s.projection_ref,"cutoff":s.cutoff,"inputCutoff":s.input_cutoff})),..Default::default()};
  let mut state=State::default();state.sync(&view);state.request(Some("old".into()));
  state.history=Some(c["history"].clone());view.loading=true;state.sync(&view);
  assert!(state.history.is_none()&&state.selected.is_none()&&state.scope.is_none());
  view.loading=false;view.generation+=1;state.sync(&view);
  assert!(state.scope.is_some()&&!state.wanted&&state.history.is_none());
 }
 fn labels(shape:&egui::epaint::Shape,out:&mut String){
  match shape{egui::epaint::Shape::Text(t)=>{out.push_str(&t.galley.job.text);out.push('\n');},
   egui::epaint::Shape::Vec(v)=>for s in v{labels(s,out)},_=>{}}
 }
 #[test]fn cpu_egui_shows_receipt_scope_identities_and_dispositions(){
  let c=corpus();
  for i in [0,1,2,3,4,7]{
   let ctx=egui::Context::default();let mut shown=String::new();
   let result=ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1800.0,1400.0))),..Default::default()},|ctx|{
    egui::CentralPanel::default().show(ctx,|ui|draw_detail(ui,&c["details"][i]["entry"]));
   });
   for s in result.shapes{labels(&s.shape,&mut shown);}
   let e=&c["details"][i]["entry"];
   for expected in [status(e),text(e,"occurrenceRef").into(),"Physical acceptance: not established".into()]{
    assert!(shown.contains(&expected),"missing {expected}: {shown}");
   }
   if i==7{assert!(shown.contains("indeterminate and non-independent"));}
  }
 }
}
