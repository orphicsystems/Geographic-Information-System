//! Persistent UI references only. Reopening does not execute or admit evidence.
use crate::view::SavedView;
#[cfg(unix)]use std::os::unix::fs::{DirBuilderExt,OpenOptionsExt};
use bevy::prelude::Resource;
use std::{fs::{self,OpenOptions},io::Write,path::PathBuf,sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{SystemTime,UNIX_EPOCH}};
pub enum Request{Save(SavedView),Load}
#[derive(Resource)]
pub struct SavedViews{tx:SyncSender<Request>,latest:Arc<Mutex<Option<Result<Option<SavedView>,String>>>>}
fn validate(view:&SavedView)->Result<(),String>{
 if !matches!(view.schema.as_str(),"wls.view.v1"|"wls.view.v2")||view.schema=="wls.view.v1"&&view.read.is_some()||!matches!(view.product.as_str(),"corridor"|"materials"|"procurement")||view.projection_id.is_empty()||view.projection_id.len()>256||view.selected_id.as_ref().is_some_and(|id|id.len()>256){return Err("saved_view_contract".into());}
 if let Some(read)=&view.read{read.validate(&view.product,&view.cutoff)?;}Ok(())
}
fn perform(path:&PathBuf,request:Request)->Result<Option<SavedView>,String>{
 match request{
  Request::Save(view)=>{
   validate(&view)?;
   let data=serde_json::to_vec(&view).map_err(|_|"saved_view_json")?;if data.len()>16384{return Err("saved_view_size_limit".into());}
   if let Some(parent)=path.parent(){let mut builder=fs::DirBuilder::new();builder.recursive(true);#[cfg(unix)]builder.mode(0o700);builder.create(parent).map_err(|_|"saved_view_directory")?;}
   let nonce=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"saved_view_clock")?.as_nanos();let temp=path.with_extension(format!("{nonce}.tmp"));
   let mut options=OpenOptions::new();options.write(true).create_new(true);#[cfg(unix)]options.mode(0o600);
   let mut file=options.open(&temp).map_err(|_|"saved_view_open")?;
   file.write_all(&data).and_then(|_|file.sync_all()).map_err(|_|"saved_view_write")?;
   fs::rename(&temp,path).map_err(|_|"saved_view_commit")?;
   #[cfg(unix)]if let Some(parent)=path.parent(){fs::File::open(parent).and_then(|dir|dir.sync_all()).map_err(|_|"saved_view_directory_sync")?;}Ok(None)
  },
  Request::Load=>{
   let file=fs::File::open(path).map_err(|_|"saved_view_unavailable")?;
   use std::io::Read;let mut raw=Vec::new();file.take(16385).read_to_end(&mut raw).map_err(|_|"saved_view_read")?;
   if raw.len()>16384{return Err("saved_view_size_limit".into());}
   let view:SavedView=serde_json::from_slice(&raw).map_err(|_|"saved_view_schema")?;
   validate(&view)?;
   Ok(Some(view))
  }
 }
}
impl Default for SavedViews{
 fn default()->Self{
  let path=std::env::var_os("WLS_NATIVE_VIEW_FILE").map(PathBuf::from).unwrap_or_else(||PathBuf::from("local-results/native-saved-view.json"));
  let(tx,rx)=sync_channel::<Request>(1);let latest=Arc::new(Mutex::new(None));let output=latest.clone();
  std::thread::spawn(move||{while let Ok(request)=rx.recv(){let result=perform(&path,request);if let Ok(mut slot)=output.lock(){*slot=Some(result);}}});Self{tx,latest}
 }
}
impl SavedViews{
 pub fn request(&self,request:Request)->Result<(),String>{self.tx.try_send(request).map_err(|_|"saved_view_busy".into())}
 pub fn poll(&self)->Option<Result<Option<SavedView>,String>>{self.latest.lock().ok().and_then(|mut slot|slot.take())}
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn persistent_references_reopen_and_corrupt_view_refuses(){
  let root=std::env::temp_dir().join(format!("wls-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let view=SavedView{schema:"wls.view.v1".into(),projection_id:"projection:retained".into(),release_ref:"release:retained".into(),cutoff:"2026-10-18T17:00:00Z".into(),product:"corridor".into(),selected_id:Some("domain:event".into()),read:None};
  assert!(perform(&path,Request::Save(view)).unwrap().is_none());
  #[cfg(unix)]{use std::os::unix::fs::PermissionsExt;assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777,0o600);assert_eq!(fs::metadata(&root).unwrap().permissions().mode() & 0o777,0o700);}
  let reopened=perform(&path,Request::Load).unwrap().unwrap();assert_eq!(reopened.selected_id.as_deref(),Some("domain:event"));
  fs::write(&path,b"{broken").unwrap();assert!(perform(&path,Request::Load).is_err());fs::remove_dir_all(root).unwrap();
 }
 #[test]fn native_v2_keeps_exact_typed_request_without_saved_delivery_capabilities(){
  let root=std::env::temp_dir().join(format!("wls-typed-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let scope=crate::findings::Scope{product:"corridor".into(),projection_ref:"projection:retained".into(),cutoff:"2026-10-18T17:00:00Z".into()};
  let catalog:serde_json::Value=serde_json::from_str(include_str!("../../../fixtures/synthetic/read-recipes.json")).unwrap();let recipe=&catalog["recipes"][1];
  let request=crate::read_recipes::request(recipe,&scope,"fixture-purpose","request:retained",None).unwrap();
  let read=crate::saved_read::SavedRead{request:request.clone(),selection:serde_json::json!({"recipeId":recipe["id"]}),projection_ref:scope.projection_ref.clone(),attempt_id:"attempt:retained".into(),semantic_snapshot_ref:"snapshot:retained".into()};
  let mut view=SavedView{schema:"wls.view.v2".into(),projection_id:"view:retained".into(),release_ref:"release:retained".into(),cutoff:scope.cutoff.clone(),product:scope.product.clone(),selected_id:None,read:Some(read)};
  assert!(perform(&path,Request::Save(view.clone())).unwrap().is_none());let restored=perform(&path,Request::Load).unwrap().unwrap();assert_eq!(restored.read.as_ref().unwrap().request,request);
  assert!(restored.read.as_ref().unwrap().request.get("page_request").is_none());
  view.schema="wls.view.v1".into();assert!(perform(&path,Request::Save(view)).is_err());fs::remove_dir_all(root).unwrap();
 }

}
