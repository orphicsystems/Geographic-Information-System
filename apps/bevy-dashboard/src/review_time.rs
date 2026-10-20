//! Original pinned review testimony; no physical adjudication.
use serde_json::{Value,json};
use std::collections::{BTreeMap,BTreeSet};
use crate::{domain_graph,retained_science::{Scope,instant}};
pub fn at(graph:&Value,scope:&Scope,effective_at:&str)->Result<Value,String>{
 let g=domain_graph::validate(graph.clone(),scope)?;
 let time=instant(&Value::String(effective_at.into()),false)?;
 let history=g["reviewHistory"].as_array().unwrap();
 let by_id:BTreeMap<&str,&Value>=history.iter().map(|r|(r["id"].as_str().unwrap(),r)).collect();
 let mut grouped:BTreeMap<&str,Vec<&Value>>=BTreeMap::new();
 for r in history{grouped.entry(r["scopeKey"].as_str().unwrap()).or_default().push(r);}
 let mut scopes=Vec::new();
 for(key,reviews)in grouped{
  let mut eligible=Vec::new();
  for r in &reviews{
   if instant(&r["effectiveFrom"],false)?<=time&&(r["effectiveTo"].is_null()||time<instant(&r["effectiveTo"],false)?){eligible.push(*r);}
  }
  let superseded:BTreeSet<&str>=eligible.iter().flat_map(|r|r["supersedesRefs"].as_array().unwrap().iter().map(|v|v.as_str().unwrap())).collect();
  let heads:BTreeSet<&str>=eligible.iter().filter_map(|r|{
   let id=r["id"].as_str().unwrap();if superseded.contains(id){None}else{Some(id)}
  }).collect();
  let omitted:BTreeSet<&str>=reviews.iter().flat_map(|r|r["supersedesRefs"].as_array().unwrap().iter().map(|v|v.as_str().unwrap()))
   .filter(|id|!by_id.contains_key(id)).collect();
  let status=if heads.len()>1{"conflicting-pinned-reviews".to_owned()}else if heads.is_empty(){"no-effective-pinned-review".into()}
   else{format!("{}-testimony",by_id[heads.first().unwrap()]["status"].as_str().unwrap())};
  let pinned:BTreeSet<&str>=reviews.iter().map(|r|r["id"].as_str().unwrap()).collect();
  let eligible_ids:BTreeSet<&str>=eligible.iter().map(|r|r["id"].as_str().unwrap()).collect();
  scopes.push(json!({"scopeKey":key,"pinnedRefs":pinned,"eligibleRefs":eligible_ids,"headRefs":heads,"omittedPredecessorRefs":omitted,"status":status}));
 }
 let mut relations=Vec::new();
 for e in g["relations"].as_array().unwrap(){
  let keys:BTreeSet<&str>=e["reviewRefs"].as_array().unwrap().iter().map(|id|by_id[id.as_str().unwrap()]["scopeKey"].as_str().unwrap()).collect();
  let rows:Vec<Value>=keys.iter().map(|key|{
   let group=scopes.iter().find(|s|s["scopeKey"].as_str()==Some(key)).unwrap();
   let heads=group["headRefs"].as_array().unwrap();
   let status=if heads.len()==1&&!by_id[heads[0].as_str().unwrap()]["relationRefs"].as_array().unwrap().contains(&e["id"]){"active-scope-head-for-another-relation"}
    else{group["status"].as_str().unwrap()};
   json!({"scopeKey":key,"status":status})
  }).collect();
  relations.push(json!({"relationRef":e["id"],"scopes":rows}));
 }
 let result=json!({"schema":"wls.original-review-time.v1","scope":scope,"purpose":g["purpose"],"effectiveAt":effective_at,
  "coverage":"owner-pinned-review-roots","physicalTruthAttested":false,"scopes":scopes,"relations":relations});
 crate::codec::parse(&serde_json::to_string(&result).map_err(|_|"review_time_contract")?)?;Ok(result)
}
fn label(status:&str)->&str{match status{
 "no-effective-pinned-review"=>"No pinned review is effective at this time.",
 "accepted-testimony"=>"One original accepted review remains after explicit supersession.",
 "rejected-testimony"=>"One original rejected review remains after explicit supersession.",
 "conflicting-pinned-reviews"=>"Conflicting pinned reviews remain; no single review is selected.",
 "active-scope-head-for-another-relation"=>"The current pinned review for this scope refers to another relationship.",
 _=>"Review state unavailable.",
}}
pub fn draw(ui:&mut bevy_egui::egui::Ui,g:&Value,review:&crate::saved_graph::GraphReviewSelection,selected:Option<&str>)->Option<String>{
 use crate::view::text;
 let scope=Scope{product:text(g,"product").into(),projection_ref:text(g,"projectionRef").into(),
  cutoff:text(g,"cutoff").into(),input_cutoff:text(g,"inputCutoff").into()};
 let slice=if review.schema=="wls.original-review-time.v1"{at(g,&scope,&review.effective_at)}else{Err("review_time_profile".into())};
 let slice=match slice{Ok(v)=>v,Err(e)=>{ui.label(format!("Review time unavailable: {e}"));return None;}};
 ui.strong(format!("Review testimony effective at: {} · Availability cutoff: {}",review.effective_at,scope.cutoff));
 ui.small("Only owner-pinned review roots are inspected. Missing history remains unknown. Review testimony does not establish a physical relationship, source independence or complete adjudication.");
 let mut selection=None;
 let mut link=|ui:&mut bevy_egui::egui::Ui,id:&str,title:String|{
  if ui.push_id(("review-time",id,&title),|ui|ui.selectable_label(selected==Some(id),title.as_str())).inner.clicked(){selection=Some(id.into());}
 };
 for r in slice["relations"].as_array().unwrap(){
  ui.separator();let reference=r["relationRef"].as_str().unwrap();
  link(ui,reference,format!("Inspect original relationship {reference}"));
  let scopes=r["scopes"].as_array().unwrap();
  if scopes.is_empty(){ui.label("No pinned review is associated with this relationship.");}
  for s in scopes{ui.label(format!("{} · {}",text(s,"scopeKey"),label(text(s,"status"))));}
 }
 for s in slice["scopes"].as_array().unwrap(){
  ui.separator();ui.strong(format!("Original review scope: {}",text(s,"scopeKey")));ui.label(label(text(s,"status")));
  ui.label(format!("Pinned reviews: {} · Effective at this time: {} · Remaining after explicit supersession: {}",
   s["pinnedRefs"].as_array().unwrap().len(),s["eligibleRefs"].as_array().unwrap().len(),s["headRefs"].as_array().unwrap().len()));
  for id in s["headRefs"].as_array().unwrap(){
   let r=g["reviewHistory"].as_array().unwrap().iter().find(|r|r["id"]==*id).unwrap();
   link(ui,id.as_str().unwrap(),format!("Inspect original {} review by {}",text(r,"status"),text(r,"authority")));
   ui.label(format!("{} · Authored: {} · Effective: {} to {}",text(r,"reason"),text(r,"authoredAt"),text(r,"effectiveFrom"),
    r["effectiveTo"].as_str().unwrap_or("no declared end")));
  }
  for id in s["omittedPredecessorRefs"].as_array().unwrap(){
   ui.small("Original predecessor outside the pinned review roots; its effective status was not evaluated.");
   link(ui,id.as_str().unwrap(),format!("Inspect original predecessor {}",id.as_str().unwrap()));
  }
 }selection
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn actual_review_widget_links_exact_head_and_relationship(){
  use bevy_egui::egui;
  let c:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let g=&c["graph"];let review=crate::saved_graph::GraphReviewSelection{schema:"wls.original-review-time.v1".into(),effective_at:"2026-10-19T08:00:00-04:00".into()};
  let expected=g["reviewHistory"].as_array().unwrap().iter().find(|r|r["status"]=="rejected").unwrap()["id"].as_str().unwrap();
  let ctx=egui::Context::default();let mut selected=None;
  let mut frame=|events|ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1440.0,1600.0))),events,..Default::default()},
   |ctx|{egui::CentralPanel::default().show(ctx,|ui|{if let Some(id)=draw(ui,g,&review,selected.as_deref()){selected=Some(id);}});});
  frame(vec![]);let output=frame(vec![]);
  let target=output.shapes.iter().find_map(|s|match &s.shape{egui::epaint::Shape::Text(t)if t.galley.job.text.starts_with("Inspect original rejected review by ")=>Some(t),_=>None}).unwrap();
  let pos=target.pos+egui::vec2(12.0,6.0);
  frame(vec![egui::Event::PointerMoved(pos),egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:true,modifiers:egui::Modifiers::NONE}]);
  frame(vec![egui::Event::PointerButton{pos,button:egui::PointerButton::Primary,pressed:false,modifiers:egui::Modifiers::NONE}]);
  assert_eq!(selected.as_deref(),Some(expected));
 }
 #[test]fn shared_review_time_cases_preserve_original_graph_and_scoped_testimony(){
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/review-time-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let mut roots=corpus.clone();
   for patch in c["patches"].as_array().unwrap(){
    let path=patch["path"].as_array().unwrap();let mut target=&mut roots[patch["target"].as_str().unwrap()];
    for key in &path[..path.len()-1]{target=if let Some(i)=key.as_u64(){&mut target[i as usize]}else{&mut target[key.as_str().unwrap()]};}
    let key=path.last().unwrap();
    if let Some(i)=key.as_u64(){target[i as usize]=patch["value"].clone();}else{target[key.as_str().unwrap()]=patch["value"].clone();}
   }
   for value in [roots.clone(),crate::codec::parse(&serde_json::to_string(&roots).unwrap()).unwrap()]{
    let original=value.clone();let scope=serde_json::from_value(value["scope"].clone()).unwrap();
    let result=c["effectiveAt"].as_str().ok_or("review_time_contract".into()).and_then(|time|at(&value["graph"],&scope,time));
    assert_eq!(result.is_ok(),c["accept"]==true,"{}",c["id"]);
    if let Ok(result)=result{
     assert_eq!(json!({"scopes":result["scopes"],"relations":result["relations"]}),c["expected"],"{}",c["id"]);
     assert_eq!(result["schema"],"wls.original-review-time.v1");
     assert_eq!(result["scope"],value["scope"]);assert_eq!(result["effectiveAt"],c["effectiveAt"]);
     assert_eq!(result["purpose"],value["graph"]["purpose"]);
     assert_eq!(result["coverage"],"owner-pinned-review-roots");assert_eq!(result["physicalTruthAttested"],false);
    }
    assert_eq!(value,original,"Original graph and testimony stay intact");
   }
  }
 }
}
