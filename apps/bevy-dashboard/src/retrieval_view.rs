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
type Response=(Scope,String,Result<Value,String>);
#[derive(Resource)]pub struct RetrievalView{
 pub query:String,pub result:Option<Value>,pub error:Option<String>,pub loading:bool,
 purpose:Option<String>,scope:Option<Scope>,last:Option<(Scope,String,String)>,last_request:Instant,
 tx:SyncSender<(Scope,String,String)>,response:Arc<Mutex<Option<Response>>>,
}
impl Default for RetrievalView{
 fn default()->Self{
  let purpose=std::env::var("WLS_RETRIEVAL_PURPOSE").ok().filter(|s|!s.trim().is_empty()&&s.len()<=256);
  let worker_purpose=purpose.clone();let(tx,rx)=sync_channel::<(Scope,String,String)>(1);let response=Arc::new(Mutex::new(None));let out=response.clone();
  std::thread::spawn(move||while let Ok((scope,text,id))=rx.recv(){let result=worker_purpose.as_deref().ok_or("retrieval_purpose_unbound".to_owned()).and_then(|p|request(&scope,p,&text,&id)).and_then(|r|crate::view::fetch_retrieval(&r));if let Ok(mut slot)=out.lock(){*slot=Some((scope,id,result));}});
  Self{query:String::new(),result:None,error:None,loading:false,purpose,scope:None,last:None,last_request:Instant::now(),tx,response}
 }
}
impl RetrievalView{
 pub fn enabled(&self)->bool{self.purpose.is_some()&&self.scope.is_some()}
 pub fn start(&mut self){
  let Some(scope)=self.scope.clone()else{return;};
  if self.purpose.is_none()||self.query.trim().is_empty(){return;}
  let id=if let Some((old,text,id))=&self.last{if old==&scope&&text==&self.query{id.clone()}else{new_id()}}else{new_id()};
  let work=(scope,self.query.clone(),id);match self.tx.try_send(work.clone()){Ok(())=>{self.last=Some(work);self.loading=true;self.last_request=Instant::now();self.error=None;},Err(_)=>self.error=Some("retrieval_queue_full".into())}
 }
 pub fn poll(&mut self,view:&mut Investigation){
  let scope=view.projection.as_ref().and_then(Scope::from_projection);
  if self.scope!=scope{self.scope=scope.clone();self.result=None;self.error=None;self.loading=false;self.last=None;}
  let response=self.response.lock().ok().and_then(|mut s|s.take());
  if let Some((key,id,result))=response{if Some(&key)==self.scope.as_ref()&&self.last.as_ref().is_some_and(|r|r.2==id){
   self.loading=false;
   match result{Ok(v)=>{self.result=Some(v);self.error=None;},Err(e)=>{self.result=None;if e=="rights_blocked"{view.projection=None;view.previous_projection=None;view.selected_id=None;view.error=Some(e.clone());self.scope=None;}self.error=Some(e);}}
  }}
  if self.result.as_ref().is_some_and(|r|r["envelope"]["outputs"].as_array().is_some_and(|a|!a.is_empty()))&&!self.loading&&self.last_request.elapsed()>=Duration::from_secs(2){
   if let Some(work)=self.last.clone(){if self.tx.try_send(work).is_ok(){self.loading=true;self.last_request=Instant::now();}}
  }
 }
}
fn new_id()->String{format!("native-read:{}:{}",std::process::id(),SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos())}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn native_search_is_document_read_only_and_purpose_explicit(){let s=Scope{product:"materials".into(),projection_ref:"projection:1".into(),cutoff:"2026-10-19T00:00:00Z".into()};let r=request(&s,"qualified-purpose","polymer","request:1").unwrap();assert_eq!(r["data_mode"],"admitted");assert_eq!(r["analytical_operation_refs"],json!([]));assert_eq!(r["requested_scope"]["purpose"],"qualified-purpose");assert!(request(&s,"","polymer","request:1").is_err());assert!(request(&s,"qualified-purpose",&"x".repeat(4097),"request:1").is_err());}
}
