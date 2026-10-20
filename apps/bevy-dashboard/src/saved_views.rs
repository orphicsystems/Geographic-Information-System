//! Persistent UI references only. Reopening does not execute or admit evidence.
use crate::view::SavedView;
#[cfg(unix)]use std::os::unix::fs::{DirBuilderExt,OpenOptionsExt};
use bevy::prelude::Resource;
use std::{fs::{self,OpenOptions},io::Write,path::PathBuf,sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{SystemTime,UNIX_EPOCH}};
pub enum Request{Save(SavedView),Load{generation:u64}}
pub struct PreparedView{pub view:SavedView,pub projection:serde_json::Value,pub scientific:Option<(serde_json::Value,serde_json::Value)>,
 pub graph:Option<(serde_json::Value,serde_json::Value)>,ready:std::time::Instant}
pub struct Response{pub generation:Option<u64>,pub result:Result<Option<PreparedView>,String>}
impl PreparedView{
 pub fn commit(self,state:&mut crate::view::Investigation,science:&mut crate::retained_science::RetainedScience,graph:&mut crate::retained_graph::RetainedGraph,generation:u64)->Result<SavedView,String>{
  if state.generation!=generation{return Err("obsolete_saved_view".into());}
  if self.ready.elapsed()>std::time::Duration::from_secs(5){return Err("saved_view_check_expired".into());}
  // Prepare the complete replacement off-screen before touching the live view.
  validate(&self.view)?;
  let mut candidate=crate::view::Investigation{projection:Some(self.projection),generation,..Default::default()};
  candidate.restore(self.view.clone())?;
  if self.view.scientific.is_some()!=self.scientific.is_some()||self.view.graph.is_some()!=self.graph.is_some(){return Err("saved_selection_preflight_missing".into());}
  if self.scientific.is_some()||self.graph.is_some(){
   let scope=candidate.projection.as_ref().and_then(crate::retained_science::Scope::from_projection).ok_or("saved_selection_scope")?;
   if let Some((history,detail))=&self.scientific{self.view.scientific.as_ref().unwrap().verify(&scope,history,detail)?;}
   if let Some((value,detail))=&self.graph{self.view.graph.as_ref().unwrap().verify(&scope,value,detail)?;}
  }
  // Both panes passed pure validation. Installs perform no awaited I/O and
  // repeat the same checks before replacing their in-memory state.
  if let Some((history,detail))=self.scientific{
   science.install_saved(&candidate,self.view.scientific.as_ref().unwrap(),history,detail)?;
  }else{science.clear_saved(&candidate);}
  if let Some((value,detail))=self.graph{
   graph.install_saved(&candidate,self.view.graph.as_ref().unwrap(),value,detail)?;
  }else{graph.clear_saved(&candidate);}
  candidate.previous_projection=state.projection.as_ref().filter(|p|candidate.projection.as_ref().is_some_and(|next|p["parameters"][0]["value"]==next["parameters"][0]["value"]&&p["dataMode"]==next["dataMode"])).cloned();
  *state=candidate;Ok(self.view)
 }
}
fn prepare(view:SavedView)->Result<PreparedView,String>{
 validate(&view)?;
 let deadline=std::time::Instant::now()+std::time::Duration::from_secs(10);
 let projection=crate::view::fetch_saved(&view,deadline)?;
 let mut candidate=crate::view::Investigation{projection:Some(projection.clone()),..Default::default()};
 candidate.restore(view.clone())?;
 let scope=crate::retained_science::Scope::from_projection(&projection);
 let scientific=if let Some(saved)=&view.scientific{
  let scope=scope.as_ref().ok_or("saved_scientific_unavailable")?;
  if &saved.scope!=scope{return Err("saved_scientific_selection".into());}
  let detail=crate::view::fetch_scientific_before(scope,Some(saved.reference()),deadline)?;
  let history=crate::view::fetch_scientific_before(scope,None,deadline)?;
  saved.verify(scope,&history,&detail)?;Some((history,detail))
 }else{None};
 let graph=if let Some(saved)=&view.graph{
  if Some(&saved.scope)!=scope.as_ref(){return Err("saved_graph_selection".into());}
  Some(crate::retained_graph::reopen_saved(saved,deadline)?)
 }else{None};
 if std::time::Instant::now()>=deadline{return Err("saved_read_deadline".into());}
 Ok(PreparedView{view,projection,scientific,graph,ready:std::time::Instant::now()})
}
#[derive(Resource)]
pub struct SavedViews{tx:SyncSender<Request>,latest:Arc<Mutex<Option<Response>>>}
fn validate(view:&SavedView)->Result<(),String>{
 if !matches!(view.schema.as_str(),"wls.view.v1"|"wls.view.v2"|"wls.view.v3"|"wls.view.v4"|"wls.view.v5")||view.schema=="wls.view.v1"&&view.read.is_some()||!matches!(view.product.as_str(),"corridor"|"materials"|"procurement")||view.projection_id.is_empty()||view.projection_id.len()>256||view.selected_id.as_ref().is_some_and(|id|id.len()>256){return Err("saved_view_contract".into());}
 if !matches!(view.schema.as_str(),"wls.view.v3"|"wls.view.v4"|"wls.view.v5")&&view.scientific.is_some()||view.schema=="wls.view.v3"&&view.scientific.is_none(){return Err("saved_view_contract".into());}
 if matches!(view.schema.as_str(),"wls.view.v4"|"wls.view.v5")!=view.graph.is_some(){return Err("saved_view_contract".into());}
 if let Some(science)=&view.scientific{science.validate(&view.product,&view.cutoff)?;}
 if let Some(graph)=&view.graph{graph.validate(&view.product,&view.cutoff)?;if (view.schema=="wls.view.v5")!=graph.review.is_some(){return Err("saved_view_contract".into());}}
 if let Some(read)=&view.read{read.validate(&view.product,&view.cutoff)?;}Ok(())
}
#[cfg(test)]
fn perform(path:&PathBuf,request:Request)->Result<Option<SavedView>,String>{perform_guarded(path,request,None)}
fn perform_guarded(path:&PathBuf,request:Request,expires:Option<std::time::Instant>)->Result<Option<SavedView>,String>{
 match request{
  Request::Save(view)=>{
   validate(&view)?;
   let guard=||if expires.is_some_and(|t|std::time::Instant::now()>=t){Err("saved_view_check_expired".to_owned())}else{Ok(())};
   guard()?;
   let data=serde_json::to_vec(&view).map_err(|_|"saved_view_json")?;if data.len()>16384{return Err("saved_view_size_limit".into());}
   if let Some(parent)=path.parent(){let mut builder=fs::DirBuilder::new();builder.recursive(true);#[cfg(unix)]builder.mode(0o700);builder.create(parent).map_err(|_|"saved_view_directory")?;}
   let nonce=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"saved_view_clock")?.as_nanos();let temp=path.with_extension(format!("{nonce}.tmp"));
   let mut options=OpenOptions::new();options.write(true).create_new(true);#[cfg(unix)]options.mode(0o600);
   let mut file=options.open(&temp).map_err(|_|"saved_view_open")?;
   let result=(||{
    file.write_all(&data).and_then(|_|file.sync_all()).map_err(|_|"saved_view_write")?;guard()?;
    fs::rename(&temp,path).map_err(|_|"saved_view_commit")?;
    #[cfg(unix)]if let Some(parent)=path.parent(){fs::File::open(parent).and_then(|dir|dir.sync_all()).map_err(|_|"saved_view_directory_sync")?;}Ok(None)
   })();
   if result.is_err(){let _=fs::remove_file(&temp);}result
  },
  Request::Load{..}=>{
   let file=fs::File::open(path).map_err(|_|"saved_view_unavailable")?;
   use std::io::Read;let mut raw=Vec::new();file.take(16385).read_to_end(&mut raw).map_err(|_|"saved_view_read")?;
   if raw.len()>16384{return Err("saved_view_size_limit".into());}
   let wire=std::str::from_utf8(&raw).map_err(|_|"saved_view_schema")?;
   let value=crate::codec::parse(wire).map_err(|_|"saved_view_schema")?;
   if !matches!(value["schema"].as_str(),Some("wls.view.v3"|"wls.view.v4"|"wls.view.v5"))&&value.get("scientific").is_some()
    ||!matches!(value["schema"].as_str(),Some("wls.view.v4"|"wls.view.v5"))&&value.get("graph").is_some(){return Err("saved_view_contract".into());}
   let view:SavedView=serde_json::from_value(value).map_err(|_|"saved_view_schema")?;
   validate(&view)?;
   Ok(Some(view))
  }
 }
}
impl Default for SavedViews{
 fn default()->Self{
  let path=std::env::var_os("WLS_NATIVE_VIEW_FILE").map(PathBuf::from).unwrap_or_else(||PathBuf::from("local-results/native-saved-view.json"));
  let(tx,rx)=sync_channel::<Request>(1);let latest=Arc::new(Mutex::new(None));let output=latest.clone();
  std::thread::spawn(move||{while let Ok(request)=rx.recv(){let generation=match &request{Request::Load{generation}=>Some(*generation),_=>None};
   let preflight=match &request{
    Request::Save(view) if view.scientific.is_some()||view.graph.is_some()=>prepare(view.clone()).map(|p|Some(p.ready+std::time::Duration::from_secs(5))),
    _=>Ok(None),
   };
   let result=preflight.and_then(|expires|perform_guarded(&path,request,expires)).and_then(|v|v.map(prepare).transpose());
   if let Ok(mut slot)=output.lock(){*slot=Some(Response{generation,result});}}});Self{tx,latest}
 }
}
impl SavedViews{
 pub fn request(&self,request:Request)->Result<(),String>{self.tx.try_send(request).map_err(|_|"saved_view_busy".into())}
 pub fn poll(&self)->Option<Response>{self.latest.lock().ok().and_then(|mut slot|slot.take())}
}
#[cfg(test)]mod tests{
 use super::*;
 fn scientific_fixture()->(SavedView,serde_json::Value,serde_json::Value,serde_json::Value){
  let c=crate::codec::parse(include_str!("../../../contracts/golden-vectors/scientific-display-corpus.json")).unwrap();
  let scope=serde_json::from_value(c["scope"].clone()).unwrap();
  let saved=crate::saved_scientific::SavedScientific::pin(&scope,&c["history"],&c["details"][0]).unwrap();
  let projection=serde_json::json!({"id":"projection:saved","releaseRef":"release:saved","dataMode":"recorded",
   "admissionRef":scope.projection_ref,"cutoff":scope.cutoff,"inputCutoff":scope.input_cutoff,
   "parameters":[{"value":scope.product}],"rows":[{"id":"domain:exact"}]});
  let view=SavedView{schema:"wls.view.v3".into(),projection_id:"projection:saved".into(),release_ref:"release:saved".into(),
   cutoff:scope.cutoff,product:scope.product,selected_id:Some("domain:exact".into()),read:None,scientific:Some(saved),graph:None};
  (view,projection,c["history"].clone(),c["details"][0].clone())
 }
 #[test]fn native_scientific_file_keeps_inert_identity_and_rejects_legacy_fields_and_duplicate_json(){
  let root=std::env::temp_dir().join(format!("wls-science-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let (view,_,_,_)=scientific_fixture();
  perform(&path,Request::Save(view.clone())).unwrap();
  let restored=perform(&path,Request::Load{generation:1}).unwrap().unwrap();
  assert_eq!(restored.scientific,view.scientific);
  let wire=fs::read_to_string(&path).unwrap();assert!(!wire.contains("output"));assert!(!wire.contains("validUntil"));
  for schema in ["wls.view.v1","wls.view.v2"]{
   let mut v=view.clone();v.schema=schema.into();assert!(perform(&path,Request::Save(v.clone())).is_err());
   v.scientific=None;let mut value=serde_json::to_value(v).unwrap();value["scientific"]=serde_json::Value::Null;
   fs::write(&path,serde_json::to_vec(&value).unwrap()).unwrap();assert!(perform(&path,Request::Load{generation:1}).is_err());
  }
  let duplicate=wire.replacen("\"purpose\":","\"purpose\":\"duplicate\",\"purpose\":",1);
  fs::write(&path,duplicate).unwrap();assert!(perform(&path,Request::Load{generation:1}).is_err());
  fs::remove_dir_all(root).unwrap();
 }
 #[test]fn scientific_restore_commits_exact_selection_and_rejects_stale_missing_or_substituted_preflight(){
  let (view,projection,history,detail)=scientific_fixture();
  let mut science=crate::retained_science::RetainedScience::default();let mut graph=crate::retained_graph::RetainedGraph::default();
  let mut state=crate::view::Investigation{projection:Some(serde_json::json!({"id":"previous"})),generation:7,..Default::default()};
  let prepare=|v:SavedView,p:serde_json::Value,d:serde_json::Value|PreparedView{view:v,projection:p,scientific:Some((history.clone(),d)),graph:None,ready:std::time::Instant::now()};
  assert!(prepare(view.clone(),projection.clone(),detail.clone()).commit(&mut state,&mut science,&mut graph,6).is_err());
  assert_eq!(state.projection.as_ref().unwrap()["id"],"previous");
  let mut wrong=view.clone();wrong.selected_id=Some("domain:absent".into());
  assert!(prepare(wrong,projection.clone(),detail.clone()).commit(&mut state,&mut science,&mut graph,7).is_err());
  assert_eq!(state.projection.as_ref().unwrap()["id"],"previous");
  let mut wrong=detail.clone();wrong["entry"]["occurrenceDigest"]=serde_json::json!("sha256:".to_owned()+&"b".repeat(64));
  assert!(prepare(view.clone(),projection.clone(),wrong).commit(&mut state,&mut science,&mut graph,7).is_err());
  assert_eq!(state.projection.as_ref().unwrap()["id"],"previous");
  let mut expired=prepare(view.clone(),projection.clone(),detail.clone());expired.ready-=std::time::Duration::from_secs(6);
  assert!(expired.commit(&mut state,&mut science,&mut graph,7).is_err());
  prepare(view.clone(),projection,detail).commit(&mut state,&mut science,&mut graph,7).unwrap();
  assert_eq!(state.selected_id.as_deref(),Some("domain:exact"));
  assert_eq!(science.saved_selection(&state).unwrap(),view.scientific);
  science.select_receipt(view.scientific.as_ref().unwrap().reference());
  assert!(science.saved_selection(&state).is_err());
 }
 #[test]fn persistent_references_reopen_and_corrupt_view_refuses(){
  let root=std::env::temp_dir().join(format!("wls-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let view=SavedView{schema:"wls.view.v1".into(),projection_id:"projection:retained".into(),release_ref:"release:retained".into(),cutoff:"2026-10-18T17:00:00Z".into(),product:"corridor".into(),selected_id:Some("domain:event".into()),read:None,scientific:None,graph:None};
  assert!(perform(&path,Request::Save(view)).unwrap().is_none());
  #[cfg(unix)]{use std::os::unix::fs::PermissionsExt;assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777,0o600);assert_eq!(fs::metadata(&root).unwrap().permissions().mode() & 0o777,0o700);}
  let reopened=perform(&path,Request::Load{generation:0}).unwrap().unwrap();assert_eq!(reopened.selected_id.as_deref(),Some("domain:event"));
  fs::write(&path,b"{broken").unwrap();assert!(perform(&path,Request::Load{generation:0}).is_err());fs::remove_dir_all(root).unwrap();
 }
 #[test]fn native_v2_keeps_exact_typed_request_without_saved_delivery_capabilities(){
  let root=std::env::temp_dir().join(format!("wls-typed-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let scope=crate::findings::Scope{product:"corridor".into(),projection_ref:"projection:retained".into(),cutoff:"2026-10-18T17:00:00Z".into()};
  let catalog:serde_json::Value=serde_json::from_str(include_str!("../../../fixtures/synthetic/read-recipes.json")).unwrap();let recipe=&catalog["recipes"][1];
  let request=crate::read_recipes::request(recipe,&scope,"fixture-purpose","request:retained",None).unwrap();
  let read=crate::saved_read::SavedRead{request:request.clone(),selection:serde_json::json!({"recipeId":recipe["id"]}),projection_ref:scope.projection_ref.clone(),attempt_id:"attempt:retained".into(),semantic_snapshot_ref:"snapshot:retained".into()};
  let mut view=SavedView{schema:"wls.view.v2".into(),projection_id:"view:retained".into(),release_ref:"release:retained".into(),cutoff:scope.cutoff.clone(),product:scope.product.clone(),selected_id:None,read:Some(read),scientific:None,graph:None};
  assert!(perform(&path,Request::Save(view.clone())).unwrap().is_none());let restored=perform(&path,Request::Load{generation:0}).unwrap().unwrap();assert_eq!(restored.read.as_ref().unwrap().request,request);
  assert!(restored.read.as_ref().unwrap().request.get("page_request").is_none());
  view.schema="wls.view.v1".into();assert!(perform(&path,Request::Save(view)).is_err());fs::remove_dir_all(root).unwrap();
 }
 fn graph_fixture()->(SavedView,serde_json::Value,serde_json::Value,serde_json::Value,serde_json::Value,serde_json::Value){
  let (mut view,p,h,d)=scientific_fixture();
  let c=crate::codec::parse(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let scope=crate::retained_science::Scope::from_projection(&p).unwrap();
  let mut g=c["graph"].clone();let mut source=c["detail"].clone();
  // Authored client transaction fixture, not a new Ledger/source qualification.
  for value in [&mut g,&mut source]{
   value["product"]=serde_json::json!(scope.product);value["projectionRef"]=serde_json::json!(scope.projection_ref);
   value["cutoff"]=serde_json::json!(scope.cutoff);value["inputCutoff"]=serde_json::json!(scope.input_cutoff);
   value["purpose"]=h["purpose"].clone();
  }
  view.schema="wls.view.v4".into();view.graph=Some(crate::saved_graph::SavedGraph::pin(&scope,&g,&source).unwrap());
  (view,p,h,d,g,source)
 }
 #[test]fn graph_and_scientific_restore_validate_together_before_any_pane_changes(){
  let (original,p,h,d,g,source)=graph_fixture();
  let mut state=crate::view::Investigation{projection:Some(p.clone()),generation:9,..Default::default()};
  state.restore(original.clone()).unwrap();
  let mut science=crate::retained_science::RetainedScience::default();let mut graph=crate::retained_graph::RetainedGraph::default();
  science.install_saved(&state,original.scientific.as_ref().unwrap(),h.clone(),d.clone()).unwrap();
  graph.install_saved(&state,original.graph.as_ref().unwrap(),g.clone(),source.clone()).unwrap();
  let c=crate::codec::parse(include_str!("../../../contracts/golden-vectors/scientific-display-corpus.json")).unwrap();
  let next_detail=c["details"][1].clone();let scope=crate::retained_science::Scope::from_projection(&p).unwrap();
  let mut next=original.clone();next.scientific=Some(crate::saved_scientific::SavedScientific::pin(&scope,&h,&next_detail).unwrap());
  let prepare=|detail:serde_json::Value|PreparedView{view:next.clone(),projection:p.clone(),scientific:Some((h.clone(),next_detail.clone())),
   graph:Some((g.clone(),detail)),ready:std::time::Instant::now()};
  let mut wrong=source.clone();let text=wrong["content"]["value"].as_str().unwrap().to_owned();
  wrong["content"]["value"]=serde_json::json!("X".to_owned()+&text[1..]);
  assert!(prepare(wrong).commit(&mut state,&mut science,&mut graph,9).is_err());
  assert_eq!(science.saved_selection(&state).unwrap(),original.scientific);
  assert_eq!(graph.saved_selection(&state).unwrap(),original.graph);
  assert_eq!(state.projection.as_ref().unwrap(),&p);
  let mut missing=prepare(source.clone());missing.graph=None;
  assert!(missing.commit(&mut state,&mut science,&mut graph,9).is_err());
  assert_eq!(science.saved_selection(&state).unwrap(),original.scientific);
  prepare(source).commit(&mut state,&mut science,&mut graph,9).unwrap();
  assert_eq!(science.saved_selection(&state).unwrap(),next.scientific);
  assert_eq!(graph.saved_selection(&state).unwrap(),next.graph);
  let mut bare=original.clone();bare.schema="wls.view.v1".into();bare.scientific=None;bare.graph=None;
  PreparedView{view:bare,projection:p,scientific:None,graph:None,ready:std::time::Instant::now()}
   .commit(&mut state,&mut science,&mut graph,9).unwrap();
  assert!(science.saved_selection(&state).unwrap().is_none());assert!(graph.saved_selection(&state).unwrap().is_none());
 }
 #[test]fn native_graph_file_is_inert_closed_and_expired_preflight_cannot_replace_it(){
  let root=std::env::temp_dir().join(format!("wls-graph-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  let (view,_,_,_,_,source)=graph_fixture();perform(&path,Request::Save(view.clone())).unwrap();
  let original=fs::read(&path).unwrap();let wire=String::from_utf8(original.clone()).unwrap();
  assert!(!wire.contains(source["content"]["value"].as_str().unwrap()));assert!(!wire.contains("validUntil"));
  assert_eq!(perform(&path,Request::Load{generation:1}).unwrap().unwrap().graph,view.graph);
  let expired=std::time::Instant::now()-std::time::Duration::from_secs(1);
  assert!(perform_guarded(&path,Request::Save(view.clone()),Some(expired)).is_err());
  assert_eq!(fs::read(&path).unwrap(),original);assert_eq!(fs::read_dir(&root).unwrap().count(),1);
  for schema in ["wls.view.v1","wls.view.v2","wls.view.v3"]{
   let mut legacy=view.clone();legacy.schema=schema.into();assert!(perform(&path,Request::Save(legacy.clone())).is_err());
   legacy.graph=None;if schema!="wls.view.v3"{legacy.scientific=None;}
   let mut value=serde_json::to_value(legacy).unwrap();value["graph"]=serde_json::Value::Null;
   fs::write(&path,serde_json::to_vec(&value).unwrap()).unwrap();assert!(perform(&path,Request::Load{generation:1}).is_err());
  }
  let duplicate=wire.replacen("\"graphDigest\":","\"graphDigest\":\"duplicate\",\"graphDigest\":",1);
  fs::write(&path,duplicate).unwrap();assert!(perform(&path,Request::Load{generation:1}).is_err());
  fs::remove_dir_all(root).unwrap();
 }
 #[test]fn review_time_profile_is_closed_and_both_panes_restore_atomically(){
  let (mut next,p,h,d,g,source)=graph_fixture();let original=next.clone();
  let mut state=crate::view::Investigation{projection:Some(p.clone()),generation:12,..Default::default()};
  state.restore(original.clone()).unwrap();
  let mut science=crate::retained_science::RetainedScience::default();let mut graph=crate::retained_graph::RetainedGraph::default();
  science.install_saved(&state,original.scientific.as_ref().unwrap(),h.clone(),d.clone()).unwrap();
  graph.install_saved(&state,original.graph.as_ref().unwrap(),g.clone(),source.clone()).unwrap();
  let scope=crate::retained_science::Scope::from_projection(&p).unwrap();
  next.schema="wls.view.v5".into();next.graph=Some(crate::saved_graph::SavedGraph::pin_with_review(&scope,&g,&source,
   Some(crate::saved_graph::GraphReviewSelection{schema:"wls.original-review-time.v1".into(),effective_at:"2026-10-19T08:00:00.125-04:00".into()})).unwrap());
  assert!(validate(&next).is_ok());
  let mut bad=next.clone();bad.schema="wls.view.v4".into();assert!(validate(&bad).is_err());
  bad=original.clone();bad.schema="wls.view.v5".into();assert!(validate(&bad).is_err());
  bad=next.clone();bad.graph=None;assert!(validate(&bad).is_err());
  let prepare=|detail:serde_json::Value|PreparedView{view:next.clone(),projection:p.clone(),scientific:Some((h.clone(),d.clone())),
   graph:Some((g.clone(),detail)),ready:std::time::Instant::now()};
  let mut wrong=source.clone();wrong["content"]["value"]="Substituted original".into();
  assert!(prepare(wrong).commit(&mut state,&mut science,&mut graph,12).is_err());
  assert_eq!(graph.saved_selection(&state).unwrap(),original.graph);assert_eq!(science.saved_selection(&state).unwrap(),original.scientific);
  prepare(source).commit(&mut state,&mut science,&mut graph,12).unwrap();
  assert_eq!(graph.review_time(),Some("2026-10-19T08:00:00.125-04:00"));
  assert_eq!(graph.saved_selection(&state).unwrap(),next.graph);assert_eq!(science.saved_selection(&state).unwrap(),next.scientific);
  let root=std::env::temp_dir().join(format!("wls-review-view-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));let path=root.join("view.json");
  perform(&path,Request::Save(next.clone())).unwrap();assert_eq!(perform(&path,Request::Load{generation:12}).unwrap().unwrap().graph,next.graph);
  let bytes=fs::read(&path).unwrap();
  assert!(perform_guarded(&path,Request::Save(original),Some(std::time::Instant::now()-std::time::Duration::from_secs(1))).is_err());
  assert_eq!(fs::read(&path).unwrap(),bytes);fs::remove_dir_all(root).unwrap();
 }

}
