//! Production virtualized results over actual HTTP, with authored clock anomalies.
use bevy::prelude::*;
use bevy_egui::{egui,EguiContexts,EguiPlugin,EguiPrimaryContextPass};
use wls_dashboard::{results::{self,Sort},view::{Bridge,Investigation,text}};
use std::time::{Duration,Instant};
#[derive(Resource)]
struct Walkthrough{started:Instant,index:usize,phase:usize,frames:u32,sort:Sort,descending:bool,filter:String,requested_revoke:bool}
impl Default for Walkthrough{fn default()->Self{Self{started:Instant::now(),index:0,phase:0,frames:0,sort:Sort::Record,descending:false,filter:String::new(),requested_revoke:false}}}
fn main()->AppExit{
 App::new().add_plugins(DefaultPlugins.set(WindowPlugin{
  primary_window:Some(Window{title:"WLS receipt ages / CPU authored fixtures".into(),resolution:(1440,1000).into(),..default()}),..default()
 })).add_plugins(EguiPlugin::default()).init_resource::<Investigation>().init_resource::<Bridge>()
 .init_resource::<Walkthrough>().add_systems(Startup,setup).add_systems(Update,(poll,walkthrough).chain())
 .add_systems(EguiPrimaryContextPass,ui).run()
}
fn setup(mut commands:Commands,bridge:Res<Bridge>,mut view:ResMut<Investigation>,adapter:Res<bevy::render::renderer::RenderAdapterInfo>){
 println!("RECEIPT_RESULTS_NATIVE_ADAPTER: {} / {:?} / {:?}",adapter.name,adapter.device_type,adapter.backend);
 commands.spawn(Camera2d);bridge.request(&mut view,"corridor",&std::env::var("WLS_VIEW_CUTOFF").unwrap());
}
fn poll(bridge:Res<Bridge>,mut view:ResMut<Investigation>){bridge.poll(&mut view);}
fn ui(mut contexts:EguiContexts,mut w:ResMut<Walkthrough>,mut view:ResMut<Investigation>)->Result{
 egui::CentralPanel::default().show(contexts.ctx_mut()?,|ui|{
  ui.heading("Receipt ages and exact result identity");ui.label("Authored 100-row pages / CPU renderer / no freshness or physical-source qualification");
  if let Some(p)=view.projection.as_ref(){
   let rows=p["rows"].as_array().unwrap();let w=&mut *w;
   let selection=results::draw(ui,rows,text(p,"cutoff"),false,view.selected_id.as_deref(),&mut w.sort,&mut w.descending,&mut w.filter);
   if let Some(id)=&view.selected_id{
    if let Some(row)=rows.iter().find(|r|r["id"]==*id){
     ui.separator();ui.strong("Exact original selection");ui.monospace(id);
     ui.label(row["assertion"]["support"][0]["exactText"].as_str().unwrap());
     ui.label(format!("Original received: {}",row["assertion"]["clocks"]["received"]["value"]));
     ui.label(format!("Receipt age: {}",results::receipt_age_label(row,text(p,"cutoff"))));
    }
   }
   if let Some(id)=selection{view.select(&id).unwrap();}
  }else{ui.label("No authorized result page is available.");}
 });Ok(())
}
fn walkthrough(mut commands:Commands,mut w:ResMut<Walkthrough>,mut view:ResMut<Investigation>,bridge:Res<Bridge>,mut exit:MessageWriter<AppExit>){
 if w.started.elapsed()>Duration::from_secs(90){eprintln!("RECEIPT_RESULTS_NATIVE_FAILED: timeout");exit.write(AppExit::error());return;}
 if w.index==3{
  if !w.requested_revoke&&std::path::Path::new(&std::env::var("WLS_RESULTS_REVOKED_MARKER").unwrap()).exists(){
   bridge.request(&mut view,"procurement",&std::env::var("WLS_VIEW_CUTOFF").unwrap());w.requested_revoke=true;
  }
  if view.error.as_deref()==Some("rights_blocked"){
   assert!(view.projection.is_none()&&view.previous_projection.is_none()&&view.selected_id.is_none());
   println!("RECEIPT_RESULTS_NATIVE_PASSED: three original pages, clock groups, shared sort/filter identity and denied-refresh clearing");exit.write(AppExit::Success);
  }return;
 }
 assert!(view.error.is_none(),"{:?}",view.error);
 if view.loading{return;}let Some(p)=view.projection.as_ref()else{return;};
 let product=["corridor","materials","procurement"][w.index];if p["parameters"][0]["value"]!=product{return;}
 let rows=p["rows"].as_array().unwrap();assert_eq!(rows.len(),100);let cutoff=text(p,"cutoff");
 let order=results::display_order(rows,w.sort,w.descending,cutoff,&w.filter).unwrap();
 let selected=format!("fixture:receipt:{product}:025");
 match w.phase{
  0=>{
   let groups=results::receipt_groups(rows,&order,cutoff).unwrap();
   for(i,count)in [25,12,12,12,13,13,13].iter().enumerate(){assert_eq!(groups[i]["recordIds"].as_array().unwrap().len(),*count);}
   view.select(&selected).unwrap();w.filter="099".into();w.phase=1;
  }
  1=>{
   assert_eq!(order.len(),1);assert_ne!(rows[order[0]]["id"],selected);assert_eq!(view.selected_id.as_deref(),Some(selected.as_str()));
   assert!(rows.iter().find(|r|r["id"]==selected).unwrap()["assertion"]["support"][0]["exactText"].as_str().unwrap().contains("record 025"));
   w.frames+=1;if w.frames>=12{w.filter.clear();w.sort=Sort::ReceiptAge;w.descending=true;w.phase=2;w.frames=0;}
  }
  _=>{
   assert_eq!(results::receipt_age_label(&rows[order[0]],cutoff),"168h 0m 0s");
   assert!(order[61..].iter().all(|i|matches!(results::receipt_group(&rows[*i],cutoff),"unknown"|"unsupported"|"after-cutoff")));
   assert_eq!(view.selected_id.as_deref(),Some(selected.as_str()));w.frames+=1;
   if w.frames==4{
    let root=std::env::var("WLS_RESULTS_SCREENSHOT_DIRECTORY").unwrap();
    commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window())
     .observe(bevy::render::view::screenshot::save_to_disk(format!("{root}/native-{product}.png")));
   }
   if w.frames>=16{
    println!("RECEIPT_RESULTS_NATIVE_INSPECTED: {product} {selected}");w.index+=1;w.phase=0;w.frames=0;w.sort=Sort::Record;w.descending=false;
    if w.index==3{println!("RECEIPT_RESULTS_NATIVE_READY_FOR_REVOCATION");}
    else{bridge.request(&mut view,["corridor","materials","procurement"][w.index],&std::env::var("WLS_VIEW_CUTOFF").unwrap());}
   }
  }
 }
}
