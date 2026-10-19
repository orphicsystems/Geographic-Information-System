//! Explicit read-only D1 requests, with current reattestation and no NCP launch.
use bevy::prelude::Resource;
use serde_json::{Value,json};
use std::{sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{Duration,Instant,SystemTime,UNIX_EPOCH}};
use crate::{findings::Scope,view::Investigation};
pub fn request(scope:&Scope,purpose:&str,text:&str,id:&str)->Result<Value,String>{
 if purpose.trim().is_empty()||purpose.len()>256||text.trim().is_empty()||text.len()>4096{return Err("retrieval_explicit_scope_required".into());}
 let value=json!({"schema":"wls.retrieval-request.v1","contract_profile_ref":"wls:retrieval-cpu.v1","request_id":id,"intent":{"type":"text","text":text},"entity_refs":[],"relation_type_refs":[],"temporal_scope":{"mode":"system-available-as-of","system_cutoff":scope.cutoff},"requested_scope":{"product":scope.product,"purpose":purpose,"action":"internal-display"},"snapshot_requirement":{"type":"resolve"},"data_mode":"admitted","output_kind":"structured_result","budget_profile_ref":"wls:interactive.v1","analytical_operation_refs":[],"branch_policy_ref":"wls:baseline.v1"});
 crate::retrieval_wire::validate(&value).map_err(str::to_owned)?;Ok(value)
}
type Work=(Scope,String,String,Option<String>,Option<Value>);
type Response=(Scope,String,Option<String>,Option<Value>,Result<Value,String>);
pub fn page_request(scope:&Scope,purpose:&str,text:&str,id:&str,token:Option<&str>)->Result<Value,String>{
 let mut r=request(scope,purpose,text,id)?;r["budget_profile_ref"]=json!("wls:interactive-paged.v1");
 if let Some(t)=token{if t.is_empty()||t.len()>2048{return Err("retrieval_page_token_budget".into());}r["page_request"]=json!({"continuation_token":t});}
 crate::retrieval_wire::validate(&r).map_err(str::to_owned)?;Ok(r)
}
#[derive(Resource)]pub struct RetrievalView{
 pub query:String,pub result:Option<Value>,pub error:Option<String>,pub loading:bool,
 pub recipes:Vec<Value>,pub selected_recipe:Option<String>,pub configuration_error:Option<String>,
 purpose:Option<String>,scope:Option<Scope>,last:Option<Work>,last_request:Instant,
 tx:SyncSender<Work>,response:Arc<Mutex<Option<Response>>>,
}
impl Default for RetrievalView{
 fn default()->Self{
  let purpose=std::env::var("WLS_RETRIEVAL_PURPOSE").ok().filter(|s|!s.trim().is_empty()&&s.len()<=256);
  let worker_purpose=purpose.clone();let(tx,rx)=sync_channel::<Work>(1);let response=Arc::new(Mutex::new(None));let out=response.clone();
  std::thread::spawn(move||while let Ok((scope,text,id,token,recipe))=rx.recv(){let result=worker_purpose.as_deref().ok_or("retrieval_purpose_unbound".to_owned()).and_then(|p|match &recipe{Some(r)=>crate::read_recipes::request(r,&scope,p,&id,token.as_deref()),None=>page_request(&scope,p,&text,&id,token.as_deref())}).and_then(|r|crate::view::fetch_retrieval(&r));if let Ok(mut slot)=out.lock(){*slot=Some((scope,id,token,recipe,result));}});
  let (recipes,configuration_error)=match crate::read_recipes::configured(){Ok(r)=>(r,None),Err(e)=>(vec![],Some(e))};
  Self{query:String::new(),result:None,error:None,loading:false,recipes,selected_recipe:None,configuration_error,purpose,scope:None,last:None,last_request:Instant::now(),tx,response}
 }
}
impl RetrievalView{
 pub fn enabled(&self)->bool{self.purpose.is_some()&&self.scope.is_some()}
 pub fn product(&self)->Option<&str>{self.scope.as_ref().map(|s|s.product.as_str())}
 pub fn selection_changed(&mut self){self.result=None;self.last=None;self.loading=false;self.error=None;}
 pub fn start(&mut self){
  let Some(scope)=self.scope.clone()else{return;};
  if self.purpose.is_none()||self.selected_recipe.is_none()&&self.query.trim().is_empty(){return;}
  let recipe=self.selected_recipe.as_ref().and_then(|id|self.recipes.iter().find(|r|r["id"]==*id&&r["product"]==scope.product)).cloned();
  if self.selected_recipe.is_some()&&recipe.is_none(){self.error=Some("read_recipe_unavailable".into());return;}
  let id=if let Some((old,text,id,_,prior_recipe))=&self.last{if old==&scope&&text==&self.query&&prior_recipe==&recipe{id.clone()}else{new_id()}}else{new_id()};
  let work=(scope,self.query.clone(),id,None,recipe);self.enqueue(work);
 }
 fn enqueue(&mut self,work:Work){match self.tx.try_send(work.clone()){Ok(())=>{self.last=Some(work);self.loading=true;self.last_request=Instant::now();self.error=None;},Err(_)=>self.error=Some("retrieval_queue_full".into())}}
 pub fn can_next_page(&self)->bool{!self.loading&&self.last.as_ref().is_some_and(|r|r.1==self.query)&&self.result.as_ref().is_some_and(|r|r["envelope"]["page"]["next_token"].as_str().is_some())}
 pub fn next_page(&mut self){if !self.can_next_page(){return;}if let (Some(mut work),Some(token))=(self.last.clone(),self.result.as_ref().and_then(|r|r["envelope"]["page"]["next_token"].as_str()).map(str::to_owned)){work.3=Some(token);self.enqueue(work);}}
 pub fn poll(&mut self,view:&mut Investigation){
  let scope=view.projection.as_ref().and_then(Scope::from_projection);
  if self.scope!=scope{if self.scope.as_ref().map(|s|&s.product)!=scope.as_ref().map(|s|&s.product){self.selected_recipe=None;}self.scope=scope.clone();self.selection_changed();}
  let response=self.response.lock().ok().and_then(|mut s|s.take());
  if let Some((key,id,token,recipe,result))=response{if Some(&key)==self.scope.as_ref()&&self.last.as_ref().is_some_and(|r|r.2==id&&r.3==token&&r.4==recipe){
   self.loading=false;
   match result{Ok(v)=>{self.result=Some(v);self.error=None;},Err(e)=>{self.result=None;if e=="rights_blocked"{view.projection=None;view.previous_projection=None;view.selected_id=None;view.error=Some(e.clone());self.scope=None;self.last=None;self.selected_recipe=None;}self.error=Some(e);}}
  }}
  if self.result.as_ref().is_some_and(|r|r["envelope"]["outputs"].as_array().is_some_and(|a|!a.is_empty()))&&!self.loading&&self.last_request.elapsed()>=Duration::from_secs(2){
   if let Some(work)=self.last.clone(){if self.tx.try_send(work).is_ok(){self.loading=true;self.last_request=Instant::now();}}
  }
 }
}
fn new_id()->String{format!("native-read:{}:{}",std::process::id(),SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos())}
pub fn draw_result(ui:&mut bevy_egui::egui::Ui,value:&Value){
 let r=&value["envelope"];ui.label(format!("Operation: {} · Answer: {} · Coverage: {}",r["operation_status"].as_str().unwrap_or("unknown"),r["answer_disposition"].as_str().unwrap_or("unknown"),r["coverage"]["state"].as_str().unwrap_or("unknown")));
 ui.small("A candidate or packet is not source authentication, physical truth or decision acceptance. No external delivery.");
 ui.collapsing("Pinned read identities and limitations",|ui|{for key in ["semantic_snapshot_ref","attempt_id","result_id","current_access_attestation_ref"]{ui.monospace(format!("{key}: {}",r[key].as_str().unwrap_or("unavailable")));}if let Some(limits)=r["limitations"].as_array(){for l in limits{ui.label(l["message"].as_str().or_else(||l.as_str()).unwrap_or("Unperformed qualification remains unknown."));}}});
 let payload=&value["selectedEvidence"]["value"];
 if payload["schema"]=="wls.evidence-packet.v1"{
  ui.label(format!("Retained packet: {}",payload["packetDigest"].as_str().unwrap_or("unavailable")));
  if let Some(entries)=payload["manifest"].as_array(){for e in entries.iter().take(128){ui.collapsing(format!("{} · {}",e["id"].as_str().unwrap_or("unavailable"),e["disposition"].as_str().unwrap_or("unavailable")),|ui|{
   ui.label(format!("Included bytes: {} · Size: {} · Rights reference: {}",e["included"],e["sizeBytes"],e["rightsRef"].as_str().unwrap_or("unavailable")));ui.monospace(e["digest"].as_str().unwrap_or("unavailable"));
   if let Some(m)=value["packetMapping"]["value"]["entries"].as_array().and_then(|a|a.iter().find(|m|m["native_evidence_ref"]==e["id"])){ui.monospace(format!("Revision: {}",m["retrieval_record"]["revision"].as_str().unwrap_or("unknown")));if let Some(anchors)=m["source_anchors"].as_array(){for a in anchors{ui.label(format!("Source {} · bytes {}..{} · {}",a["source_record"]["id"].as_str().unwrap_or("unknown"),a["locator"]["byteStart"],a["locator"]["byteEnd"],a["locator"]["spanDigest"].as_str().unwrap_or("unknown")));}}}
  });}}
  if let Some(bindings)=value["packetMapping"]["value"]["execution_bindings"].as_array(){ui.collapsing("Original retained NCP identities — no replay",|ui|{for b in bindings{for k in ["operation_ref","execution_id","result_id","native_record_digest"]{ui.monospace(format!("{k}: {}",b[k].as_str().unwrap_or("unknown")));}}});}
 }else{
  let records=payload["record_refs"].as_array().or_else(||payload["generation_candidates"].as_array());
  bevy_egui::egui::Grid::new("retained-read-records").striped(true).show(ui,|ui|{ui.strong("Retained record");ui.strong("Exact revision");ui.end_row();if let Some(records)=records{for record in records.iter().take(40){ui.monospace(record["id"].as_str().unwrap_or("unknown"));ui.monospace(record["revision"].as_str().unwrap_or("unknown"));ui.end_row();}}});
 }
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn native_search_is_document_read_only_and_purpose_explicit(){let s=Scope{product:"materials".into(),projection_ref:"projection:1".into(),cutoff:"2026-10-19T00:00:00Z".into()};let r=request(&s,"qualified-purpose","polymer","request:1").unwrap();assert_eq!(r["data_mode"],"admitted");assert_eq!(r["analytical_operation_refs"],json!([]));assert_eq!(r["requested_scope"]["purpose"],"qualified-purpose");assert!(request(&s,"","polymer","request:1").is_err());assert!(request(&s,"qualified-purpose",&"x".repeat(4097),"request:1").is_err());}
 #[test]fn native_page_preserves_request_identity_and_explicit_scope(){let s=Scope{product:"materials".into(),projection_ref:"projection:1".into(),cutoff:"2026-10-19T00:00:00Z".into()};let first=page_request(&s,"purpose","polymer","request:1",None).unwrap();let next=page_request(&s,"purpose","polymer","request:1",Some("opaque:next")).unwrap();assert_eq!(first["request_id"],next["request_id"]);assert_eq!(first["requested_scope"],next["requested_scope"]);assert_eq!(next["budget_profile_ref"],"wls:interactive-paged.v1");assert_eq!(next["page_request"]["continuation_token"],"opaque:next");assert!(page_request(&s,"purpose","polymer","request:1",Some(&"x".repeat(2049))).is_err());}
 #[test]fn changed_read_discards_delayed_response_and_revocation_clears_capabilities(){
  let projection=json!({"dataMode":"recorded","parameters":[{"name":"product","value":"corridor"}],"admissionRef":"projection:1","cutoff":"2026-10-19T00:00:00Z"});let scope=Scope::from_projection(&projection).unwrap();let mut view=Investigation{projection:Some(projection),..Default::default()};let mut read=RetrievalView::default();read.scope=Some(scope.clone());read.last=Some((scope.clone(),"query".into(),"request:old".into(),None,None));read.result=Some(json!({"envelope":{"page":{"next_token":"old:page"}}}));read.selection_changed();*read.response.lock().unwrap()=Some((scope.clone(),"request:old".into(),None,None,Ok(json!({"envelope":{"outputs":[]}}))));read.poll(&mut view);assert!(read.result.is_none());assert!(!read.can_next_page());
  read.last=Some((scope.clone(),"query".into(),"request:new".into(),None,None));read.selected_recipe=Some("recipe:old".into());*read.response.lock().unwrap()=Some((scope,"request:new".into(),None,None,Err("rights_blocked".into())));read.poll(&mut view);assert!(view.projection.is_none());assert!(read.last.is_none());assert!(read.selected_recipe.is_none());assert!(!read.enabled());
 }
 #[test]fn retained_result_inspector_has_a_cpu_only_semantic_render_path(){
  let result=json!({"envelope":{"operation_status":"partial","answer_disposition":"partial","coverage":{"state":"partial"},"limitations":[]},"selectedEvidence":{"value":{"record_refs":[{"id":"record:1","revision":"revision:1"}]}}});let ctx=bevy_egui::egui::Context::default();let frame=ctx.run(Default::default(),|ctx|{bevy_egui::egui::CentralPanel::default().show(ctx,|ui|draw_result(ui,&result));});assert!(!frame.shapes.is_empty());
 }
}
