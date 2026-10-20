//! CPU renderer qualification against an explicitly launched authored fixture.
//! Uses the production HTTP bridge, state machine and inspector.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{retained_science::RetainedScience,view::{Bridge,Investigation}};
use std::time::{Duration,Instant};

#[derive(Resource)]
struct Walkthrough{started:Instant,requested:bool,index:usize,refs:Vec<String>,frames:u32,waiting_revoke:bool}
impl Default for Walkthrough{
 fn default()->Self{Self{started:Instant::now(),requested:false,index:0,refs:vec![],frames:0,waiting_revoke:false}}
}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{
  primary_window:Some(Window{title:"WLS retained scientific results · CPU authored fixture".into(),
   resolution:(1440,1000).into(),..default()}),..default()
 })).add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>()
 .init_resource::<RetainedScience>().init_resource::<Walkthrough>()
 .add_systems(Startup,setup).add_systems(Update,(poll,walkthrough).chain())
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,mut view:ResMut<Investigation>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("SCIENTIFIC_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);
 commands.spawn(Camera2d);
 let cutoff=std::env::var("WLS_VIEW_CUTOFF").expect("Explicit authored fixture cutoff required");
 bridge.request(&mut view,"corridor",&cutoff);
}
fn poll(bridge:Res<Bridge>,mut view:ResMut<Investigation>,mut science:ResMut<RetainedScience>){
 bridge.poll(&mut view);science.poll(&view);
}
fn ui(mut contexts:EguiContexts,mut science:ResMut<RetainedScience>,view:Res<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Retained scientific results");ui.label("CPU renderer / authored numerical and permission declarations");
  science.draw(ui,&view);
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walkthrough>,view:Res<Investigation>,mut science:ResMut<RetainedScience>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(180)||view.error.is_some(){
  eprintln!("SCIENTIFIC_NATIVE_FAILED: timeout/view {:?}",view.error);exit.write(AppExit::error());return;
 }
 if w.waiting_revoke{
  if science.error()==Some("rights_blocked"){
   if science.history().is_some()||science.detail().is_some()||view.projection.is_none(){
    eprintln!("SCIENTIFIC_NATIVE_FAILED: source-loss clearing");exit.write(AppExit::error());
   }else{println!("SCIENTIFIC_NATIVE_PASSED: eight actual native receipts; current scientific-source loss cleared history/detail; independent product remains present");exit.write(AppExit::Success);}
  }return;
 }
 if let Some(error)=science.error(){eprintln!("SCIENTIFIC_NATIVE_FAILED: {error}");exit.write(AppExit::error());return;}
 if view.loading||view.projection.is_none(){return;}
 if !w.requested{science.read_history();w.requested=true;return;}
 if w.refs.is_empty(){
  let Some(h)=science.history()else{return;};
  w.refs=h["entries"].as_array().unwrap().iter().map(|e|e["occurrenceRef"].as_str().unwrap().to_owned()).collect();
  if w.refs.len()!=8{eprintln!("SCIENTIFIC_NATIVE_FAILED: expected eight occurrences");exit.write(AppExit::error());return;}
  assert!(science.select_receipt(&w.refs[0]));return;
 }
 let Some(d)=science.detail()else{return;};
 if d["entry"]["occurrenceRef"]!=w.refs[w.index]{return;}
 let expected=["accepted","held","refused","failed","cancelled","evaluate","unavailable","replay"][w.index];
 let e=&d["entry"];
 let valid=match w.index{
  0..=2=>e["scientificStatus"]==expected,
  3..=4=>e["disposition"]==expected&&e["output"].is_null(),
  5=>e["output"]["reference_sample_count"].as_f64()==Some(1.0),
  6=>e["output"]["bias"].is_null()&&e["output"]["rmse"].is_null(),
  _=>e["output"]["outcome"]=="indeterminate"&&e["output"]["independent"]==false,
 };
 if !valid{eprintln!("SCIENTIFIC_NATIVE_FAILED: {expected}");exit.write(AppExit::error());return;}
 w.frames+=1;
 if w.frames==4&&w.index==0{
  let path=std::env::var("WLS_SCIENTIFIC_SCREENSHOT").expect("Explicit screenshot path required");
  commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window()).observe(bevy::render::view::screenshot::save_to_disk(path));
 }
 if w.frames<12{return;}
 println!("SCIENTIFIC_NATIVE_INSPECTED: {expected} {}",w.refs[w.index]);
 w.frames=0;w.index+=1;
 if w.index==8{
  w.waiting_revoke=true;println!("SCIENTIFIC_NATIVE_READY_FOR_REVOCATION");
 }else{assert!(science.select_receipt(&w.refs[w.index]));}
}
