//! Presentation of original corridor records; no applicability execution.
use serde_json::Value;
use crate::retained_science::instant;
fn bad<T>()->Result<T,String>{Err("corridor_track_contract".into())}
fn text(v:&Value,max:usize,blank:bool)->Result<&str,String>{
 let s=v.as_str().ok_or("corridor_track_contract")?;
 let empty=s.chars().all(|c|matches!(c,'\u{0009}'..='\u{000d}'|'\u{0020}'|'\u{00a0}'|'\u{1680}'|'\u{2000}'..='\u{200a}'|'\u{2028}'|'\u{2029}'|'\u{202f}'|'\u{205f}'|'\u{3000}'|'\u{feff}'));
 if s.len()>max||s.contains('\0')||!blank&&empty{return bad();}Ok(s)
}
fn array(v:&Value,max:usize)->Result<&Vec<Value>,String>{
 v.as_array().filter(|a|a.len()<=max).ok_or("corridor_track_contract".into())
}
fn refs(v:&Value,max:usize)->Result<std::collections::BTreeSet<&str>,String>{
 let mut out=std::collections::BTreeSet::new();
 for x in array(v,max)?{if !out.insert(text(x,256,false)?){return bad();}}Ok(out)
}
#[derive(Debug,PartialEq,Eq)]
pub struct Clock<'a>{pub raw:Option<&'a str>,pub state:&'static str,pub millis:Option<i64>}
pub fn clock<'a>(row:&'a Value,key:&str)->Result<Clock<'a>,String>{
 let v=&row[key];if v.is_null(){return Ok(Clock{raw:None,state:"unknown",millis:None});}
 let s=text(v,256,true)?;
 Ok(match instant(v,false){
  Ok(n)=>Clock{raw:Some(s),state:"known",millis:Some(n)},
  Err(_)=>Clock{raw:Some(s),state:"unsupported",millis:None},
 })
}
pub fn validate(p:&Value,input_cutoff:&str)->Result<(),String>{
 crate::codec::parse(&serde_json::to_string(p).map_err(|_|"corridor_track_contract")?)?;
 let keys=["schema","cutoff","dispatchAt","direction","mode","events","applicableRefs","possibleMatchRefs","limitations"];
 if !p.as_object().is_some_and(|o|o.len()==keys.len()&&keys.iter().all(|k|o.contains_key(*k)))
  ||p["schema"]!="wls.corridor-evidence.v1"||p["cutoff"]!=input_cutoff{return bad();}
 let boundary=instant(&Value::String(input_cutoff.into()),false)?;
 let dispatch=instant(&p["dispatchAt"],false)?;
 let direction=text(&p["direction"],256,false)?;
 let mode=text(&p["mode"],256,false)?;
 let events=array(&p["events"],2048)?;let mut ids=std::collections::BTreeSet::new();
 for row in events{
  if !row.is_object(){return bad();}
  let id=text(&row["id"],256,false)?;if !ids.insert(id){return bad();}
  if instant(&row["availableAt"],false)?>boundary||instant(&row["effectiveFrom"],false)?>dispatch{return bad();}
  if !row["effectiveTo"].is_null()&&instant(&row["effectiveTo"],false)?<=dispatch{return bad();}
  if refs(&row["routeNodes"],256)?.is_empty()||!refs(&row["modes"],64)?.contains(mode){return bad();}
  let actual=text(&row["direction"],256,false)?;if actual!=direction&&actual!="both"{return bad();}
  for k in ["eventAt","publisherPublishedAt","receivedAt","admittedAt"]{clock(row,k)?;}
  for k in ["sourceId","effectiveEndKind","projectedStatus","supersedes","evidenceStatus","status"]{
   if !row[k].is_null(){text(&row[k],256,false)?;}
  }
  for k in ["summary","commercialWait","travellerWait"]{if !row[k].is_null(){text(&row[k],16384,true)?;}}
 }
 let applicable=refs(&p["applicableRefs"],2048)?;
 let possible=refs(&p["possibleMatchRefs"],2048)?;
 if !applicable.is_subset(&ids)||!possible.is_subset(&ids)||!applicable.is_disjoint(&possible){return bad();}
 for row in events{
  let id=row["id"].as_str().unwrap();
  if applicable.contains(id)&&row["effectiveEndKind"]=="unknown"
   ||possible.contains(id)&&row["effectiveEndKind"]!="unknown"
   ||(applicable.contains(id)||possible.contains(id))&&row["projectedStatus"]=="superseded"{return bad();}
 }
 for x in array(&p["limitations"],16)?{text(x,4096,false)?;}Ok(())
}
pub struct Track<'a>{pub original:&'a Value,pub clock:Clock<'a>,pub classification:&'static str}
pub fn tracks<'a>(p:&'a Value,axis:&str)->Result<Vec<Track<'a>>,String>{
 if !matches!(axis,"eventAt"|"availableAt"|"effectiveFrom"){return bad();}
 validate(p,p["cutoff"].as_str().ok_or("corridor_track_contract")?)?;
 let applicable=refs(&p["applicableRefs"],2048)?;
 let possible=refs(&p["possibleMatchRefs"],2048)?;
 let mut out=Vec::new();
 for original in p["events"].as_array().unwrap(){
  let id=original["id"].as_str().unwrap();
  out.push(Track{original,clock:clock(original,axis)?,
   classification:if applicable.contains(id){"listed-applicable"}else if possible.contains(id){"listed-possible"}else{"not-listed"}});
 }
 out.sort_by(|a,b|{
  match(a.clock.millis,b.clock.millis){
   (None,Some(_))=>std::cmp::Ordering::Greater,(Some(_),None)=>std::cmp::Ordering::Less,
   (Some(x),Some(y)) if x!=y=>x.cmp(&y),
   _=>a.original["id"].as_str().unwrap().as_bytes().cmp(b.original["id"].as_str().unwrap().as_bytes()),
  }
 });Ok(out)
}
fn clock_label(clock:&Clock<'_>)->String{
 match clock.state{
  "unknown"=>"Unknown (not recorded)".into(),
  "unsupported"=>format!("Unsupported clock; original text: {:?}",clock.raw.unwrap_or("")),
  _=>clock.raw.unwrap_or("").into(),
 }
}
fn classification(kind:&str)->&str{
 match kind{"listed-applicable"=>"Listed by original analysis","listed-possible"=>"Original possible match",
  _=>"Not in original applicability lists"}
}
/// Draw a virtualized original record list. Presentation never changes global selection.
pub fn draw(ui:&mut bevy_egui::egui::Ui,p:&Value,rows:&[Value],selected:Option<&str>)->Option<String>{
 use bevy_egui::egui;
 ui.push_id("corridor-tracks",|ui|{
  ui.label(format!("Original dispatch time: {} · Direction: {} · Mode: {}",
   p["dispatchAt"].as_str().unwrap_or("Unavailable"),p["direction"].as_str().unwrap_or("Unavailable"),
   p["mode"].as_str().unwrap_or("Unavailable")));
  ui.small("Original applicability lists are retained. An unknown end does not establish an ongoing event or physical clearance.");
  ui.small("Clock order changes presentation only. Missing or unsupported clocks follow known clocks; no other clock fills a gap.");
  let axis_id=ui.make_persistent_id("clock-axis");
  let mut axis=ui.data(|d|d.get_temp::<String>(axis_id)).unwrap_or("eventAt".into());
  let labels=[("eventAt","Event time"),("availableAt","Available at"),("effectiveFrom","Effective start")];
  egui::ComboBox::from_id_salt("order").selected_text(labels.iter().find(|(k,_)|*k==axis).map(|(_,s)|*s).unwrap_or("Event time"))
   .show_ui(ui,|ui|{for(k,title)in labels{ui.selectable_value(&mut axis,k.into(),title);}});
  ui.data_mut(|d|d.insert_temp(axis_id,axis.clone()));
  let ordered=match tracks(p,&axis){Ok(v)=>v,Err(e)=>{ui.label(format!("Original corridor analysis unavailable: {e}"));return None;}};
  ui.label(format!("Original corridor records: {}. Only visible rows are rendered.",ordered.len()));
  let present:std::collections::BTreeSet<_>=rows.iter().filter_map(|r|r["id"].as_str()).collect();
  let mut selection=None;
  egui::ScrollArea::vertical().id_salt("records").max_height(200.0).show_rows(ui,24.0,ordered.len(),|ui,range|{
   for i in range{
    let t=&ordered[i];let id=t.original["id"].as_str().unwrap();
    ui.push_id(id,|ui|{
     let label=format!("{} · {} · {id}",clock_label(&t.clock),classification(t.classification));
     let response=ui.add_enabled(present.contains(id),egui::Button::selectable(selected==Some(id),label)
      .wrap_mode(egui::TextWrapMode::Truncate));
     if response.clicked(){selection=Some(id.to_owned());}
     response.on_hover_text(if present.contains(id){format!("Inspect evidence {id}")}
      else{format!("This exact record is absent from the displayed input page: {id}")});
    });
   }
  });
  if ordered.is_empty(){ui.label("No corridor reports occur in this retained analysis.");}
  if let Some(t)=ordered.iter().find(|t|t.original["id"].as_str()==selected){
   let row=t.original;ui.strong(format!("Selected exact corridor record: {}",row["id"].as_str().unwrap()));
   ui.label(classification(t.classification));
   if !present.contains(row["id"].as_str().unwrap()){ui.label("This exact record is absent from the displayed input page.");}
   for(key,title)in [("eventAt","Event time"),("publisherPublishedAt","Publisher publication"),("receivedAt","Received at"),
    ("availableAt","Available at"),("admittedAt","Admitted at"),("effectiveFrom","Effective start"),("effectiveTo","Effective end")]{
    if let Ok(clock)=clock(row,key){ui.label(format!("{title}: {}",clock_label(&clock)));}
   }
   for(key,title)in [("sourceId","Original source"),("effectiveEndKind","Original end kind"),("projectedStatus","Original projected status"),
    ("status","Original reported status"),("evidenceStatus","Original evidence status"),("supersedes","Explicit predecessor"),
    ("summary","Original summary"),("commercialWait","Original commercial wait"),("travellerWait","Original traveller wait")]{
    ui.label(format!("{title}: {}",row[key].as_str().unwrap_or("Not recorded")));
   }
  }else if selected.is_some(){ui.label("The selected record is absent from this original corridor analysis; selection is retained.");}
  else{ui.label("Select an exact record to inspect its original clocks and reported values.");}
  for s in p["limitations"].as_array().unwrap(){ui.small(s.as_str().unwrap());}
  selection
 }).inner
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn shared_original_corridor_cases_use_serde_and_strict_http_codec(){
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/corridor-tracks-corpus.json")).unwrap();
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/corridor-tracks-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let mut roots=corpus.clone();
   for p in c["patches"].as_array().unwrap(){
    let path=p["path"].as_array().unwrap();let mut target=&mut roots[p["target"].as_str().unwrap()];
    for k in &path[..path.len()-1]{target=if let Some(i)=k.as_u64(){&mut target[i as usize]}else{&mut target[k.as_str().unwrap()]};}
    let key=path.last().unwrap();
    if p["remove"]==true{target.as_object_mut().unwrap().remove(key.as_str().unwrap());}
    else if let Some(i)=key.as_u64(){target[i as usize]=p["value"].clone();}
    else{target[key.as_str().unwrap()]=p["value"].clone();}
   }
   for value in [roots.clone(),crate::codec::parse(&serde_json::to_string(&roots).unwrap()).unwrap()]{
    let original=value.clone();
    let scope=serde_json::from_value(value["scope"].clone()).unwrap();
    let result=crate::product_analysis::validate(value["value"].clone(),&scope);
    assert_eq!(result.is_ok(),c["accept"]==true,"{}",c["id"]);
    if result.is_err(){continue;}
    let rows=tracks(&value["value"]["payload"],c["axis"].as_str().unwrap()).unwrap();
    if let Some(count)=c["expectedCount"].as_u64(){assert_eq!(rows.len(),count as usize);}
    else{
     let actual=serde_json::json!({
      "ids":rows.iter().map(|t|&t.original["id"]).collect::<Vec<_>>(),
      "states":rows.iter().map(|t|t.clock.state).collect::<Vec<_>>(),
      "classes":rows.iter().map(|t|t.classification).collect::<Vec<_>>(),
      "raw":rows.iter().map(|t|t.clock.raw).collect::<Vec<_>>(),
     });
     assert_eq!(actual,c["expected"],"{}",c["id"]);
    }
    assert_eq!(value,original,"Presentation must not rewrite retained values");
   }
  }
 }
 #[test]fn virtualized_corridor_widget_selects_exact_original_id_and_retains_absent_selection(){
  use bevy_egui::egui;
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/corridor-tracks-corpus.json")).unwrap();
  let mut p=corpus["value"]["payload"].clone();let mut rows=Vec::new();
  for i in 0..100{
   let mut row=p["events"][0].clone();row["id"]=format!("fixture:event:{i:03}").into();
   row["eventAt"]=format!("2026-10-18T22:{:02}:00Z",99-i).into();
   // Values above minute 59 remain unsupported, after known clocks; no fallback.
   rows.push(row);
  }
  p["events"]=serde_json::json!(rows);p["possibleMatchRefs"]=serde_json::json!(rows.iter().map(|r|&r["id"]).collect::<Vec<_>>());
  let ctx=egui::Context::default();let mut selected=Some("fixture:absent".to_owned());
  let mut frame=|events:Vec<egui::Event>,rows:&[Value]|{
   ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1440.0,1000.0))),events,..Default::default()},|ctx|{
    egui::CentralPanel::default().show(ctx,|ui|{if let Some(id)=draw(ui,&p,rows,selected.as_deref()){selected=Some(id);}});
   })
  };
  frame(vec![],&rows);let output=frame(vec![],&rows);
  let texts:Vec<_>=output.shapes.iter().filter_map(|s|if let egui::epaint::Shape::Text(t)=&s.shape{Some(t)}else{None}).collect();
  let visible=texts.iter().filter(|t|t.galley.job.text.contains(" · Original possible match · fixture:event:")).count();
  assert!(visible>0&&visible<20,"actual rendered row count {visible}");
  assert!(texts.iter().any(|t|t.galley.job.text.contains("selection is retained")));
  let target=texts.iter().find(|t|t.galley.job.text.ends_with("fixture:event:099")).unwrap();
  let pos=target.pos+egui::vec2(12.0,6.0);
  frame(vec![egui::Event::PointerMoved(pos),egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:true,modifiers:egui::Modifiers::NONE}],&rows);
  frame(vec![egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:false,modifiers:egui::Modifiers::NONE}],&rows);
  // Removing the exact row from the current input page must not select a substitute.
  let output=frame(vec![],&[]);
  assert!(output.shapes.iter().any(|s|matches!(&s.shape,egui::epaint::Shape::Text(t) if t.galley.job.text.contains("absent from the displayed input page"))));
  assert_eq!(selected.as_deref(),Some("fixture:event:099"));
 }
}
