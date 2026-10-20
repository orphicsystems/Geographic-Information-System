//! Inert exact scientific selection. Reopening must acquire fresh scoped permission.
use serde::{Serialize,Deserialize};
use serde_json::Value;
use crate::retained_science::{self,Scope};
#[derive(Clone,Debug,PartialEq,Eq,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SavedScientific{
 pub schema:String,pub scope:Scope,pub purpose:String,pub entry:Value,
}
fn text(s:&str)->bool{!s.trim().is_empty()&&s.len()<=256&&!s.contains('\0')}
impl SavedScientific{
 pub fn validate(&self,product:&str,cutoff:&str)->Result<(),String>{
  let raw=serde_json::to_string(self).map_err(|_|"saved_scientific_selection")?;
  if raw.len()>8192{return Err("saved_scientific_selection".into());}
  crate::codec::parse(&raw)?;
  if self.schema!="wls.saved-scientific-selection.v1"||!matches!(product,"materials"|"corridor"|"procurement")
   ||self.scope.product!=product||self.scope.cutoff!=cutoff||!text(&self.scope.projection_ref)||!text(&self.purpose)
   ||retained_science::instant(&Value::String(self.scope.input_cutoff.clone()),false)?
    >retained_science::instant(&Value::String(self.scope.cutoff.clone()),false)?{
   return Err("saved_scientific_selection".into());
  }
  retained_science::summary(&self.entry,cutoff,false)
 }
 pub fn pin(scope:&Scope,history:&Value,detail:&Value)->Result<Self,String>{
  let h=retained_science::validate_history(history.clone(),scope)?;
  let selected=detail["entry"]["occurrenceRef"].as_str().ok_or("saved_scientific_selection")?;
  retained_science::validate_detail(detail.clone(),scope,&h,selected)?;
  let entry=h["entries"].as_array().and_then(|a|a.iter().find(|e|e["occurrenceRef"]==selected))
   .ok_or("saved_scientific_selection")?.clone();
  let saved=Self{schema:"wls.saved-scientific-selection.v1".into(),scope:scope.clone(),
   purpose:h["purpose"].as_str().ok_or("saved_scientific_selection")?.into(),entry};
  saved.validate(&scope.product,&scope.cutoff)?;Ok(saved)
 }
 pub fn verify(&self,scope:&Scope,history:&Value,detail:&Value)->Result<(),String>{
  self.validate(&scope.product,&scope.cutoff)?;
  if &Self::pin(scope,history,detail)?!=self{return Err("saved_scientific_selection".into());}Ok(())
 }
 pub fn reference(&self)->&str{self.entry["occurrenceRef"].as_str().unwrap_or("")}
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn shared_saved_selection_vectors(){
  let corpus=crate::codec::parse(include_str!("../../../contracts/golden-vectors/scientific-display-corpus.json")).unwrap();
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/saved-scientific-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let scope:Scope=serde_json::from_value(corpus["scope"].clone()).unwrap();
   let index=c["index"].as_u64().unwrap()as usize;
   let history=corpus["history"].clone();let detail=corpus["details"][index].clone();
   let saved=SavedScientific::pin(&scope,&history,&detail).unwrap();
   let mut roots=serde_json::json!({"scope":scope,"history":history,"detail":detail,"saved":saved});
   for p in c["patches"].as_array().unwrap(){
    let path=p["path"].as_array().unwrap();let mut v=&mut roots[p["target"].as_str().unwrap()];
    for k in &path[..path.len()-1]{v=if let Some(i)=k.as_u64(){&mut v[i as usize]}else{&mut v[k.as_str().unwrap()]};}
    let k=path.last().unwrap();if let Some(i)=k.as_u64(){v[i as usize]=p["value"].clone();}else{v[k.as_str().unwrap()]=p["value"].clone();}
   }
   let scope:Scope=serde_json::from_value(roots["scope"].clone()).unwrap();
   let parsed=serde_json::from_value::<SavedScientific>(roots["saved"].clone()).map_err(|e|e.to_string())
    .and_then(|s|{s.validate(&scope.product,&scope.cutoff)?;Ok(s)});
   assert_eq!(parsed.is_ok(),c["valid"]==true,"{} validation",c["id"]);
   let restored=parsed.and_then(|s|s.verify(&scope,&roots["history"],&roots["detail"]));
   assert_eq!(restored.is_ok(),c["restore"]==true,"{} restore",c["id"]);
  }
 }
}
