//! Inert exact graph selection. Every reopen acquires fresh full-graph permission.
use serde::{Serialize,Deserialize};
use serde_json::Value;
use crate::{retained_science::{self,Scope},domain_graph,codec};
#[derive(Clone,Debug,PartialEq,Eq,Serialize)]
#[serde(rename_all="camelCase")]
pub struct SavedGraph{
 pub schema:String,pub scope:Scope,pub purpose:String,pub graph_digest:String,pub record_ref:String,pub record_digest:String,
 #[serde(skip_serializing_if="Option::is_none")]
 pub review:Option<GraphReviewSelection>,
}
#[derive(Clone,Debug,PartialEq,Eq,Serialize,Deserialize)]
#[serde(deny_unknown_fields,rename_all="camelCase")]
pub struct GraphReviewSelection{pub schema:String,pub effective_at:String}
// Preserve absent versus explicit null while retaining Serde's duplicate-field
// checks on the original struct and nested scope/review profiles.
#[derive(Default)]
struct ReviewField(Option<Option<GraphReviewSelection>>);
impl<'de> Deserialize<'de> for ReviewField{
 fn deserialize<D:serde::Deserializer<'de>>(deserializer:D)->Result<Self,D::Error>{
  Ok(Self(Some(Option::<GraphReviewSelection>::deserialize(deserializer)?)))
 }
}
impl<'de> Deserialize<'de> for SavedGraph{
 fn deserialize<D:serde::Deserializer<'de>>(deserializer:D)->Result<Self,D::Error>{
  #[derive(Deserialize)]
  #[serde(deny_unknown_fields,rename_all="camelCase")]
  struct Raw{
   schema:String,scope:Scope,purpose:String,graph_digest:String,record_ref:String,record_digest:String,
   #[serde(default)]review:ReviewField,
  }
  let raw=Raw::deserialize(deserializer)?;
  let review=match(raw.schema.as_str(),raw.review.0){
   ("wls.saved-graph-selection.v1",None)=>None,
   ("wls.saved-graph-selection.v2",Some(Some(value)))=>Some(value),
   _=>return Err(serde::de::Error::custom("saved_graph_selection")),
  };
  Ok(Self{schema:raw.schema,scope:raw.scope,purpose:raw.purpose,graph_digest:raw.graph_digest,
   record_ref:raw.record_ref,record_digest:raw.record_digest,review})
 }
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn shared_saved_review_time_cases_and_duplicate_fields(){
  let corpus=codec::parse(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/saved-review-time-cases.json")).unwrap();
  let review=GraphReviewSelection{schema:"wls.original-review-time.v1".into(),effective_at:"2026-10-19T08:00:00.125-04:00".into()};
  let scope:Scope=serde_json::from_value(corpus["scope"].clone()).unwrap();
  let original=SavedGraph::pin_with_review(&scope,&corpus["graph"],&corpus["detail"],Some(review)).unwrap();
  let legacy=SavedGraph::pin(&scope,&corpus["graph"],&corpus["detail"]).unwrap();
  assert_eq!(original.graph_digest,legacy.graph_digest);assert_eq!(original.record_digest,legacy.record_digest);
  for c in cases.as_array().unwrap(){
   let mut roots=corpus.clone();roots["saved"]=serde_json::to_value(if c["base"]=="v1"{&legacy}else{&original}).unwrap();
   for patch in c["patches"].as_array().unwrap(){
    let path=patch["path"].as_array().unwrap();let mut v=&mut roots[patch["target"].as_str().unwrap()];
    for key in &path[..path.len()-1]{let k=key.as_str().unwrap();v=if v.is_array(){&mut v[k.parse::<usize>().unwrap()]}else{&mut v[k]};}
    let key=path.last().unwrap().as_str().unwrap();
    if patch["remove"]==true{v.as_object_mut().unwrap().remove(key);}
    else if v.is_array(){v[key.parse::<usize>().unwrap()]=patch["value"].clone();}else{v[key]=patch["value"].clone();}
   }
   for value in [roots.clone(),codec::parse(&serde_json::to_string(&roots).unwrap()).unwrap()]{
    let scope:Scope=serde_json::from_value(value["scope"].clone()).unwrap();
    let parsed=serde_json::from_value::<SavedGraph>(value["saved"].clone()).map_err(|e|e.to_string())
     .and_then(|s|{s.validate(&scope.product,&scope.cutoff)?;Ok(s)});
    assert_eq!(parsed.is_ok(),c["valid"]==true,"{} validate",c["id"]);
    let restored=parsed.and_then(|s|s.verify(&scope,&value["graph"],&value["detail"]));
    assert_eq!(restored.is_ok(),c["restore"]==true,"{} restore",c["id"]);
   }
  }
  let wire=serde_json::to_string(&original).unwrap();
  for field in ["review","schema","effectiveAt","graphDigest"]{
   let duplicate=wire.replacen(&format!("\"{field}\":"),&format!("\"{field}\":null,\"{field}\":"),1);
   assert!(serde_json::from_str::<SavedGraph>(&duplicate).is_err(),"{field}");
   assert!(codec::parse(&duplicate).is_err(),"{field}");
  }
 }
 #[test]fn shared_saved_graph_contract_cases(){
  let corpus=codec::parse(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/saved-graph-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let scope:Scope=serde_json::from_value(corpus["scope"].clone()).unwrap();
   let saved=SavedGraph::pin(&scope,&corpus["graph"],&corpus["detail"]).unwrap();
   let mut roots=serde_json::json!({"scope":scope,"graph":corpus["graph"],"detail":corpus["detail"],"saved":saved});
   for patch in c["patches"].as_array().unwrap(){
    let path=patch["path"].as_array().unwrap();let mut v=&mut roots[patch["target"].as_str().unwrap()];
    for k in &path[..path.len()-1]{v=if let Some(i)=k.as_u64(){&mut v[i as usize]}else{&mut v[k.as_str().unwrap()]};}
    let last=path.last().unwrap();if let Some(i)=last.as_u64(){v[i as usize]=patch["value"].clone();}else{v[last.as_str().unwrap()]=patch["value"].clone();}
   }
   for value in [roots.clone(),codec::parse(&serde_json::to_string(&roots).unwrap()).unwrap()]{
    let scope:Scope=serde_json::from_value(value["scope"].clone()).unwrap();
    let parsed=serde_json::from_value::<SavedGraph>(value["saved"].clone()).map_err(|e|e.to_string())
     .and_then(|s|{s.validate(&scope.product,&scope.cutoff)?;Ok(s)});
    assert_eq!(parsed.is_ok(),c["valid"]==true,"{} validate",c["id"]);
    let restored=parsed.and_then(|s|s.verify(&scope,&value["graph"],&value["detail"]));
    assert_eq!(restored.is_ok(),c["restore"]==true,"{} restore",c["id"]);
   }
  }
 }
}
fn text(s:&str)->bool{
 let blank=s.chars().all(|c|matches!(c,'\u{0009}'..='\u{000d}'|'\u{0020}'|'\u{00a0}'|'\u{1680}'|'\u{2000}'..='\u{200a}'|'\u{2028}'|'\u{2029}'|'\u{202f}'|'\u{205f}'|'\u{3000}'|'\u{feff}'));
 !blank&&s.len()<=256&&!s.contains('\0')
}
fn sha(s:&str)->bool{s.strip_prefix("sha256:").is_some_and(|v|v.len()==64&&v.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)))}
impl SavedGraph{
 pub fn validate(&self,product:&str,cutoff:&str)->Result<(),String>{
  if serde_json::to_vec(self).map_err(|_|"saved_graph_selection")?.len()>2048
   ||!matches!(self.schema.as_str(),"wls.saved-graph-selection.v1"|"wls.saved-graph-selection.v2")
   ||(self.schema=="wls.saved-graph-selection.v2")!=self.review.is_some()||!matches!(product,"materials"|"corridor"|"procurement")
   ||self.scope.product!=product||self.scope.cutoff!=cutoff||!text(&self.scope.projection_ref)
   ||!text(&self.purpose)||!text(&self.record_ref)||!sha(&self.graph_digest)||!sha(&self.record_digest)
   ||retained_science::instant(&Value::String(self.scope.input_cutoff.clone()),false)?
    >retained_science::instant(&Value::String(self.scope.cutoff.clone()),false)?{return Err("saved_graph_selection".into());}
  if let Some(review)=&self.review{
   if review.schema!="wls.original-review-time.v1"{return Err("saved_graph_selection".into());}
   retained_science::instant(&Value::String(review.effective_at.clone()),false)?;
  }Ok(())
 }
 pub fn pin(scope:&Scope,graph:&Value,detail:&Value)->Result<Self,String>{
  Self::pin_with_review(scope,graph,detail,None)
 }
 pub fn pin_with_review(scope:&Scope,graph:&Value,detail:&Value,review:Option<GraphReviewSelection>)->Result<Self,String>{
  let g=domain_graph::validate(graph.clone(),scope)?;
  let reference=detail["record"]["id"].as_str().ok_or("saved_graph_selection")?;
  let d=domain_graph::record(detail.clone(),scope,&g,reference)?;
  if let Some(r)=&review{crate::review_time::at(&g,scope,&r.effective_at)?;}
  let saved=Self{schema:if review.is_some(){"wls.saved-graph-selection.v2"}else{"wls.saved-graph-selection.v1"}.into(),
   scope:scope.clone(),purpose:g["purpose"].as_str().unwrap().into(),review,
   graph_digest:codec::digest(&g)?,record_ref:reference.into(),record_digest:d["record"]["digest"].as_str().unwrap().into()};
  saved.validate(&scope.product,&scope.cutoff)?;Ok(saved)
 }
 pub fn verify(&self,scope:&Scope,graph:&Value,detail:&Value)->Result<(),String>{
  self.validate(&scope.product,&scope.cutoff)?;
  if self!=&Self::pin_with_review(scope,graph,detail,self.review.clone())?{return Err("saved_graph_selection".into());}Ok(())
 }
}
