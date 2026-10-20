//! CPU qualification of the production retained product widget and HTTP bridge.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{retained_analysis::RetainedAnalysis,view::{Bridge,Investigation}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walkthrough{started:Instant,index:usize,frames:u32,waiting_revoke:bool}
impl Default for Walkthrough{
 fn default()->Self{Self{started:Instant::now(),index:0,frames:0,waiting_revoke:false}}
}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{
  primary_window:Some(Window{title:"WLS retained product analysis · CPU authored fixtures".into(),
   resolution:(1440,1000).into(),..default()}),..default()
 })).add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>()
 .init_resource::<RetainedAnalysis>().init_resource::<Walkthrough>()
 .add_systems(Startup,setup).add_systems(Update,(poll,walkthrough).chain())
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,mut view:ResMut<Investigation>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("PRODUCT_CHART_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);
 commands.spawn(Camera2d);bridge.request(&mut view,"materials",&std::env::var("WLS_VIEW_CUTOFF").unwrap());
}
fn poll(bridge:Res<Bridge>,mut view:ResMut<Investigation>,mut analysis:ResMut<RetainedAnalysis>){
 bridge.poll(&mut view);analysis.poll(&view);
}
fn ui(mut contexts:EguiContexts,mut analysis:ResMut<RetainedAnalysis>,mut view:ResMut<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Retained product analysis");ui.label("CPU renderer / authored structural sources and permission declarations");
  if let Some(id)=analysis.draw(ui,&view){view.select(&id).unwrap();}
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walkthrough>,mut view:ResMut<Investigation>,
 analysis:Res<RetainedAnalysis>,bridge:Res<Bridge>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(100)||view.error.is_some(){
  eprintln!("PRODUCT_CHART_NATIVE_FAILED: timeout/view {:?}",view.error);exit.write(AppExit::error());return;
 }
 if w.waiting_revoke{
  if analysis.error()==Some("rights_blocked"){
   if analysis.value().is_some(){exit.write(AppExit::error());}
   else{println!("PRODUCT_CHART_NATIVE_PASSED: two original retained products; source revocation cleared analysis");exit.write(AppExit::Success);}
  }return;
 }
 if let Some(e)=analysis.error(){eprintln!("PRODUCT_CHART_NATIVE_FAILED: {e}");exit.write(AppExit::error());return;}
 if view.loading{return;}let Some(v)=analysis.value()else{return;};
 let product=if w.index==0{"materials"}else{"procurement"};if v["product"]!=product{return;}
 let p=&v["payload"];
 let reference=if w.index==0{
  if p["observedTotal"]!="90"||p["hhi"]!="5/9"||p["coverage"]!="partial"||p["regions"][0]["share"]!="2/3"{
   exit.write(AppExit::error());return;
  }
  let rows=view.projection.as_ref().unwrap()["rows"].as_array().unwrap();
  wls_dashboard::product_analysis::material_selection(p,"comtrade:partner:1",rows)[0].clone()
 }else{
  let o=&p["opportunities"][0];
  if o["status"]!="cancelled"||o["actionable"]!=false||o["versions"][1]["supersedes"]!=o["versions"][0]["id"]{
   exit.write(AppExit::error());return;
  }o["versions"][1]["id"].as_str().unwrap().into()
 };
 view.select(&reference).unwrap();assert_eq!(view.selected_id.as_deref(),Some(reference.as_str()));
 w.frames+=1;
 if w.frames==4{
  let root=std::env::var("WLS_PRODUCT_CHART_SCREENSHOT_DIRECTORY").unwrap();
  commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window())
   .observe(bevy::render::view::screenshot::save_to_disk(format!("{root}/native-{product}.png")));
 }
 if w.frames<12{return;}
 println!("PRODUCT_CHART_NATIVE_INSPECTED: {product} {reference}");w.frames=0;w.index+=1;
 if w.index==2{w.waiting_revoke=true;println!("PRODUCT_CHART_NATIVE_READY_FOR_REVOCATION");}
 else{bridge.request(&mut view,"procurement",&std::env::var("WLS_VIEW_CUTOFF").unwrap());}
}
