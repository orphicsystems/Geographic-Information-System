//! Original retained product values; drawing never computes analytical results.
use serde_json::Value;
use crate::{retained_science::{Scope,instant},view::text};
fn bad<T>()->Result<T,String>{Err("product_analysis_contract".into())}
fn string(v:&Value,max:usize,empty:bool)->Result<&str,String>{
 v.as_str().filter(|s|(empty||!s.trim().is_empty())&&s.len()<=max&&!s.contains('\0'))
  .ok_or("product_analysis_contract".into())
}
fn exact(v:&Value,keys:&[&str])->Result<(),String>{
 if !v.as_object().is_some_and(|o|o.len()==keys.len()&&keys.iter().all(|k|o.contains_key(*k))){return bad();}Ok(())
}
fn array(v:&Value,max:usize)->Result<&Vec<Value>,String>{
 v.as_array().filter(|a|a.len()<=max).ok_or("product_analysis_contract".into())
}
fn strings(v:&Value,max:usize,unique:bool)->Result<(),String>{
 let mut seen=std::collections::BTreeSet::new();
 for x in array(v,max)?{let s=string(x,256,false)?;if unique&&!seen.insert(s){return bad();}}Ok(())
}
fn rational(v:&Value,unit:bool)->Result<(&str,&str),String>{
 let s=string(v,256,false)?;let(n,d)=s.split_once('/').unwrap_or((s,"1"));
 let digits=|x:&str|!x.is_empty()&&x.bytes().all(|b|b.is_ascii_digit())&&(x.len()==1||!x.starts_with('0'));
 if !digits(n)||!digits(d)||d=="0"||unit&&(n.len()>d.len()||n.len()==d.len()&&n>d){return bad();}Ok((n,d))
}
pub fn share_bar(v:&Value)->Result<Option<f32>,String>{
 if v.is_null(){return Ok(None);}let(n,d)=rational(v,true)?;
 if n.len()>15||d.len()>15{return Ok(None);}
 Ok(Some((n.parse::<f64>().map_err(|_|"product_analysis_contract")?
  /d.parse::<f64>().map_err(|_|"product_analysis_contract")?)as f32))
}
fn support(v:&Value)->Result<(),String>{
 for s in array(v,32)?{if !s.is_object(){return bad();}string(&s["exactText"],16384,true)?;}Ok(())
}
fn version(v:&Value,cutoff:&str,id:&[Value])->Result<(),String>{
 if !v.is_object(){return bad();}string(&v["id"],256,false)?;string(&v["status"],256,false)?;
 if !v["supersedes"].is_null(){string(&v["supersedes"],256,false)?;}
 if !v["specification"].is_null(){string(&v["specification"],16384,true)?;}
 if !v["deadline"].is_null(){instant(&v["deadline"],false)?;}
 // Required nullable keys must be present; absence must not become null.
 for k in ["supersedes","specification","deadline","providerId","procedureId","lotId"]{
  if v.get(k).is_none(){return bad();}
 }
 for k in ["providerId","procedureId","lotId"]{if !v[k].is_null(){string(&v[k],256,true)?;}}
 strings(&v["capabilities"],64,false)?;support(&v["support"])?;
 if instant(&v["availableAt"],false)?>instant(&Value::String(cutoff.into()),false)?
  ||v["providerId"]!=id[0]||v["procedureId"].as_str().unwrap_or("")!=id[1].as_str().unwrap_or("")
  ||v["lotId"].as_str().unwrap_or("")!=id[2].as_str().unwrap_or(""){return bad();}Ok(())
}
fn hex(v:&Value,prefix:&str)->bool{
 v.as_str().and_then(|s|s.strip_prefix(prefix)).is_some_and(|s|s.len()==32
  &&s.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)))
}
pub fn validate(v:Value,s:&Scope)->Result<Value,String>{
 crate::codec::parse(&serde_json::to_string(&v).map_err(|_|"product_analysis_contract")?)?;
 exact(&v,&["schema","product","projectionRef","cutoff","inputCutoff","executionRef","resultRef","payload","coverage","physicalAcceptance"])?;
 if v["schema"]!="wls.analysis-context.v1"||v["product"]!=s.product||v["projectionRef"]!=s.projection_ref
  ||v["cutoff"]!=s.cutoff||v["inputCutoff"]!=s.input_cutoff
  ||!matches!(s.product.as_str(),"materials"|"corridor"|"procurement")||v["physicalAcceptance"]!="not-established"
  ||instant(&v["inputCutoff"],false)?>instant(&v["cutoff"],false)?
  ||!hex(&v["executionRef"],"wls:ncp:execution-")||!hex(&v["resultRef"],"result-"){return bad();}
 string(&v["projectionRef"],256,false)?;string(&v["coverage"]["state"],256,false)?;
 string(&v["coverage"]["reason"],4096,false)?;
 let p=&v["payload"];if !p.is_object(){return bad();}
 match s.product.as_str(){
  "materials"=>{
   exact(p,&["schema","material","classification","period","unit","observedTotal","coverage","denominator",
    "regions","hhi","unresolved","inputRefs","limitations"])?;
   if p["schema"]!="wls.material-exposure.v1"||p["denominator"]!="sum of unsuppressed selected regional values"
    ||!matches!(p["coverage"].as_str(),Some("partial"|"unavailable"|"observed-selected-scope")){return bad();}
   for k in ["material","classification","period","unit"]{string(&p[k],256,false)?;}
   if !p["observedTotal"].is_null(){rational(&p["observedTotal"],false)?;}
   if !p["hhi"].is_null(){rational(&p["hhi"],true)?;}
   let regions=array(&p["regions"],256)?;let mut seen=std::collections::BTreeSet::new();
   for r in regions{
    exact(r,&["region","value","share"])?;let region=string(&r["region"],256,false)?;
    rational(&r["value"],false)?;if !r["share"].is_null(){rational(&r["share"],true)?;}
    if !seen.insert(region){return bad();}
   }
   strings(&p["inputRefs"],2048,true)?;strings(&p["unresolved"],2048,true)?;
   if p["unresolved"].as_array().unwrap().iter().any(|r|!p["inputRefs"].as_array().unwrap().contains(r)){return bad();}
   if regions.is_empty()&&(!p["observedTotal"].is_null()||!p["hhi"].is_null()||p["coverage"]!="unavailable")
    ||!regions.is_empty()&&(p["observedTotal"].is_null()||p["coverage"]=="unavailable")
    ||p["observedTotal"]=="0"&&(!p["hhi"].is_null()||regions.iter().any(|r|!r["share"].is_null()))
    ||!p["observedTotal"].is_null()&&p["observedTotal"]!="0"&&(p["hhi"].is_null()||regions.iter().any(|r|r["share"].is_null())){return bad();}
   for x in array(&p["limitations"],16)?{string(x,4096,false)?;}
  }
  "procurement"=>{
   exact(p,&["schema","cutoff","opportunities"])?;
   if p["schema"]!="wls.procurement-revisions.v1"||p["cutoff"]!=s.input_cutoff{return bad();}
   let mut identities=std::collections::BTreeSet::new();let mut refs=std::collections::BTreeSet::new();let mut count=0;
   for o in array(&p["opportunities"],256)?{
    let unresolved=matches!(o["status"].as_str(),Some("revision-gap"|"revision-conflict"));
    exact(o,if unresolved{&["identity","status","actionable","versions","diff"]}
     else{&["identity","status","actionable","versions","diff","matchedCapabilities","limitations"]})?;
    let id=array(&o["identity"],3)?;if id.len()!=3{return bad();}
    if !id[0].is_null(){string(&id[0],256,true)?;}string(&id[1],256,true)?;string(&id[2],256,true)?;
    if !identities.insert(o["identity"].to_string()){return bad();}
    string(&o["status"],256,false)?;
    if !o["actionable"].is_boolean()||unresolved&&o["actionable"]!=false{return bad();}
    let versions=array(&o["versions"],2048)?;count+=versions.len();if versions.is_empty()||count>2048{return bad();}
    for row in versions{version(row,&s.input_cutoff,id)?;if !refs.insert(text(row,"id")){return bad();}}
    let diffs=array(&o["diff"],3)?;let mut fields=std::collections::BTreeSet::new();
    if unresolved&&!diffs.is_empty(){return bad();}
    for d in diffs{
     exact(d,&["field","old","new","oldSupport","newSupport"])?;
     if !matches!(d["field"].as_str(),Some("specification"|"deadline"|"status"))||!fields.insert(text(d,"field")){return bad();}
     for k in ["old","new"]{if !d[k].is_null(){string(&d[k],16384,true)?;}}
     support(&d["oldSupport"])?;support(&d["newSupport"])?;
    }
    if !unresolved{strings(&o["matchedCapabilities"],64,false)?;for x in array(&o["limitations"],16)?{string(x,4096,false)?;}}
   }
  }
  _=>{
   if p["schema"]!="wls.corridor-evidence.v1"||p["cutoff"]!=s.input_cutoff{return bad();}
   array(&p["events"],2048)?;strings(&p["applicableRefs"],2048,true)?;strings(&p["possibleMatchRefs"],2048,true)?;
   for x in array(&p["limitations"],16)?{string(x,4096,false)?;}
  }
 }Ok(v)
}
pub fn material_selection(p:&Value,region:&str,rows:&[Value])->Vec<String>{
 rows.iter().filter(|r|p["inputRefs"].as_array().is_some_and(|a|a.contains(&r["id"]))&&r["region"]==region
  &&["material","classification","period","unit"].iter().all(|k|r[k]==p[k]))
  .map(|r|text(r,"id").to_owned()).collect()
}
#[cfg(test)]
mod tests{
 use super::*;
 fn corpus()->Value{crate::codec::parse(include_str!("../../../contracts/golden-vectors/product-analysis-corpus.json")).unwrap()}
 #[test]fn shared_product_display_vectors(){
  let cases:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/product-analysis-cases.json")).unwrap();
  for c in cases.as_array().unwrap(){
   let mut roots=corpus()[text(c,"kind")].clone();
   for p in c["patches"].as_array().unwrap(){
    let path=p["path"].as_array().unwrap();let mut target=&mut roots[text(p,"target")];
    for k in &path[..path.len()-1]{target=if let Some(i)=k.as_u64(){&mut target[i as usize]}else{&mut target[k.as_str().unwrap()]};}
    let k=path.last().unwrap();if let Some(i)=k.as_u64(){target[i as usize]=p["value"].clone();}else{target[k.as_str().unwrap()]=p["value"].clone();}
   }
   let s=&roots["scope"];let scope=Scope{product:text(s,"product").into(),projection_ref:text(s,"projectionRef").into(),
    cutoff:text(s,"cutoff").into(),input_cutoff:text(s,"inputCutoff").into()};
   assert_eq!(validate(roots["value"].clone(),&scope).is_ok(),c["accept"]==true,"{}",text(c,"id"));
  }
 }
 #[test]fn approximate_bar_and_exact_page_selection(){
  assert_eq!(share_bar(&Value::String("0".into())).unwrap(),Some(0.0));
  assert_eq!(share_bar(&Value::String("2/3".into())).unwrap(),Some((2.0/3.0)as f32));
  assert_eq!(share_bar(&Value::Null).unwrap(),None);
  assert_eq!(share_bar(&Value::String("12345678901234567/23456789012345678".into())).unwrap(),None);
  let c=corpus();let p=&c["materials"]["value"]["payload"];let rows=c["materials"]["projection"]["rows"].as_array().unwrap();
  let first=rows.iter().find(|r|r["region"]=="comtrade:partner:1").unwrap();
  assert_eq!(material_selection(p,"comtrade:partner:1",rows),vec![text(first,"id")]);
  assert!(material_selection(p,"comtrade:partner:1",&[]).is_empty());
  let mut other=first.clone();other["id"]=Value::String("unrelated:same-name".into());
  assert!(material_selection(p,"comtrade:partner:1",&[other]).is_empty());
  assert_eq!(p["observedTotal"],"90");assert_eq!(p["hhi"],"5/9");
 }
}
