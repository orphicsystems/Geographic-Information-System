//! Bounded read worker and production graph widget. Original records only.
use bevy::prelude::Resource;
use bevy_egui::egui;
use serde_json::Value;
use std::{sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{Duration,Instant}};
use crate::{view::{Investigation,text},retained_science::Scope,domain_graph,codec};
#[derive(Clone,Debug,PartialEq,Eq)]
struct Work{scope:Scope,view_generation:u64,generation:u64,reference:Option<String>,expected:Option<String>}
type Read=Result<(Value,Option<Value>),String>;
type Response=(Work,Read);
#[derive(Default)]
struct State{scope:Option<Scope>,view_generation:u64,generation:u64,reference:Option<String>,expected:Option<String>,
 graph:Option<Value>,detail:Option<Value>,error:Option<String>,wanted:bool,
 review:Option<crate::saved_graph::GraphReviewSelection>,review_input:String,review_dirty:bool,review_error:Option<String>}
impl State{
 fn clear_review(&mut self){self.review=None;self.review_input.clear();self.review_dirty=false;self.review_error=None;}
 fn set_review(&mut self,time:Option<&str>)->Result<(),String>{
  let review=if let Some(time)=time{
   let graph=self.graph.as_ref().ok_or("review_graph_unavailable")?;
   let scope=self.scope.as_ref().ok_or("review_graph_unavailable")?;
   crate::review_time::at(graph,scope,time)?;
   Some(crate::saved_graph::GraphReviewSelection{schema:"wls.original-review-time.v1".into(),effective_at:time.into()})
  }else{None};
  self.review=review;self.review_input=time.unwrap_or("").into();self.review_dirty=false;self.review_error=None;Ok(())
 }
 fn request(&mut self){self.generation=self.generation.wrapping_add(1);self.graph=None;self.detail=None;self.error=None;self.wanted=self.scope.is_some();}
 fn sync(&mut self,view:&Investigation){
  let scope=if view.loading{None}else{view.projection.as_ref().and_then(Scope::from_projection)};
  if self.scope!=scope||self.view_generation!=view.generation{
   self.scope=scope;self.view_generation=view.generation;self.reference=None;self.expected=None;self.clear_review();self.request();
  }
 }
 fn work(&self)->Option<Work>{Some(Work{scope:self.scope.clone()?,view_generation:self.view_generation,generation:self.generation,reference:self.reference.clone(),expected:self.expected.clone()})}
 fn accept(&mut self,work:&Work,result:Read)->bool{
  if self.work().as_ref()!=Some(work){return false;}
  match result{Ok((g,d))=>{self.graph=Some(g);self.detail=d;self.error=None;},Err(e)=>{self.graph=None;self.detail=None;self.error=Some(e);}}true
 }
 fn select(&mut self,id:&str)->Result<(),String>{
  let g=self.graph.as_ref().ok_or("graph_selection_unavailable")?;
  if !g["records"].as_array().is_some_and(|rows|rows.iter().any(|r|r["id"]==id)){return Err("graph_selection_unavailable".into());}
  self.expected=Some(codec::digest(g)?);self.reference=Some(id.into());self.request();Ok(())
 }
}
fn read(work:&Work)->Read{
 let deadline=Instant::now()+Duration::from_secs(10);
 read_before(work,deadline)
}
fn read_before(work:&Work,deadline:Instant)->Read{
 let graph=domain_graph::validate(crate::view::fetch_graph(&work.scope,None,deadline)?,&work.scope)?;
 let fingerprint=codec::digest(&graph)?;
 if work.expected.as_ref().is_some_and(|e|*e!=fingerprint){return Err("original_graph_changed".into());}
 let detail=if let Some(reference)=&work.reference{
  let detail=domain_graph::record(crate::view::fetch_graph(&work.scope,Some(reference),deadline)?,&work.scope,&graph,reference)?;
  // Recheck the full original graph after the narrow detail, under one ten-second client deadline.
  let current=domain_graph::validate(crate::view::fetch_graph(&work.scope,None,deadline)?,&work.scope)?;
  if codec::digest(&current)?!=fingerprint{return Err("original_graph_changed".into());}Some(detail)
 }else{None};
 if Instant::now()>=deadline{return Err("graph_request_timeout".into());}Ok((graph,detail))
}
pub(crate) fn reopen_saved(saved:&crate::saved_graph::SavedGraph,deadline:Instant)->Result<(Value,Value),String>{
 saved.validate(&saved.scope.product,&saved.scope.cutoff)?;
 let work=Work{scope:saved.scope.clone(),view_generation:0,generation:0,reference:Some(saved.record_ref.clone()),expected:Some(saved.graph_digest.clone())};
 let (graph,detail)=read_before(&work,deadline)?;let detail=detail.ok_or("saved_graph_unavailable")?;
 saved.verify(&saved.scope,&graph,&detail)?;Ok((graph,detail))
}
#[derive(Resource)]
pub struct RetainedGraph{state:State,tx:SyncSender<Work>,response:Arc<Mutex<Option<Response>>>,active:Option<Work>,last_checked:Option<Instant>}
impl Default for RetainedGraph{
 fn default()->Self{
  let(tx,rx)=sync_channel::<Work>(1);let response=Arc::new(Mutex::new(None));let output=response.clone();
  std::thread::spawn(move||while let Ok(work)=rx.recv(){let value=read(&work);if let Ok(mut slot)=output.lock(){*slot=Some((work,value));}});
  Self{state:State::default(),tx,response,active:None,last_checked:None}
 }
}
impl RetainedGraph{
 pub fn saved_selection(&mut self,view:&Investigation)->Result<Option<crate::saved_graph::SavedGraph>,String>{
  self.state.sync(view);
  if self.state.review_dirty{return Err("saved_graph_review_pending".into());}
  if self.state.reference.is_none(){
   return if self.state.review.is_some(){Err("saved_graph_review_selection_required".into())}else{Ok(None)};
  }
  let scope=self.state.scope.as_ref().ok_or("saved_graph_unavailable")?;
  let graph=self.state.graph.as_ref().ok_or("saved_graph_pending_or_unavailable")?;
  let detail=self.state.detail.as_ref().ok_or("saved_graph_pending_or_unavailable")?;
  Ok(Some(crate::saved_graph::SavedGraph::pin_with_review(scope,graph,detail,self.state.review.clone())?))
 }
 pub fn install_saved(&mut self,view:&Investigation,saved:&crate::saved_graph::SavedGraph,graph:Value,detail:Value)->Result<(),String>{
  let scope=view.projection.as_ref().and_then(Scope::from_projection).filter(|_|!view.loading).ok_or("saved_graph_unavailable")?;
  saved.verify(&scope,&graph,&detail)?;
  self.state.sync(view);self.state.reference=Some(saved.record_ref.clone());self.state.expected=Some(saved.graph_digest.clone());self.state.request();
  self.state.review=saved.review.clone();self.state.review_input=saved.review.as_ref().map(|r|r.effective_at.clone()).unwrap_or_default();
  self.state.review_dirty=false;self.state.review_error=None;
  self.state.graph=Some(graph);self.state.detail=Some(detail);self.state.wanted=false;self.last_checked=Some(Instant::now());Ok(())
 }
 pub fn clear_saved(&mut self,view:&Investigation){self.state.sync(view);self.reload();self.last_checked=None;}
 pub fn value(&self)->Option<&Value>{self.state.graph.as_ref()}
 pub fn detail(&self)->Option<&Value>{self.state.detail.as_ref()}
 pub fn error(&self)->Option<&str>{self.state.error.as_deref()}
 pub fn selected(&self)->Option<&str>{self.state.reference.as_deref()}
 pub fn review_time(&self)->Option<&str>{self.state.review.as_ref().map(|r|r.effective_at.as_str())}
 pub fn set_review_time(&mut self,view:&Investigation,time:Option<&str>)->Result<(),String>{self.state.sync(view);self.state.set_review(time)}
 pub fn select(&mut self,id:&str)->Result<(),String>{self.state.select(id)}
 pub fn reload(&mut self){self.state.reference=None;self.state.expected=None;self.state.clear_review();self.state.request();}
 pub fn poll(&mut self,view:&Investigation){
  self.state.sync(view);let response=self.response.lock().ok().and_then(|mut slot|slot.take());
  if let Some((work,value))=response{
   if self.active.as_ref()==Some(&work){self.active=None;}
   if self.state.accept(&work,value){self.last_checked=Some(Instant::now());}
  }
  if self.active.is_none()&&self.state.graph.is_some()&&self.last_checked.is_some_and(|t|t.elapsed()>=Duration::from_secs(5)){self.state.request();}
  if self.active.is_none()&&self.state.wanted{
   if let Some(work)=self.state.work(){match self.tx.try_send(work.clone()){
    Ok(())=>{self.active=Some(work);self.state.wanted=false;},
    Err(_)=>{self.state.error=Some("graph_worker_unavailable".into());self.state.wanted=false;},
   }}
  }
 }
 pub fn draw(&mut self,ui:&mut egui::Ui,view:&Investigation){
  self.state.sync(view);
  ui.small("Original graph documents and review testimony. Availability cutoff is not world-effective time.");
  ui.small("Access is checked on reads and every five seconds. Graph and source content clear while checking.");
  if ui.add_enabled(self.state.scope.is_some(),egui::Button::new("Reload domain graph")).clicked(){self.reload();}
  if self.state.scope.is_none(){ui.label("No admitted graph scope is available.");}
  if self.state.wanted||self.active.as_ref().is_some_and(|w|self.state.work().as_ref()==Some(w)){ui.label("Checking original graph records and current permission…");}
  if let Some(e)=&self.state.error{ui.label(format!("Graph unavailable: {e}"));}
  ui.label("Review testimony effective at");
  if ui.add_enabled(self.state.graph.is_some(),egui::TextEdit::singleline(&mut self.state.review_input)
   .char_limit(64).hint_text("YYYY-MM-DDTHH:mm:ss.sssZ")).changed(){self.state.review_dirty=true;self.state.review_error=None;}
  if ui.add_enabled(self.state.graph.is_some(),egui::Button::new("Apply review time")).clicked(){
   let input=self.state.review_input.clone();
   if let Err(e)=self.state.set_review(if input.is_empty(){None}else{Some(&input)}){self.state.review_dirty=true;self.state.review_error=Some(e);}
  }
  if ui.add_enabled(self.state.graph.is_some(),egui::Button::new("Clear review time")).clicked(){self.state.clear_review();}
  if self.state.review_dirty{ui.label("Review time has unapplied changes. Apply or clear it before saving.");}
  if let Some(e)=&self.state.review_error{ui.label(format!("Review time unavailable: {e}"));}
  let mut selected=None;
  if let Some(g)=&self.state.graph{
   egui::ScrollArea::vertical().id_salt("retained-domain-graph").max_height(500.0).show(ui,|ui|{
    selected=draw_value_with_review(ui,g,self.state.detail.as_ref(),self.selected(),self.state.review.as_ref().filter(|_|!self.state.review_dirty));
   });
  }
  if let Some(id)=selected{if let Err(e)=self.select(&id){self.state.error=Some(e);}}
 }
}
pub fn draw_value(ui:&mut egui::Ui,g:&Value,detail:Option<&Value>,selected:Option<&str>)->Option<String>{
 draw_value_with_review(ui,g,detail,selected,None)
}
pub fn draw_value_with_review(ui:&mut egui::Ui,g:&Value,detail:Option<&Value>,selected:Option<&str>,review:Option<&crate::saved_graph::GraphReviewSelection>)->Option<String>{
 let mut selection=None;for k in ["product","projectionRef","inputCutoff","cutoff"]{ui.small(format!("{k}: {}",text(g,k)));}
 ui.label("Original graph: active adjudication is not evaluated. Inference basis: not recorded.");
 if let Ok(recorded)=crate::recorded_effective_time::inspect(g,&crate::retained_science::Scope{product:text(g,"product").into(),projection_ref:text(g,"projectionRef").into(),cutoff:text(g,"cutoff").into(),input_cutoff:text(g,"inputCutoff").into()},None){
  let relations=recorded["relations"].as_array().unwrap();
  let missing=relations.iter().filter(|row|row["status"]=="effective-interval-not-recorded").count();
  ui.label(format!("Recorded effective intervals are not a physical effective time. {missing} of {} relationships have no recorded interval. Availability cutoff {} is not used as effective time.",relations.len(),recorded["availabilityCutoff"].as_str().unwrap_or("")));
 }
 if let Some(review)=review{selection=crate::review_time::draw(ui,g,review,selected);}
 else{ui.label("No review time is selected. The availability cutoff stays separate.");}
 let nodes=g["nodes"].as_array().unwrap();
 let(width,height)=(ui.available_width().min(720.0).max(160.0),280.0);
 let(rect,_)=ui.allocate_exact_size(egui::vec2(width,height),egui::Sense::hover());let center=rect.center();
 let positions:std::collections::BTreeMap<&str,egui::Pos2>=nodes.iter().enumerate().map(|(i,n)|{
  let angle=std::f32::consts::TAU*i as f32/nodes.len().max(1) as f32;
  (text(n,"id"),center+egui::vec2(angle.cos()*(width/2.0-42.0),angle.sin()*95.0))
 }).collect();
 for e in g["relations"].as_array().unwrap(){
  let a=positions[text(e,"sourceRef")];let b=positions[text(e,"targetRef")];
  for i in (0..20).step_by(2){ui.painter().line_segment([a.lerp(b,i as f32/20.0),a.lerp(b,(i+1)as f32/20.0)],egui::Stroke::new(1.5,egui::Color32::GRAY));}
 }
 for(i,n)in nodes.iter().enumerate(){
  let p=positions[text(n,"id")];ui.painter().circle_filled(p,12.0,egui::Color32::from_rgb(23,107,116));
  ui.painter().text(p+egui::vec2(0.0,23.0),egui::Align2::CENTER_TOP,format!("{}. {}",i+1,text(n,"nodeType")),egui::FontId::proportional(13.0),ui.visuals().text_color());
 }
 ui.small("Layout is navigation only. Dashed lines have no recorded inference basis.");
 let mut link=|ui:&mut egui::Ui,id:&str,label:String|{
  if ui.push_id((id,&label),|ui|ui.selectable_label(selected==Some(id),&label)).inner.clicked(){selection=Some(id.to_owned());}
 };
 for n in nodes{link(ui,text(n,"id"),format!("{}: {}",text(n,"nodeType"),text(n,"text")));}
 for e in g["relations"].as_array().unwrap(){
  ui.separator();link(ui,text(e,"id"),format!("{} --[{}]--> {}",text(e,"sourceRef"),text(e,"relationType"),text(e,"targetRef")));
  ui.small("Inference basis: not recorded · Active adjudication: not evaluated");
  for id in e["reviewRefs"].as_array().unwrap(){
   let r=g["reviewHistory"].as_array().unwrap().iter().find(|r|r["id"]==*id).unwrap();
   link(ui,text(r,"id"),format!("Original {} review by {}",text(r,"status"),text(r,"authority")));
   ui.label(format!("Effective {} to {} · Authored {} · {}",text(r,"effectiveFrom"),r["effectiveTo"].as_str().unwrap_or("open end"),text(r,"authoredAt"),text(r,"reason")));
  }
 }
 ui.collapsing("Original evidence and document dependencies",|ui|{
  for r in g["records"].as_array().unwrap(){link(ui,text(r,"id"),format!("{} · {}",text(r,"kind"),text(r,"id")));}
 });
 if let Some(d)=detail{
  ui.separator();ui.strong(format!("Original record: {}",text(&d["record"],"id")));
  ui.small(format!("{} · {}",text(&d["record"],"kind"),text(&d["record"],"digest")));
  ui.label(format!("Available {} · Admitted {} · Source {}",text(&d["record"],"availableAt"),text(&d["record"],"admittedAt"),d["record"]["sourceId"].as_str().unwrap_or("Not recorded")));
  ui.label(format!("Original content: {} bytes · {}",d["content"]["byteLength"],d["content"]["encoding"].as_str().unwrap_or("Unavailable")));
  if d["content"]["complete"]==true{ui.monospace(text(&d["content"],"value"));}
  else{ui.label(text(&d["content"],"reason"));}
  for e in g["dependencies"].as_array().unwrap().iter().filter(|e|e["from"]==d["record"]["id"]){link(ui,text(e,"to"),format!("Inspect original input {}",text(e,"to")));}
 }
 for l in g["limitations"].as_array().unwrap(){ui.small(l.as_str().unwrap());}selection
}
#[cfg(test)]
mod tests{
 use super::*;
 fn fixture()->(State,Value,Value){
  let c:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let s=&c["scope"];let scope=Scope{product:text(s,"product").into(),projection_ref:text(s,"projectionRef").into(),cutoff:text(s,"cutoff").into(),input_cutoff:text(s,"inputCutoff").into()};
  (State{scope:Some(scope),..Default::default()},c["graph"].clone(),c["detail"].clone())
 }
 fn review_fixture()->(RetainedGraph,Investigation,Value,Value){
  let(s,g,d)=fixture();let scope=s.scope.unwrap();
  let view=Investigation{projection:Some(serde_json::json!({"dataMode":"recorded","parameters":[{"value":scope.product}],
   "admissionRef":scope.projection_ref,"cutoff":scope.cutoff,"inputCutoff":scope.input_cutoff})),..Default::default()};
  let mut graph=RetainedGraph::default();graph.state.sync(&view);graph.state.graph=Some(g.clone());graph.state.detail=Some(d.clone());
  graph.state.reference=Some(text(&d["record"],"id").into());graph.state.expected=Some(codec::digest(&g).unwrap());graph.state.wanted=false;
  (graph,view,g,d)
 }
 #[test]fn review_intent_survives_reads_but_not_new_views_and_cannot_save_without_original_selection(){
  let(mut graph,mut view,g,d)=review_fixture();let original=graph.saved_selection(&view).unwrap().unwrap();
  graph.set_review_time(&view,Some("2026-10-19T11:59:59.999Z")).unwrap();
  let saved=graph.saved_selection(&view).unwrap().unwrap();assert_eq!(saved.graph_digest,original.graph_digest);
  assert_eq!(saved.scope,original.scope);assert_eq!(saved.record_ref,original.record_ref);
  graph.state.request();let pending=graph.state.work().unwrap();assert!(graph.saved_selection(&view).is_err());
  graph.state.review_input="2026-10-19T08:00:00-04:00".into();graph.state.review_dirty=true;
  assert!(graph.state.accept(&pending,Ok((g.clone(),Some(d.clone())))));
  assert_eq!(graph.state.review_input,"2026-10-19T08:00:00-04:00");assert!(graph.saved_selection(&view).is_err());
  graph.set_review_time(&view,Some("2026-10-19T08:00:00-04:00")).unwrap();
  assert_eq!(graph.saved_selection(&view).unwrap().unwrap().review.unwrap().effective_at,"2026-10-19T08:00:00-04:00");
  graph.state.request();let denied=graph.state.work().unwrap();graph.state.accept(&denied,Err("rights_blocked".into()));
  assert!(graph.saved_selection(&view).is_err());assert_eq!(graph.review_time(),Some("2026-10-19T08:00:00-04:00"));
  graph.state.graph=Some(g);graph.state.detail=Some(d);graph.state.reference=None;
  assert_eq!(graph.saved_selection(&view).unwrap_err(),"saved_graph_review_selection_required");
  graph.reload();assert!(graph.review_time().is_none()&&graph.state.review_input.is_empty());
  view.generation+=1;graph.state.sync(&view);assert!(graph.saved_selection(&view).unwrap().is_none());
 }
 #[test]fn actual_review_input_apply_clear_and_pending_save_controls(){
  fn frame(ctx:&egui::Context,graph:&mut RetainedGraph,view:&Investigation,events:Vec<egui::Event>)->egui::FullOutput{
   ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1440.0,1100.0))),events,..Default::default()},
    |ctx|{egui::CentralPanel::default().show(ctx,|ui|graph.draw(ui,view));})
  }
  fn pos(out:&egui::FullOutput,label:&str)->egui::Pos2{
   let t=out.shapes.iter().find_map(|s|match &s.shape{egui::epaint::Shape::Text(t)if t.galley.job.text==label=>Some(t),_=>None}).expect(label);
   t.pos+egui::vec2(12.0,6.0)
  }
  fn click(ctx:&egui::Context,graph:&mut RetainedGraph,view:&Investigation,pos:egui::Pos2){
   frame(ctx,graph,view,vec![egui::Event::PointerMoved(pos),egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:true,modifiers:egui::Modifiers::NONE}]);
   frame(ctx,graph,view,vec![egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:false,modifiers:egui::Modifiers::NONE}]);
  }
  let(mut graph,view,_,_)=review_fixture();let ctx=egui::Context::default();
  frame(&ctx,&mut graph,&view,vec![]);let output=frame(&ctx,&mut graph,&view,vec![]);
  click(&ctx,&mut graph,&view,pos(&output,"YYYY-MM-DDTHH:mm:ss.sssZ"));
  let output=frame(&ctx,&mut graph,&view,vec![egui::Event::Text("2026-10-19T11:59:59.999Z".into())]);
  assert!(graph.state.review_dirty);assert!(graph.saved_selection(&view).is_err());
  click(&ctx,&mut graph,&view,pos(&output,"Apply review time"));
  assert_eq!(graph.review_time(),Some("2026-10-19T11:59:59.999Z"));
  assert!(graph.saved_selection(&view).unwrap().unwrap().review.is_some());
  let output=frame(&ctx,&mut graph,&view,vec![]);click(&ctx,&mut graph,&view,pos(&output,"Clear review time"));
  assert!(graph.review_time().is_none());assert_eq!(graph.saved_selection(&view).unwrap().unwrap().schema,"wls.saved-graph-selection.v1");
  let output=frame(&ctx,&mut graph,&view,vec![]);click(&ctx,&mut graph,&view,pos(&output,"YYYY-MM-DDTHH:mm:ss.sssZ"));
  let output=frame(&ctx,&mut graph,&view,vec![egui::Event::Text("2026-10-19T12:00:00.1234Z".into())]);
  click(&ctx,&mut graph,&view,pos(&output,"Apply review time"));
  assert!(graph.state.review_dirty&&graph.state.review_error.is_some());assert!(graph.saved_selection(&view).is_err());
  let output=frame(&ctx,&mut graph,&view,vec![]);click(&ctx,&mut graph,&view,pos(&output,"Clear review time"));
  assert!(graph.saved_selection(&view).is_ok());
 }
 #[test]fn original_selection_late_reply_scope_and_access_are_fenced(){
  let(mut s,g,d)=fixture();s.request();let first=s.work().unwrap();s.request();
  assert!(!s.accept(&first,Ok((g.clone(),None))));let current=s.work().unwrap();
  assert!(s.accept(&current,Ok((g.clone(),None))));assert!(s.select("fixture:outside").is_err());
  s.select(text(&d["record"],"id")).unwrap();assert!(s.graph.is_none()&&s.detail.is_none());let selection=s.work().unwrap();
  assert_eq!(selection.expected,Some(codec::digest(&g).unwrap()));
  assert!(!s.accept(&current,Ok((g.clone(),None))));assert!(s.accept(&selection,Ok((g.clone(),Some(d)))));
  s.request();assert!(s.detail.is_none());let refresh=s.work().unwrap();assert!(s.accept(&refresh,Err("rights_blocked".into())));
  assert!(s.graph.is_none()&&s.detail.is_none());assert!(!s.accept(&selection,Ok((g.clone(),None))));
  s.view_generation+=1;assert!(!s.accept(&refresh,Ok((g,None))));s.scope=None;s.request();assert!(!s.wanted);
 }
}
