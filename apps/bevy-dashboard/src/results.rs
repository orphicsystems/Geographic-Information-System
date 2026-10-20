//! Presentation preparation only: never changes retained rows, clocks or selection.
use serde_json::Value;
use std::cmp::Ordering;
use crate::view::text;
use bevy_egui::egui;
#[derive(Clone,Copy,Debug,Default,PartialEq,Eq)]
pub enum Sort {#[default] Record,Status,Usable,ReceiptAge}
impl Sort{pub const ALL:[(Self,&'static str);4]=[(Self::Record,"Record / version"),(Self::Status,"Status"),(Self::Usable,"Usable UTC"),(Self::ReceiptAge,"Receipt age")];}
/// Exact UTC seconds or milliseconds; no timezone guessing or unknown-clock fill.
pub fn utc_millis(t:&str)->Option<i64>{
 if !t.is_ascii(){return None;}
 let (whole,fraction)=match t.len(){20=>(t.to_owned(),0),24 if t.as_bytes()[19]==b'.'&&t.ends_with('Z')&&t.as_bytes()[20..23].iter().all(u8::is_ascii_digit)=>(t[..19].to_owned()+"Z",t[20..23].parse::<i64>().ok()?),_=>return None};
 if !crate::map_contract::valid_time(&whole){return None;}
 let n=|a,z|whole[a..z].parse::<i64>().ok();let year=n(0,4)?;let month=n(5,7)? as usize;let day=n(8,10)?;
 let previous=year-1;let leap=year%4==0&&(year%100!=0||year%400==0);
 let before_month=[0,31,59,90,120,151,181,212,243,273,304,334][month-1];
 let days=365*previous+previous/4-previous/100+previous/400+before_month+if leap&&month>2{1}else{0}+day-1;
 Some((days*86400+n(11,13)?*3600+n(14,16)?*60+n(17,19)?)*1000+fraction)
}
pub fn receipt_age(row:&Value,cutoff:&str)->Option<i64>{
 Some(utc_millis(cutoff)?-utc_millis(row["assertion"]["clocks"]["received"]["value"].as_str()?)?)
}
pub fn receipt_age_label(row:&Value,cutoff:&str)->String{
 match receipt_age(row,cutoff){
  None=>if row["assertion"]["clocks"]["received"]["value"].is_null(){"unknown"}else{"unsupported"}.into(),
  Some(n) if n<0=>"after cutoff".into(),
  Some(n)=>format!("{}h {}m {}{}s",n/3_600_000,n/60_000%60,n/1000%60,if n%1000==0{String::new()}else{format!(".{:03}",n%1000)})
 }
}
fn nonempty(s:&str)->Option<&str>{if s.is_empty()||s=="unknown"{None}else{Some(s)}}
// Match ECMAScript trim's explicit WhiteSpace/LineTerminator set. Rust's
// Unicode White_Space differs for BOM and NEL, affecting fallbacks and identity.
fn blank(s:&str)->bool{s.chars().all(|c|matches!(c,
 '\u{0009}'..='\u{000d}'|'\u{0020}'|'\u{00a0}'|'\u{1680}'|
 '\u{2000}'..='\u{200a}'|'\u{2028}'|'\u{2029}'|'\u{202f}'|'\u{205f}'|'\u{3000}'|'\u{feff}'))}
fn known(v:&Value)->Option<&str>{v.as_str().filter(|s|!blank(s)&&*s!="unknown")}
pub fn record_label(row:&Value)->&str{known(&row["title"]).or_else(||known(&row["summary"])).or_else(||known(&row["id"])).unwrap_or("unknown")}
pub fn result_status(row:&Value)->&str{known(&row["status"]).or_else(||known(&row["evidenceStatus"])).unwrap_or("unknown")}
pub const AGE_GROUPS:[(&str,&str);7]=[
 ("under-hour","Received less than 1 hour before cutoff"),("hour-day","Received 1 hour to less than 1 day before cutoff"),
 ("day-week","Received 1 day to less than 7 days before cutoff"),("week-plus","Received 7 days or more before cutoff"),
 ("unknown","Receipt time unknown"),("unsupported","Receipt time unsupported"),("after-cutoff","Receipt time after cutoff"),
];
pub fn receipt_group(row:&Value,cutoff:&str)->&'static str{
 if row["assertion"]["clocks"]["received"]["value"].is_null(){return "unknown";}
 match receipt_age(row,cutoff){None=>"unsupported",Some(n) if n<0=>"after-cutoff",
  Some(n) if n<3600000=>"under-hour",Some(n) if n<86400000=>"hour-day",Some(n) if n<604800000=>"day-week",_=>"week-plus"}
}
fn ordered<T:Ord>(a:Option<T>,b:Option<T>,descending:bool)->Ordering{
 match(a,b){(Some(a),Some(b))=>if descending{b.cmp(&a)}else{a.cmp(&b)},(None,None)=>Ordering::Equal,(None,_)=>Ordering::Greater,(_,None)=>Ordering::Less}
}
pub fn row_order(rows:&[Value],sort:Sort,descending:bool,cutoff:&str)->Vec<usize>{
 let mut indices:Vec<_>=(0..rows.len()).collect();indices.sort_by(|&i,&j|{
  let(a,b)=(&rows[i],&rows[j]);let cmp=match sort{
   Sort::Record=>ordered(nonempty(record_label(a)),nonempty(record_label(b)),descending),
   Sort::Status=>ordered(nonempty(result_status(a)),nonempty(result_status(b)),descending),
   Sort::Usable=>ordered(a["availableAt"].as_str().and_then(utc_millis),b["availableAt"].as_str().and_then(utc_millis),descending),
   Sort::ReceiptAge=>ordered(receipt_age(a,cutoff).filter(|n|*n>=0),receipt_age(b,cutoff).filter(|n|*n>=0),descending)
  };cmp.then_with(||text(a,"id").cmp(text(b,"id")))
 });indices
}
pub fn display_order(rows:&[Value],sort:Sort,descending:bool,cutoff:&str,query:&str)->Result<Vec<usize>,String>{
 if rows.len()>100||query.len()>4096||utc_millis(cutoff).is_none(){return Err("results_display_scope".into());}
 let mut ids=std::collections::BTreeSet::new();
 for row in rows{
  let id=row["id"].as_str().filter(|s|!blank(s)&&s.len()<=256&&!s.contains('\0')).ok_or("results_display_identity")?;
  if !ids.insert(id){return Err("results_display_identity".into());}
 }
 let needle=query.to_lowercase();
 Ok(row_order(rows,sort,descending,cutoff).into_iter().filter(|i|format!("{} {}",record_label(&rows[*i]),text(&rows[*i],"id")).to_lowercase().contains(&needle)).collect())
}
pub fn receipt_groups(rows:&[Value],indices:&[usize],cutoff:&str)->Result<Value,String>{
 if rows.len()>100||indices.len()>rows.len()||indices.iter().any(|i|*i>=rows.len())
  ||indices.iter().collect::<std::collections::BTreeSet<_>>().len()!=indices.len()||utc_millis(cutoff).is_none(){return Err("receipt_age_display_scope".into());}
 Ok(Value::Array(AGE_GROUPS.iter().map(|(id,label)|serde_json::json!({"id":id,"label":label,
  "recordIds":indices.iter().filter(|i|receipt_group(&rows[**i],cutoff)==*id).map(|i|text(&rows[*i],"id")).collect::<Vec<_>>()})).collect()))
}
/// Production virtualized table; filters affect this table and its age counts only.
pub fn draw(ui:&mut egui::Ui,rows:&[Value],cutoff:&str,has_next_page:bool,selected:Option<&str>,
 sort:&mut Sort,descending:&mut bool,filter:&mut String)->Option<String>{
 ui.strong(format!("{} records in the loaded page",rows.len()));
 ui.horizontal_wrapped(|ui|{
  ui.label("Sort displayed results");for(s,label)in Sort::ALL{ui.selectable_value(sort,s,label);}
  ui.checkbox(descending,"Descending");
 });
 ui.horizontal(|ui|{ui.label("Filter result rows only");ui.add(egui::TextEdit::singleline(filter).char_limit(4096));
  if ui.button("Clear result filter").clicked(){filter.clear();}});
 let order=match display_order(rows,*sort,*descending,cutoff,filter){
  Ok(order)=>order,Err(e)=>{ui.label(format!("Results unavailable: {e}"));return None;}
 };
 ui.small(format!("Shown cutoff: {cutoff} · {} matching records. Map and retained analyses keep their original scope.",order.len()));
 if selected.is_some_and(|id|!order.iter().any(|i|rows[*i]["id"]==id)){
  ui.label("The selected record is outside these filtered results; its identity is preserved.");
 }
 egui::CollapsingHeader::new("Receipt ages / structured counts").default_open(true).show(ui,|ui|{
  ui.small("Original received clock to shown cutoff; not publisher age, freshness or source truth.");
  if let Ok(Value::Array(groups))=receipt_groups(rows,&order,cutoff){
   for group in groups{ui.label(format!("{}: {} records",text(&group,"label"),group["recordIds"].as_array().unwrap().len()));}
  }
  ui.small("Counts describe all matching rows in this loaded page, not independent sources. Filtering never recomputes retained analytical denominators.");
  if has_next_page{ui.small("More records exist outside this loaded page; their ages are not included.");}
 });
 ui.small("Unknown, unsupported and after-cutoff receipt times sort last in either direction.");
 let width=ui.available_width();let columns=[(width-410.0).max(100.0),80.0,180.0,130.0];let mut selection=None;
 ui.horizontal(|ui|{for(i,(_,label))in Sort::ALL.iter().enumerate(){ui.add_sized([columns[i],20.0],egui::Label::new(*label));}});
 egui::ScrollArea::both().id_salt("results-scroll").max_height(ui.available_height().clamp(80.0,300.0)).show_rows(ui,24.0,order.len(),|ui,range|{
  for visible in range{let row=&rows[order[visible]];ui.push_id(text(row,"id"),|ui|{ui.horizontal(|ui|{
   if ui.add_sized([columns[0],24.0],egui::Button::selectable(row["id"].as_str()==selected,record_label(row)).truncate()).on_hover_text(record_label(row)).clicked(){selection=Some(text(row,"id").into());}
   ui.add_sized([columns[1],24.0],egui::Label::new(result_status(row)).truncate());
   ui.add_sized([columns[2],24.0],egui::Label::new(text(row,"availableAt")).truncate());
   ui.add_sized([columns[3],24.0],egui::Label::new(receipt_age_label(row,cutoff)).truncate());
  });});}
 });
 if order.is_empty(){ui.label("No matching records in this loaded page. Selection is not replaced.");}selection
}
#[cfg(test)]mod tests{
 use super::*;use serde_json::json;
 fn row(id:&str,title:&str,received:Value)->Value{json!({"id":id,"title":title,"status":"unknown","availableAt":"2026-10-19T01:08:00Z","assertion":{"clocks":{"received":{"value":received}}}})}
 #[test]fn receipt_age_uses_received_clock_and_real_calendar_without_fill(){
  assert_eq!(utc_millis("2000-03-01T00:00:00Z").unwrap()-utc_millis("2000-02-28T00:00:00Z").unwrap(),172800000);
  assert_eq!(utc_millis("1900-03-01T00:00:00Z").unwrap()-utc_millis("1900-02-28T00:00:00Z").unwrap(),86400000);
  assert_eq!(utc_millis("2026-10-19T01:08:00.125Z").unwrap()-utc_millis("2026-10-19T01:08:00Z").unwrap(),125);
  for invalid in ["1900-02-29T00:00:00Z","2026-10-19T01:08:00+00:00","0000-01-01T00:00:00Z","é000-01-01T00:00:00Z"]{assert!(utc_millis(invalid).is_none());}
  let mut r=row("a","A",json!("2026-10-19T01:07:00Z"));assert_eq!(receipt_age_label(&r,"2026-10-19T01:08:00Z"),"0h 1m 0s");assert_eq!(receipt_age_label(&r,"2026-10-18T00:00:00Z"),"after cutoff");r["assertion"]["clocks"]["received"]["value"]=Value::Null;assert_eq!(receipt_age_label(&r,"2026-10-19T01:08:00Z"),"unknown");
 }
 #[test]fn sorting_is_stable_by_domain_id_and_unknown_age_never_becomes_fresh(){
  let rows=vec![row("z","Same",json!("2026-10-19T01:06:00Z")),row("a","Same",Value::Null),row("c","C",json!("2026-10-19T01:07:00Z")),row("f","Future",json!("2026-10-20T00:00:00Z"))];let original=rows.clone();let cutoff="2026-10-19T01:08:00Z";
  assert_eq!(row_order(&rows,Sort::ReceiptAge,false,cutoff),vec![2,0,1,3]);assert_eq!(row_order(&rows,Sort::ReceiptAge,true,cutoff),vec![0,2,1,3]);assert_eq!(row_order(&rows,Sort::Record,false,cutoff),vec![2,3,1,0]);assert_eq!(rows,original);
 }
 #[test]fn shared_receipt_result_vectors_preserve_clocks_order_and_page_scope(){
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/receipt-results.json")).unwrap();
  for source in corpus["cases"].as_array().unwrap(){
   for c in [source.clone(),crate::codec::parse(&serde_json::to_string(source).unwrap()).unwrap()]{
    let rows=c["rows"].as_array().unwrap();let original=rows.clone();let cutoff=c["cutoff"].as_str().unwrap();
    let sort=match c["sort"].as_str().unwrap(){"record"=>Some(Sort::Record),"status"=>Some(Sort::Status),"usable"=>Some(Sort::Usable),"receipt-age"=>Some(Sort::ReceiptAge),_=>None};
    let result=sort.ok_or("results_display_scope".to_owned()).and_then(|sort|display_order(rows,sort,c["descending"].as_bool().unwrap(),cutoff,c["query"].as_str().unwrap()));
    if c["valid"]==false{assert!(result.is_err(),"{}",c["name"]);continue;}
    let indices=result.unwrap();
    assert_eq!(serde_json::json!(indices.iter().map(|i|text(&rows[*i],"id")).collect::<Vec<_>>()),c["order"],"{}",c["name"]);
    assert_eq!(serde_json::json!(rows.iter().map(|r|receipt_age_label(r,cutoff)).collect::<Vec<_>>()),c["labels"],"{}",c["name"]);
    let groups=receipt_groups(rows,&indices,cutoff).unwrap();
    for group in groups.as_array().unwrap(){assert_eq!(group["recordIds"],c["groups"][group["id"].as_str().unwrap()],"{}",c["name"]);}
    assert_eq!(*rows,original);
   }
  }
 }
 #[test]fn virtualized_widget_selects_exact_row_and_filter_does_not_replace_it(){
  let rows:Vec<_>=(0..100).map(|i|row(&format!("id:{i:03}"),&format!("Authored result {i:03}"),Value::Null)).collect();
  let ctx=egui::Context::default();let mut sort=Sort::Record;let mut descending=false;let mut filter=String::new();let mut selected=Some("id:025".to_owned());
  let mut frame=|events:Vec<egui::Event>,filter:&mut String|{
   let input=egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1440.0,1000.0))),events,..Default::default()};
   ctx.run(input,|ctx|{egui::CentralPanel::default().show(ctx,|ui|{
    if let Some(id)=draw(ui,&rows,"2026-10-20T12:00:00.125Z",false,selected.as_deref(),&mut sort,&mut descending,filter){selected=Some(id);}
   });})
  };
  frame(vec![],&mut filter);let output=frame(vec![],&mut filter);
  let texts:Vec<_>=output.shapes.iter().filter_map(|s|if let egui::epaint::Shape::Text(t)=&s.shape{Some(t)}else{None}).collect();
  let visible=texts.iter().filter(|t|t.galley.job.text.starts_with("Authored result")).count();
  assert!(visible>0&&visible<30,"actual rendered row count {visible}");
  let target=texts.iter().find(|t|t.galley.job.text=="Authored result 002").unwrap();
  let pos=target.pos+egui::vec2(12.0,6.0);
  frame(vec![egui::Event::PointerMoved(pos),egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:true,modifiers:egui::Modifiers::NONE}],&mut filter);
  frame(vec![egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:false,modifiers:egui::Modifiers::NONE}],&mut filter);
  filter="099".into();let output=frame(vec![],&mut filter);
  assert!(output.shapes.iter().any(|s|matches!(&s.shape,egui::epaint::Shape::Text(t) if t.galley.job.text.contains("outside these filtered results"))));
  assert_eq!(selected.as_deref(),Some("id:002"));
 }
}
