//! CPU qualification of the production saved-file worker and scientific widget.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{retained_science::RetainedScience,saved_views::{SavedViews,Request},view::{Bridge,Investigation}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walk{started:Instant,mode:String,phase:u8,reference:String,frames:u32}
impl Default for Walk{fn default()->Self{Self{started:Instant::now(),mode:std::env::var("WLS_SAVED_SCIENCE_MODE").unwrap_or("save".into()),phase:0,reference:String::new(),frames:0}}}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{primary_window:Some(Window{title:"WLS saved scientific investigation · CPU authored fixture".into(),resolution:(1440,1000).into(),..default()}),..default()}))
 .add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>().init_resource::<RetainedScience>()
 .init_resource::<wls_dashboard::retained_graph::RetainedGraph>().init_resource::<SavedViews>().init_resource::<Walk>().add_systems(Startup,setup).add_systems(Update,walkthrough)
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,store:Res<SavedViews>,mut view:ResMut<Investigation>,mut w:ResMut<Walk>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("SAVED_SCIENCE_NATIVE_ADAPTER: {} · {:?} · {:?}",adapter.name,adapter.device_type,adapter.backend);commands.spawn(Camera2d);
 if w.mode=="save"{bridge.request(&mut view,"corridor",&std::env::var("WLS_VIEW_CUTOFF").expect("fixture cutoff"));}
 else{view.generation=1;view.loading=true;store.request(Request::Load{generation:1}).unwrap();w.phase=3;}
}
fn ui(mut contexts:EguiContexts,mut science:ResMut<RetainedScience>,view:Res<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{ui.heading("Saved scientific investigation");ui.label("Original retained receipt / CPU authored fixture / current access checked");science.draw(ui,&view);});Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walk>,bridge:Res<Bridge>,store:Res<SavedViews>,mut view:ResMut<Investigation>,mut science:ResMut<RetainedScience>,mut graph:ResMut<wls_dashboard::retained_graph::RetainedGraph>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(70){eprintln!("SAVED_SCIENCE_NATIVE_FAILED: timeout");exit.write(AppExit::error());return;}
 bridge.poll(&mut view);
 if let Some(response)=store.poll(){
  if let Some(generation)=response.generation{
   if generation!=view.generation{return;}
   match response.result.and_then(|p|p.ok_or("saved_view_unavailable".into())).and_then(|p|p.commit(&mut view,&mut science,&mut graph,generation)){
    Ok(saved)=>{
     if w.mode=="revoked"{eprintln!("SAVED_SCIENCE_NATIVE_FAILED: revoked receipt restored");exit.write(AppExit::error());return;}
     let selected=saved.scientific.unwrap();assert_eq!(science.saved_selection(&view).unwrap(),Some(selected.clone()));
     w.reference=selected.reference().into();w.phase=4;
     println!("SAVED_SCIENCE_NATIVE_RESTORED: {}",w.reference);
    },Err(error)=>{
     view.accept(generation,Err(error.clone()));
     if w.mode=="revoked"&&error=="rights_blocked"&&science.detail().is_none(){println!("SAVED_SCIENCE_NATIVE_PASSED: independent scientific permission refused reopen");exit.write(AppExit::Success);}
     else{eprintln!("SAVED_SCIENCE_NATIVE_FAILED: {error}");exit.write(AppExit::error());}return;
    }
   }
  }else{match response.result{
   Ok(None)=>{
    // Reopen through the saved-file worker before the separate process restart.
    view.generation+=1;view.loading=true;store.request(Request::Load{generation:view.generation}).unwrap();w.phase=3;
   },Err(error)=>{eprintln!("SAVED_SCIENCE_NATIVE_FAILED: save · {error}");exit.write(AppExit::error());return;},
   Ok(Some(_))=>{eprintln!("SAVED_SCIENCE_NATIVE_FAILED: unexpected save result");exit.write(AppExit::error());return;}
  }}
 }
 science.poll(&view);
 if view.error.is_some()||science.error().is_some(){eprintln!("SAVED_SCIENCE_NATIVE_FAILED: {:?} {:?}",view.error,science.error());exit.write(AppExit::error());return;}
 if view.loading||view.projection.is_none(){return;}
 match w.phase{
  0=>{science.read_history();w.phase=1;},
  1=>{if let Some(h)=science.history(){let r=h["entries"][0]["occurrenceRef"].as_str().unwrap().to_owned();assert!(science.select_receipt(&r));assert!(science.saved_selection(&view).is_err());w.phase=2;}},
  2=>{if science.detail().is_some(){let mut saved=view.saved().unwrap();saved.scientific=science.saved_selection(&view).unwrap();saved.schema="wls.view.v3".into();store.request(Request::Save(saved)).unwrap();w.phase=3;}},
  4=>{
   let Some(d)=science.detail()else{return;};assert_eq!(d["entry"]["occurrenceRef"],w.reference);assert_eq!(d["entry"]["scientificStatus"],"accepted");
   w.frames+=1;if w.frames==4{commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window()).observe(bevy::render::view::screenshot::save_to_disk(std::env::var("WLS_SAVED_SCIENCE_SCREENSHOT").expect("screenshot path")));}
   if w.frames>=16{println!("SAVED_SCIENCE_NATIVE_PASSED: exact original receipt restored through production saved worker");exit.write(AppExit::Success);}
  },_=>{}
 }
}
