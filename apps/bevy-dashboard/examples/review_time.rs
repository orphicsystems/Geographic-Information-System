//! CPU qualification of production graph persistence across process restarts.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{retained_graph::RetainedGraph,retained_science::RetainedScience,saved_views::{SavedViews,Request},view::{Bridge,Investigation}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walk{started:Instant,mode:String,phase:u8,reference:String,frames:u32}
impl Default for Walk{fn default()->Self{Self{started:Instant::now(),mode:std::env::var("WLS_REVIEW_TIME_MODE").unwrap_or("save".into()),phase:0,reference:"fixture:graph:source".into(),frames:0}}}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{primary_window:Some(Window{title:"WLS saved review-time investigation · CPU authored fixture".into(),resolution:(1440,1000).into(),..default()}),..default()}))
 .add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>().init_resource::<RetainedScience>()
 .init_resource::<RetainedGraph>().init_resource::<SavedViews>().init_resource::<Walk>().add_systems(Startup,setup).add_systems(Update,walkthrough)
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,store:Res<SavedViews>,mut view:ResMut<Investigation>,mut w:ResMut<Walk>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("REVIEW_TIME_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);commands.spawn(Camera2d);
 if w.mode=="save"{bridge.request(&mut view,"materials",&std::env::var("WLS_VIEW_CUTOFF").expect("fixture cutoff"));}
 else{view.generation=1;view.loading=true;store.request(Request::Load{generation:1}).unwrap();w.phase=3;}
}
fn ui(mut contexts:EguiContexts,mut graph:ResMut<RetainedGraph>,view:Res<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Saved review-time investigation");ui.label("Original retained documents / CPU authored fixture / current access checked");
  graph.draw(ui,&view);
  if let Some(at)=graph.review_time(){ui.strong(format!("Restored review time: {at}"));}
  // Repeat the production-selected detail below the bounded graph viewport so
  // the screenshot exposes the actual restored source bytes without scrolling.
  if let Some(d)=graph.detail(){ui.separator();ui.strong(format!("Restored source: {}",d["record"]["id"].as_str().unwrap()));ui.monospace(d["content"]["value"].as_str().unwrap());}
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walk>,bridge:Res<Bridge>,store:Res<SavedViews>,mut view:ResMut<Investigation>,mut science:ResMut<RetainedScience>,mut graph:ResMut<RetainedGraph>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(70){eprintln!("REVIEW_TIME_NATIVE_FAILED: timeout");exit.write(AppExit::error());return;}
 bridge.poll(&mut view);
 if let Some(response)=store.poll(){
  if let Some(generation)=response.generation{
   if generation!=view.generation{return;}
   match response.result.and_then(|p|p.ok_or("saved_view_unavailable".into())).and_then(|p|p.commit(&mut view,&mut science,&mut graph,generation)){
    Ok(saved)=>{
     if w.mode=="revoked"{eprintln!("REVIEW_TIME_NATIVE_FAILED: revoked graph restored");exit.write(AppExit::error());return;}
     let selected=saved.graph.unwrap();assert_eq!(graph.saved_selection(&view).unwrap(),Some(selected.clone()));
     assert_eq!(selected.record_ref,w.reference);assert_eq!(selected.review.as_ref().unwrap().effective_at,std::env::var("WLS_REVIEW_TIME_AT").unwrap());assert_eq!(graph.review_time(),Some(selected.review.as_ref().unwrap().effective_at.as_str()));w.phase=4;
     println!("REVIEW_TIME_NATIVE_RESTORED: {} · {}",selected.record_ref,selected.graph_digest);
    },Err(error)=>{
     view.accept(generation,Err(error.clone()));
     if w.mode=="revoked"&&error=="rights_blocked"&&graph.detail().is_none()&&graph.value().is_none(){println!("REVIEW_TIME_NATIVE_PASSED: independent graph permission refused reopen");exit.write(AppExit::Success);}
     else{eprintln!("REVIEW_TIME_NATIVE_FAILED: {error}");exit.write(AppExit::error());}return;
    }
   }
  }else{match response.result{
   Ok(None)=>{view.generation+=1;view.loading=true;store.request(Request::Load{generation:view.generation}).unwrap();w.phase=3;},
   Err(error)=>{eprintln!("REVIEW_TIME_NATIVE_FAILED: save · {error}");exit.write(AppExit::error());return;},
   Ok(Some(_))=>{eprintln!("REVIEW_TIME_NATIVE_FAILED: unexpected save result");exit.write(AppExit::error());return;}
  }}
 }
 graph.poll(&view);
 if view.error.is_some()||graph.error().is_some(){eprintln!("REVIEW_TIME_NATIVE_FAILED: {:?} {:?}",view.error,graph.error());exit.write(AppExit::error());return;}
 if view.loading||view.projection.is_none(){return;}
 match w.phase{
  0=>{if graph.value().is_some(){graph.select(&w.reference).unwrap();assert!(graph.saved_selection(&view).is_err());w.phase=2;}},
  2=>{if graph.detail().is_some(){
   let original=graph.saved_selection(&view).unwrap().unwrap();
   graph.set_review_time(&view,Some("2026-10-19T11:59:59.999Z")).unwrap();
   let scope=original.scope.clone();let value=graph.value().unwrap();
   let before=wls_dashboard::review_time::at(value,&scope,"2026-10-19T11:59:59.999Z").unwrap();assert_eq!(before["scopes"][0]["status"],"accepted-testimony");
   let at=std::env::var("WLS_REVIEW_TIME_AT").unwrap();let after=wls_dashboard::review_time::at(value,&scope,&at).unwrap();assert_eq!(after["scopes"][0]["status"],"rejected-testimony");
   graph.set_review_time(&view,Some(&at)).unwrap();assert_eq!(graph.saved_selection(&view).unwrap().unwrap().graph_digest,original.graph_digest);
   let mut saved=view.saved().unwrap();saved.graph=graph.saved_selection(&view).unwrap();saved.schema="wls.view.v5".into();store.request(Request::Save(saved)).unwrap();w.phase=3;}},
  4=>{
   let Some(d)=graph.detail()else{return;};assert_eq!(d["record"]["id"],w.reference);
   assert_eq!(d["content"]["value"].as_str().unwrap(),std::env::var("WLS_REVIEW_TIME_SOURCE").expect("original authored source"));
   w.frames+=1;if w.frames==4{commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window()).observe(bevy::render::view::screenshot::save_to_disk(std::env::var("WLS_REVIEW_TIME_SCREENSHOT").expect("screenshot path")));}
   if w.frames>=16{println!("REVIEW_TIME_NATIVE_PASSED: exact original graph source restored through production saved worker");exit.write(AppExit::Success);}
  },_=>{}
 }
}
