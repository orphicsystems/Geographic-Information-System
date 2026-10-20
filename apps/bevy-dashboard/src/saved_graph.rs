//! Inert exact graph selection. Every reopen acquires fresh full-graph permission.
use serde::{Serialize,Deserialize};
use serde_json::Value;
use crate::{retained_science::{self,Scope},domain_graph,codec};
#[derive(Clone,Debug,PartialEq,Eq,Serialize,Deserialize)]
#[serde(deny_unknown_fields,rename_all="camelCase")]
pub struct SavedGraph{
 pub schema:String,pub scope:Scope,pub purpose:String,pub graph_digest:String,pub record_ref:String,pub record_digest:String,
}
#[cfg(test)]mod tests{
 use super::*;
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
   ||self.schema!="wls.saved-graph-selection.v1"||!matches!(product,"materials"|"corridor"|"procurement")
   ||self.scope.product!=product||self.scope.cutoff!=cutoff||!text(&self.scope.projection_ref)
   ||!text(&self.purpose)||!text(&self.record_ref)||!sha(&self.graph_digest)||!sha(&self.record_digest)
   ||retained_science::instant(&Value::String(self.scope.input_cutoff.clone()),false)?
    >retained_science::instant(&Value::String(self.scope.cutoff.clone()),false)?{return Err("saved_graph_selection".into());}
  Ok(())
 }
 pub fn pin(scope:&Scope,graph:&Value,detail:&Value)->Result<Self,String>{
  let g=domain_graph::validate(graph.clone(),scope)?;
  let reference=detail["record"]["id"].as_str().ok_or("saved_graph_selection")?;
  let d=domain_graph::record(detail.clone(),scope,&g,reference)?;
  let saved=Self{schema:"wls.saved-graph-selection.v1".into(),scope:scope.clone(),purpose:g["purpose"].as_str().unwrap().into(),
   graph_digest:codec::digest(&g)?,record_ref:reference.into(),record_digest:d["record"]["digest"].as_str().unwrap().into()};
  saved.validate(&scope.product,&scope.cutoff)?;Ok(saved)
 }
 pub fn verify(&self,scope:&Scope,graph:&Value,detail:&Value)->Result<(),String>{
  self.validate(&scope.product,&scope.cutoff)?;
  if self!=&Self::pin(scope,graph,detail)?{return Err("saved_graph_selection".into());}Ok(())
 }
}
