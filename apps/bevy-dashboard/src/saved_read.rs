//! Immutable native read bookmark. Not a permission, cache, or execution journal.
use serde::{Deserialize,Serialize};
use serde_json::{Value,json};
use crate::findings::Scope;
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SavedRead{
 pub request:Value,
 pub selection:Value,
 pub projection_ref:String,
 pub attempt_id:String,
 pub semantic_snapshot_ref:String,
}
fn text(v:&str,max:usize)->bool{!v.is_empty()&&v.len()<=max&&!v.chars().any(char::is_control)}
impl SavedRead{
 pub fn validate(&self,product:&str,cutoff:&str)->Result<(),String>{
  crate::retrieval_wire::validate(&self.request).map_err(str::to_owned)?;
  let r=&self.request;
  if !text(&self.projection_ref,256)||!text(&self.attempt_id,256)||!text(&self.semantic_snapshot_ref,256)||r.get("page_request").is_some()||r["data_mode"]!="admitted"||r["requested_scope"]["action"]!="internal-display"||r["requested_scope"]["product"]!=product||r["temporal_scope"]["mode"]!="system-available-as-of"||r["temporal_scope"]["system_cutoff"]!=cutoff{return Err("saved_read_scope".into());}
  let selection=self.selection.as_object().ok_or("saved_read_selection")?;
  if selection.len()!=1{return Err("saved_read_selection".into());}
  if r["intent"]["type"]=="text"{if self.selection["text"]!=r["intent"]["text"]{return Err("saved_read_selection".into());}}
  else if !self.selection["recipeId"].as_str().is_some_and(|v|text(v,256)){return Err("saved_read_selection".into());}
  Ok(())
 }
 pub fn request_for(&self,scope:&Scope,purpose:&str,token:Option<&str>)->Result<Value,String>{
  self.validate(&scope.product,&scope.cutoff)?;
  if self.projection_ref!=scope.projection_ref||self.request["requested_scope"]["purpose"]!=purpose{return Err("saved_read_scope".into());}
  let mut request=self.request.clone();
  if let Some(token)=token{request["page_request"]=json!({"continuation_token":token});crate::retrieval_wire::validate(&request).map_err(str::to_owned)?;}
  Ok(request)
 }
 pub fn verify_response(&self,value:&Value)->Result<(),String>{
  let r=&value["envelope"];
  if r["operation_status"]=="refused"{return Err("rights_blocked".into());}
  if !matches!(r["operation_status"].as_str(),Some("complete"|"partial"))||r["request_id"]!=self.request["request_id"]||r["attempt_id"]!=self.attempt_id||r["semantic_snapshot_ref"]!=self.semantic_snapshot_ref||!r["outputs"].as_array().is_some_and(|x|!x.is_empty()){return Err("saved_read_unavailable".into());}
  Ok(())
 }
}
#[cfg(test)]mod tests{
 use super::*;
 fn fixture()->(SavedRead,Scope){let scope=Scope{product:"materials".into(),projection_ref:"projection:1".into(),cutoff:"2026-10-19T00:00:00Z".into()};let r=crate::retrieval_view::page_request(&scope,"purpose","polymer","request:1",None).unwrap();(SavedRead{request:r,selection:json!({"text":"polymer"}),projection_ref:scope.projection_ref.clone(),attempt_id:"attempt:original".into(),semantic_snapshot_ref:"snapshot:original".into()},scope)}
 #[test]fn bookmark_is_pinned_to_scope_and_current_host_purpose(){let (saved,scope)=fixture();assert_eq!(saved.request_for(&scope,"purpose",None).unwrap(),saved.request);assert!(saved.request_for(&scope,"wrong",None).is_err());let mut other=scope.clone();other.cutoff="2026-10-20T00:00:00Z".into();assert!(saved.request_for(&other,"purpose",None).is_err());other=scope;other.projection_ref="projection:changed".into();assert!(saved.request_for(&other,"purpose",None).is_err());}
 #[test]fn bookmark_rejects_old_capabilities_and_mixed_selection(){let (mut saved,scope)=fixture();saved.request["page_request"]=json!({"continuation_token":"old:capability"});assert!(saved.validate(&scope.product,&scope.cutoff).is_err());saved.request.as_object_mut().unwrap().remove("page_request");saved.selection=json!({"text":"different"});assert!(saved.validate(&scope.product,&scope.cutoff).is_err());}
 #[test]fn reopen_response_must_keep_original_attempt_and_snapshot(){let(saved,_)=fixture();let mut v=json!({"envelope":{"operation_status":"partial","request_id":"request:1","attempt_id":"attempt:original","semantic_snapshot_ref":"snapshot:original","outputs":[{"ref":"candidate:1"}]}});assert!(saved.verify_response(&v).is_ok());v["envelope"]["attempt_id"]=json!("attempt:new");assert!(saved.verify_response(&v).is_err());v["envelope"]["operation_status"]=json!("refused");assert_eq!(saved.verify_response(&v).unwrap_err(),"rights_blocked");}
}
