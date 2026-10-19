//! Persistent UI references only. Reopening does not execute or admit evidence.
use crate::view::SavedView;
use bevy::prelude::Resource;
use std::{fs::{self,OpenOptions},io::Write,path::PathBuf,sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{SystemTime,UNIX_EPOCH}};
pub enum Request{Save(SavedView),Load}
#[derive(Resource)]
pub struct SavedViews{tx:SyncSender<Request>,latest:Arc<Mutex<Option<Result<Option<SavedView>,String>>>>}
fn perform(path:&PathBuf,request:Request)->Result<Option<SavedView>,String>{
 match request{
  Request::Save(view)=>{
   let data=serde_json::to_vec(&view).map_err(|_|"saved_view_json")?;if data.len()>16384{return Err("saved_view_size_limit".into());}
   if let Some(parent)=path.parent(){fs::create_dir_all(parent).map_err(|_|"saved_view_directory")?;}
   let nonce=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"saved_view_clock")?.as_nanos();let temp=path.with_extension(format!("{nonce}.tmp"));
   let mut file=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(|_|"saved_view_open")?;
   file.write_all(&data).and_then(|_|file.sync_all()).map_err(|_|"saved_view_write")?;
   fs::rename(&temp,path).map_err(|_|"saved_view_commit")?;Ok(None)
  },
  Request::Load=>{
   let file=fs::File::open(path).map_err(|_|"saved_view_unavailable")?;
   use std::io::Read;let mut raw=Vec::new();file.take(16385).read_to_end(&mut raw).map_err(|_|"saved_view_read")?;
   if raw.len()>16384{return Err("saved_view_size_limit".into());}
   let view:SavedView=serde_json::from_slice(&raw).map_err(|_|"saved_view_schema")?;
   if view.schema!="wls.view.v1"||!matches!(view.product.as_str(),"corridor"|"materials"|"procurement")||view.projection_id.len()>256||view.selected_id.as_ref().is_some_and(|id|id.len()>256){return Err("saved_view_contract".into());}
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
  let view=SavedView{schema:"wls.view.v1".into(),projection_id:"projection:retained".into(),release_ref:"release:retained".into(),cutoff:"2026-10-18T17:00:00Z".into(),product:"corridor".into(),selected_id:Some("domain:event".into())};
  assert!(perform(&path,Request::Save(view)).unwrap().is_none());let reopened=perform(&path,Request::Load).unwrap().unwrap();assert_eq!(reopened.selected_id.as_deref(),Some("domain:event"));
  fs::write(&path,b"{broken").unwrap();assert!(perform(&path,Request::Load).is_err());fs::remove_dir_all(root).unwrap();
 }
}
