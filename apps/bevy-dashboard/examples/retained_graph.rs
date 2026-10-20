//! Actual production graph widget and bounded HTTP worker, software rendering only.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{retained_graph::RetainedGraph,view::{Bridge,Investigation}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walkthrough{started:Instant,index:usize,frames:u32,waiting_revoke:bool}
impl Default for Walkthrough{fn default()->Self{Self{started:Instant::now(),index:0,frames:0,waiting_revoke:false}}}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{
  primary_window:Some(Window{title:"WLS original domain graph · CPU authored fixtures".into(),resolution:(1440,1000).into(),..default()}),..default()
 })).add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>()
 .init_resource::<RetainedGraph>().init_resource::<Walkthrough>()
 .add_systems(Startup,setup).add_systems(Update,(poll,walkthrough).chain()).add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,mut view:ResMut<Investigation>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("DOMAIN_GRAPH_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);
 commands.spawn(Camera2d);bridge.request(&mut view,"materials",&std::env::var("WLS_VIEW_CUTOFF").unwrap());
}
fn poll(bridge:Res<Bridge>,mut view:ResMut<Investigation>,mut graph:ResMut<RetainedGraph>){bridge.poll(&mut view);graph.poll(&view);}
fn ui(mut contexts:EguiContexts,mut graph:ResMut<RetainedGraph>,view:Res<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Retained domain graph");ui.label("CPU renderer / authored structural sources and permission declarations");
  graph.draw(ui,&view);
  if let Some(d)=graph.detail(){
   ui.separator();ui.label("Current exact source selection from the production graph worker");
   ui.monospace(d["record"]["id"].as_str().unwrap());ui.monospace(d["record"]["digest"].as_str().unwrap());
   ui.label(d["content"]["value"].as_str().unwrap());
  }
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walkthrough>,mut view:ResMut<Investigation>,
 mut graph:ResMut<RetainedGraph>,bridge:Res<Bridge>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(100)||view.error.is_some(){
  eprintln!("DOMAIN_GRAPH_NATIVE_FAILED: timeout/view {:?}",view.error);exit.write(AppExit::error());return;
 }
 if w.waiting_revoke{
  if graph.error()==Some("rights_blocked"){
   if graph.value().is_some()||graph.detail().is_some(){exit.write(AppExit::error());}
   else{println!("DOMAIN_GRAPH_NATIVE_PASSED: original graph and selected bytes in two product scopes; independent source revocation cleared both");exit.write(AppExit::Success);}
  }return;
 }
 if let Some(e)=graph.error(){eprintln!("DOMAIN_GRAPH_NATIVE_FAILED: {e}");exit.write(AppExit::error());return;}
 if view.loading{return;}let Some(g)=graph.value()else{return;};
 let product=if w.index==0{"materials"}else{"procurement"};if g["product"]!=product{return;}
 if g["nodes"].as_array().unwrap().len()!=4||g["relations"].as_array().unwrap().len()!=2
  ||g["reviewHistory"][0]["status"]!="accepted"||g["reviewHistory"][1]["status"]!="rejected"
  ||g["activeAdjudication"]!="not-evaluated"||g["relations"][0]["inferenceBasis"]!="not-recorded"{
  exit.write(AppExit::error());return;
 }
 let reference="fixture:graph:source";
 if graph.selected()!=Some(reference){
  graph.select(reference).unwrap();assert!(graph.value().is_none()&&graph.detail().is_none());return;
 }
 let Some(d)=graph.detail()else{return;};
 if d["record"]["id"]!=reference||d["content"]["complete"]!=true
  ||d["content"]["value"]!="Original authored graph source: entity E, facility F and material M. Ownership is disputed in the subsequent review. This text establishes no physical fact."{
  exit.write(AppExit::error());return;
 }
 w.frames+=1;
 if w.frames==4{
  let root=std::env::var("WLS_DOMAIN_GRAPH_SCREENSHOT_DIRECTORY").unwrap();
  commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window())
   .observe(bevy::render::view::screenshot::save_to_disk(format!("{root}/native-{product}.png")));
 }
 if w.frames<12{return;}
 println!("DOMAIN_GRAPH_NATIVE_INSPECTED: {product} {reference}");w.frames=0;w.index+=1;
 if w.index==2{w.waiting_revoke=true;println!("DOMAIN_GRAPH_NATIVE_READY_FOR_REVOCATION");}
 else{bridge.request(&mut view,"procurement",&std::env::var("WLS_VIEW_CUTOFF").unwrap());}
}
