//! Bounded background reads of an original product result with view-generation fences.
use bevy::prelude::Resource;
use bevy_egui::egui;
use serde_json::Value;
use std::{sync::{Arc,Mutex,mpsc::{SyncSender,sync_channel}},time::{Duration,Instant}};
use crate::{view::{Investigation,text},retained_science::Scope,product_analysis};

#[derive(Clone,Debug,PartialEq,Eq)]
struct Work{scope:Scope,view_generation:u64,generation:u64}
type Response=(Work,Result<Value,String>);
#[derive(Default)]
struct State{scope:Option<Scope>,view_generation:u64,generation:u64,value:Option<Value>,error:Option<String>,wanted:bool}
impl State{
 fn request(&mut self){self.generation=self.generation.wrapping_add(1);self.value=None;self.error=None;self.wanted=self.scope.is_some();}
 fn sync(&mut self,view:&Investigation){
  let scope=if view.loading{None}else{view.projection.as_ref().and_then(Scope::from_projection)};
  if self.scope!=scope||self.view_generation!=view.generation{
   self.scope=scope;self.view_generation=view.generation;self.request();
  }
 }
 fn work(&self)->Option<Work>{Some(Work{scope:self.scope.clone()?,view_generation:self.view_generation,generation:self.generation})}
 fn accept(&mut self,work:&Work,value:Result<Value,String>)->bool{
  if self.work().as_ref()!=Some(work){return false;}
  match value{Ok(v)=>{self.value=Some(v);self.error=None;},Err(e)=>{self.value=None;self.error=Some(e);}}true
 }
}
#[derive(Resource)]
pub struct RetainedAnalysis{
 state:State,tx:SyncSender<Work>,response:Arc<Mutex<Option<Response>>>,active:Option<Work>,last_checked:Option<Instant>,
}
impl Default for RetainedAnalysis{
 fn default()->Self{
  let(tx,rx)=sync_channel::<Work>(1);let response=Arc::new(Mutex::new(None));let output=response.clone();
  std::thread::spawn(move||while let Ok(work)=rx.recv(){
   let value=crate::view::fetch_analysis(&work.scope).and_then(|v|product_analysis::validate(v,&work.scope));
   if let Ok(mut slot)=output.lock(){*slot=Some((work,value));}
  });
  Self{state:State::default(),tx,response,active:None,last_checked:None}
 }
}
impl RetainedAnalysis{
 pub fn value(&self)->Option<&Value>{self.state.value.as_ref()}
 pub fn error(&self)->Option<&str>{self.state.error.as_deref()}
 pub fn reload(&mut self){self.state.request();}
 pub fn poll(&mut self,view:&Investigation){
  self.state.sync(view);let response=self.response.lock().ok().and_then(|mut s|s.take());
  if let Some((work,value))=response{
   if self.active.as_ref()==Some(&work){self.active=None;}
   if self.state.accept(&work,value){self.last_checked=Some(Instant::now());}
  }
  if self.active.is_none()&&self.state.value.is_some()&&self.last_checked.is_some_and(|t|t.elapsed()>=Duration::from_secs(5)){
   self.state.request();
  }
  if self.active.is_none()&&self.state.wanted{
   if let Some(work)=self.state.work(){match self.tx.try_send(work.clone()){
    Ok(())=>{self.active=Some(work);self.state.wanted=false;},
    Err(_)=>{self.state.error=Some("analysis_worker_unavailable".into());self.state.wanted=false;},
   }}
  }
 }
 pub fn draw(&mut self,ui:&mut egui::Ui,view:&Investigation)->Option<String>{
  self.state.sync(view);
  ui.small("Original retained product analysis. Physical acceptance is not established.");
  ui.small("Access is rechecked on reads and every five seconds; results clear during refresh.");
  if ui.add_enabled(self.state.scope.is_some(),egui::Button::new("Reload retained analysis")).clicked(){self.reload();}
  if self.state.scope.is_none(){ui.label("No admitted analysis scope is available in this view.");}
  if self.state.wanted||self.active.as_ref().is_some_and(|w|self.state.work().as_ref()==Some(w)){
   ui.label("Reading the original retained result and current source permission…");
  }
  if let Some(e)=&self.state.error{ui.label(format!("Analysis unavailable: {e}"));}
  let mut selection=None;
  if let(Some(v),Some(projection))=(&self.state.value,&view.projection){
   egui::ScrollArea::vertical().id_salt("retained-product-analysis").max_height(360.0).show(ui,|ui|{
    selection=draw_value(ui,v,projection,view.selected_id.as_deref());
   });
  }selection
 }
}
pub fn draw_value(ui:&mut egui::Ui,v:&Value,projection:&Value,selected:Option<&str>)->Option<String>{
 let mut selection=None;
 for k in ["product","projectionRef","inputCutoff","cutoff","resultRef"]{ui.small(format!("{k}: {}",text(v,k)));}
 ui.label(format!("Coverage: {} · {}",text(&v["coverage"],"state"),text(&v["coverage"],"reason")));
 ui.small("Evidence links select exact input rows in this displayed page. Local table filtering does not change the retained analysis denominator.");
 let p=&v["payload"];let rows=projection["rows"].as_array().map(Vec::as_slice).unwrap_or(&[]);
 let mut link=|ui:&mut egui::Ui,reference:&str|{
  if ui.push_id(reference,|ui|ui.selectable_label(selected==Some(reference),format!("Inspect evidence {reference}"))).inner.clicked(){
   selection=Some(reference.to_owned());
  }
 };
 if v["product"]=="materials"{
  ui.label(["material","classification","period","unit"].map(|k|text(p,k)).join(" · "));
  ui.strong(format!("Observed total: {} {} · HHI: {} · Analysis coverage: {}",
   p["observedTotal"].as_str().unwrap_or("Unavailable"),text(p,"unit"),p["hhi"].as_str().unwrap_or("Unavailable"),text(p,"coverage")));
  ui.small(format!("Denominator: {}. Bars are approximate; fraction labels are exact retained values.",text(p,"denominator")));
  for r in p["regions"].as_array().unwrap(){
   ui.separator();ui.label(format!("{} · {} {} · Exact share: {}",text(r,"region"),text(r,"value"),
    text(p,"unit"),r["share"].as_str().unwrap_or("Unavailable")));
   match product_analysis::share_bar(&r["share"]).unwrap_or(None){
    Some(f)=>{ui.add(egui::ProgressBar::new(f).text("Approximate share"));},
    None=>{ui.label("Bar unavailable");},
   }
   let refs=product_analysis::material_selection(p,text(r,"region"),rows);
   if refs.is_empty(){ui.small("No exact input row is present in this displayed page.");}
   for id in refs{link(ui,&id);}
  }
  ui.label(format!("Unresolved input rows: {}",p["unresolved"]));
  for s in p["limitations"].as_array().unwrap(){ui.small(s.as_str().unwrap());}
 }else if v["product"]=="procurement"{
  let opportunities=p["opportunities"].as_array().unwrap();
  if opportunities.is_empty(){ui.label("No opportunities occur in this retained analysis.");}
  for o in opportunities{
   ui.separator();ui.strong(o["identity"].to_string());
   ui.label(format!("Recorded status: {} · Recorded actionable: {} · Matched capabilities: {}",
    text(o,"status"),o["actionable"],o.get("matchedCapabilities").unwrap_or(&Value::Null)));
   for row in o["versions"].as_array().unwrap(){
    ui.label(format!("{} · Status: {} · Available at: {} · Deadline: {} · Explicit predecessor: {}",
     text(row,"id"),text(row,"status"),text(row,"availableAt"),row["deadline"].as_str().unwrap_or("Unknown"),
     row["supersedes"].as_str().unwrap_or("None recorded")));
    ui.label(format!("Original specification: {}",row["specification"].as_str().unwrap_or("Unknown")));
    if rows.iter().any(|r|r["id"]==row["id"]){link(ui,text(row,"id"));}
    else{ui.small("This exact revision is absent from the displayed page.");}
   }
   for d in o["diff"].as_array().unwrap(){
    ui.push_id((o["identity"].to_string(),text(d,"field")),|ui|{
     ui.collapsing(format!("Recorded {} change and exact support",text(d,"field")),|ui|{ui.monospace(d.to_string());});
    });
   }
   if let Some(l)=o["limitations"].as_array(){for s in l{ui.small(s.as_str().unwrap());}}
   else{ui.small("Revision identity is unresolved; no actionable opportunity is established.");}
  }
 }else{ui.label("The retained corridor result is available in the original analysis disclosure.");}
 ui.collapsing("Original retained analysis",|ui|{ui.monospace(v.to_string());});
 selection
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn late_scope_reload_and_access_failure_cannot_restore_analysis(){
  let scope=Scope{product:"materials".into(),projection_ref:"fixture:p".into(),cutoff:"2026-10-19T00:00:00Z".into(),input_cutoff:"2026-10-19T00:00:00Z".into()};
  let mut s=State{scope:Some(scope),..Default::default()};s.request();let first=s.work().unwrap();
  s.request();let next=s.work().unwrap();assert!(!s.accept(&first,Ok(Value::Bool(true))));assert!(s.value.is_none());
  assert!(s.accept(&next,Ok(Value::Bool(true))));s.request();assert!(s.value.is_none());
  let checked=s.work().unwrap();assert!(s.accept(&checked,Err("rights_blocked".into())));assert!(s.value.is_none());
  assert!(!s.accept(&next,Ok(Value::Bool(true))));s.view_generation+=1;
  assert!(!s.accept(&checked,Ok(Value::Bool(true))));
  s.scope=None;s.request();assert!(s.value.is_none()&&!s.wanted);
 }
}
