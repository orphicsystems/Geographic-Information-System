//! Actual retained corridor HTTP reads, production widget and CPU screenshot.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{corridor_tracks,retained_analysis::RetainedAnalysis,view::{Bridge,Investigation}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walkthrough{started:Instant,frames:u32,waiting_revoke:bool,selected:Option<String>}
impl Default for Walkthrough{
 fn default()->Self{Self{started:Instant::now(),frames:0,waiting_revoke:false,selected:None}}
}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{
  primary_window:Some(Window{title:"WLS corridor tracks · CPU authored reports".into(),resolution:(1440,1000).into(),..default()}),..default()
 })).add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>()
 .init_resource::<RetainedAnalysis>().init_resource::<Walkthrough>()
 .add_systems(Startup,setup).add_systems(Update,(poll,walkthrough).chain())
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,mut view:ResMut<Investigation>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("CORRIDOR_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);
 commands.spawn(Camera2d);bridge.request(&mut view,"corridor",&std::env::var("WLS_VIEW_CUTOFF").unwrap());
}
fn poll(bridge:Res<Bridge>,mut view:ResMut<Investigation>,mut analysis:ResMut<RetainedAnalysis>){
 bridge.poll(&mut view);analysis.poll(&view);
}
fn ui(mut contexts:EguiContexts,mut analysis:ResMut<RetainedAnalysis>,mut view:ResMut<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Original corridor incident tracks");ui.label("CPU renderer / authored source reports and permission declarations");
  if let Some(id)=analysis.draw(ui,&view){view.select(&id).unwrap();}
  // The production panel scrolls; repeat the selected source below it so the
  // screenshot records both the track and the exact original support.
  if let(Some(id),Some(p))=(&view.selected_id,&view.projection){
   if let Some(row)=p["rows"].as_array().unwrap().iter().find(|r|r["id"].as_str()==Some(id)){
    ui.separator();ui.strong(format!("Exact selected source: {id}"));
    for s in row["assertion"]["support"].as_array().unwrap(){ui.monospace(s["exactText"].as_str().unwrap());}
   }
  }
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walkthrough>,mut view:ResMut<Investigation>,
 analysis:Res<RetainedAnalysis>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(100)||view.error.is_some(){
  eprintln!("CORRIDOR_NATIVE_FAILED: timeout/view {:?}",view.error);exit.write(AppExit::error());return;
 }
 if w.waiting_revoke{
  if analysis.error()==Some("rights_blocked"){
   if analysis.value().is_some(){exit.write(AppExit::error());}
   else{println!("CORRIDOR_NATIVE_PASSED: original clocks, exact selected support and source revocation");exit.write(AppExit::Success);}
  }return;
 }
 if let Some(e)=analysis.error(){eprintln!("CORRIDOR_NATIVE_FAILED: {e}");exit.write(AppExit::error());return;}
 if view.loading{return;}let Some(v)=analysis.value()else{return;};let p=&v["payload"];
 let events=corridor_tracks::tracks(p,"eventAt").unwrap();
 assert_eq!(events.len(),3);assert!(events.iter().all(|t|t.classification=="listed-possible"));
 assert!(p["applicableRefs"].as_array().unwrap().is_empty());
 assert_eq!(events[0].clock.raw,Some("2026-10-18T18:30:00-04:00"));
 assert_eq!(events[0].original["receivedAt"],"2026-10-19T00:05:00Z");
 assert_eq!(events[0].original["publisherPublishedAt"],"2026-10-18T23:55:00Z");
 assert!(events[0].original["effectiveTo"].is_null());assert_eq!(events[0].original["effectiveEndKind"],"unknown");
 assert_eq!(events[1].original["commercialWait"],"No Delay");
 assert_ne!(corridor_tracks::tracks(p,"availableAt").unwrap()[0].original["id"],events[0].original["id"]);
 let reference=events[0].original["id"].as_str().unwrap();
 if w.selected.is_none(){w.selected=Some(reference.into());view.select(reference).unwrap();}
 assert_eq!(view.selected_id,w.selected);
 let row=view.projection.as_ref().unwrap()["rows"].as_array().unwrap().iter().find(|r|r["id"]==reference).unwrap();
 assert!(row["assertion"]["support"].as_array().unwrap().iter().any(|s|s["exactText"].as_str().unwrap().contains("Gordie Howe International Bridge")));
 w.frames+=1;
 if w.frames==4{
  let root=std::env::var("WLS_CORRIDOR_SCREENSHOT_DIRECTORY").unwrap();
  commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window())
   .observe(bevy::render::view::screenshot::save_to_disk(format!("{root}/native-corridor.png")));
 }
 if w.frames<12{return;}
 println!("CORRIDOR_NATIVE_INSPECTED: {reference}");w.waiting_revoke=true;println!("CORRIDOR_NATIVE_READY_FOR_REVOCATION");
}
