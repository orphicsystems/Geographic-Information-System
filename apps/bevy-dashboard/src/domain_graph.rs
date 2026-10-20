//! Closed retained graph display contract. Relationships are never inferred here.
use serde_json::{Value,json};
use sha2::{Digest,Sha256};
use std::collections::{BTreeMap,BTreeSet};
use crate::retained_science::{Scope,instant};
const DESCRIPTOR:[&str;7]=["id","kind","digest","availableAt","admittedAt","inputRefs","sourceId"];
const COMMON:[&str;9]=["schema","product","projectionRef","purpose","inputCutoff","cutoff","association","limitations","limits"];
fn bad<T>()->Result<T,String>{Err("domain_graph_contract".into())}
fn exact(v:&Value,keys:&[&str])->Result<(),String>{
 if !v.as_object().is_some_and(|o|o.len()==keys.len()&&keys.iter().all(|k|o.contains_key(*k))){return bad();}Ok(())
}
fn text(v:&Value,max:usize,empty:bool)->Result<&str,String>{
 v.as_str().filter(|s|(empty||!s.trim().is_empty())&&s.len()<=max&&!s.contains('\0')).ok_or("domain_graph_contract".into())
}
fn array(v:&Value,max:usize)->Result<&Vec<Value>,String>{
 v.as_array().filter(|a|a.len()<=max).ok_or("domain_graph_contract".into())
}
fn refs(v:&Value,max:usize)->Result<Vec<&str>,String>{
 let mut seen=BTreeSet::new();let mut out=vec![];
 for x in array(v,max)?{let s=text(x,256,false)?;if !seen.insert(s){return bad();}out.push(s);}Ok(out)
}
fn interval(v:&Value,required:bool)->Result<(),String>{
 if v["effectiveFrom"].is_null(){if required||!v["effectiveTo"].is_null(){return bad();}}
 else{let from=instant(&v["effectiveFrom"],false)?;if !v["effectiveTo"].is_null()&&instant(&v["effectiveTo"],false)?<=from{return bad();}}Ok(())
}
fn descriptor(v:&Value,cutoff:&Value,extra:&[&str])->Result<(),String>{
 exact(v,&[DESCRIPTOR.as_slice(),extra].concat())?;
 text(&v["id"],256,false)?;text(&v["kind"],256,false)?;
 let hash=text(&v["digest"],256,false)?.strip_prefix("sha256:").ok_or("domain_graph_contract")?;
 if hash.len()!=64||!hash.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)){return bad();}
 for k in ["availableAt","admittedAt"]{if instant(&v[k],false)?>instant(cutoff,false)?{return bad();}}
 refs(&v["inputRefs"],128)?;if !v["sourceId"].is_null(){text(&v["sourceId"],256,false)?;}Ok(())
}
fn same(a:&Value,b:&Value)->Result<(),String>{
 if DESCRIPTOR.iter().any(|k|a[*k]!=b[*k]){return bad();}Ok(())
}
fn envelope(v:&Value,s:&Scope)->Result<(),String>{
 crate::codec::parse(&serde_json::to_string(v).map_err(|_|"domain_graph_contract")?)?;
 if v["product"]!=s.product||v["projectionRef"]!=s.projection_ref||v["cutoff"]!=s.cutoff||v["inputCutoff"]!=s.input_cutoff
  ||!matches!(s.product.as_str(),"materials"|"corridor"|"procurement")||v["association"]!="owner-configured"
  ||instant(&v["inputCutoff"],false)?>instant(&v["cutoff"],false)?{return bad();}
 text(&v["projectionRef"],256,false)?;text(&v["purpose"],256,false)?;
 for l in array(&v["limitations"],16)?{text(l,4096,false)?;}
 let limits=json!({"pins":16,"nodes":32,"relations":64,"reviews":32,"totalRoots":256,"pinBytes":65536,
  "readCalls":8192,"records":512,"inputBytes":16777216,"inventoryRows":10000,"outputBytes":1048576,
  "detailBytes":32768,"depth":32,"wallMs":8000,"concurrency":2});
 if !v["limits"].as_object().is_some_and(|o|o.len()==limits.as_object().unwrap().len())
  ||limits.as_object().unwrap().iter().any(|(k,n)|crate::codec::safe_u64(&v["limits"][k])!=n.as_u64()){return bad();}Ok(())
}
fn root<'a>(v:&'a Value,kind:&str,extra:&[&str],cutoff:&Value,records:&BTreeMap<&str,&Value>,roots:&mut BTreeSet<&'a str>)->Result<(),String>{
 descriptor(v,cutoff,extra)?;let id=text(&v["id"],256,false)?;
 same(v,records.get(id).ok_or("domain_graph_contract")?)?;
 if v["kind"]!=kind||!roots.insert(id){return bad();}Ok(())
}
pub fn validate(v:Value,s:&Scope)->Result<Value,String>{
 exact(&v,&[COMMON.as_slice(),&["timeMode","effectiveAt","activeAdjudication","nodes","relations","reviewHistory","records","dependencies"]].concat())?;
 envelope(&v,s)?;
 if v["schema"]!="wls.domain-graph.v1"||v["timeMode"]!="system-available-as-of"||!v["effectiveAt"].is_null()||v["activeAdjudication"]!="not-evaluated"{return bad();}
 let mut records=BTreeMap::new();
 for r in array(&v["records"],512)?{descriptor(r,&v["cutoff"],&[])?;if records.insert(text(&r["id"],256,false)?,r).is_some(){return bad();}}
 for r in records.values(){if refs(&r["inputRefs"],128)?.iter().any(|id|!records.contains_key(id)){return bad();}}
 let(mut roots,mut nodes,mut edges,mut reviews)=(BTreeSet::new(),BTreeMap::new(),BTreeMap::new(),BTreeMap::new());
 for n in array(&v["nodes"],32)?{
  root(n,"wls:retrieval-node",&["nodeType","text","effectiveFrom","effectiveTo"],&v["cutoff"],&records,&mut roots)?;
  text(&n["nodeType"],256,false)?;text(&n["text"],4096,false)?;interval(n,false)?;
  if refs(&n["inputRefs"],128)?.is_empty(){return bad();}nodes.insert(text(&n["id"],256,false)?,n);
 }
 for e in array(&v["relations"],64)?{
  root(e,"wls:retrieval-relation",&["sourceRef","targetRef","relationType","effectiveFrom","effectiveTo","inferenceBasis","reviewRefs"],&v["cutoff"],&records,&mut roots)?;
  for k in ["sourceRef","targetRef"]{let id=text(&e[k],256,false)?;if !nodes.contains_key(id)||!refs(&e["inputRefs"],128)?.contains(&id){return bad();}}
  text(&e["relationType"],256,false)?;interval(e,false)?;refs(&e["reviewRefs"],32)?;
  if e["inferenceBasis"]!="not-recorded"{return bad();}edges.insert(text(&e["id"],256,false)?,e);
 }
 for r in array(&v["reviewHistory"],32)?{
  root(r,"wls:review-decision",&["scopeKey","status","authority","reason","authoredAt","inputCutoff","effectiveFrom","effectiveTo","evidenceRefs","supersedesRefs","relationRefs","physicalTruthAttested"],&v["cutoff"],&records,&mut roots)?;
  text(&r["scopeKey"],256,false)?;text(&r["authority"],256,false)?;text(&r["reason"],4096,false)?;interval(r,true)?;
  let authored=instant(&r["authoredAt"],false)?;let cutoff=instant(&r["inputCutoff"],false)?;
  if !matches!(r["status"].as_str(),Some("accepted"|"rejected"))||r["physicalTruthAttested"]!=false
   ||authored!=instant(&r["availableAt"],false)?||authored!=instant(&r["admittedAt"],false)?||cutoff>authored{return bad();}
  let evidence=refs(&r["evidenceRefs"],32)?;let previous=refs(&r["supersedesRefs"],32)?;let linked=refs(&r["relationRefs"],64)?;
  if evidence.is_empty()||linked.is_empty()||refs(&r["inputRefs"],128)?!=[evidence.as_slice(),previous.as_slice()].concat(){return bad();}
  for id in evidence.iter().chain(previous.iter()){let row=records.get(id).ok_or("domain_graph_contract")?;
   if instant(&row["availableAt"],false)?>cutoff||instant(&row["admittedAt"],false)?>cutoff{return bad();}}
  let id=text(&r["id"],256,false)?;
  for edge_id in linked{let edge=edges.get(edge_id).ok_or("domain_graph_contract")?;
   if !evidence.contains(&edge_id)||!refs(&edge["reviewRefs"],32)?.contains(&id){return bad();}}
  reviews.insert(id,r);
 }
 for (id,e) in &edges{for review_id in refs(&e["reviewRefs"],32)?{
  if !refs(&reviews.get(review_id).ok_or("domain_graph_contract")?["relationRefs"],64)?.contains(id){return bad();}}}
 for r in reviews.values(){for id in refs(&r["supersedesRefs"],32)?{
  if records.get(id).ok_or("domain_graph_contract")?["kind"]!="wls:review-decision"
   ||reviews.get(id).is_some_and(|p|p["scopeKey"]!=r["scopeKey"]){return bad();}}}
 let mut dependencies:BTreeMap<&str,BTreeSet<&str>>=BTreeMap::new();
 for d in array(&v["dependencies"],8192)?{
  exact(d,&["from","to","role"])?;let from=text(&d["from"],256,false)?;let to=text(&d["to"],256,false)?;
  if d["role"]!="document-input"||from==to||!records.contains_key(from)||!records.contains_key(to)
   ||!dependencies.entry(from).or_default().insert(to){return bad();}
 }
 for (id,r) in &records{for to in refs(&r["inputRefs"],128)?{
  if !dependencies.get(id).is_some_and(|inputs|inputs.contains(to)){return bad();}}}
 fn visit<'a>(id:&'a str,depth:usize,deps:&BTreeMap<&'a str,BTreeSet<&'a str>>,active:&mut BTreeSet<&'a str>,done:&mut BTreeSet<&'a str>)->Result<(),String>{
  if depth>32||active.contains(id){return bad();}if done.contains(id){return Ok(());}
  active.insert(id);if let Some(inputs)=deps.get(id){for to in inputs{visit(to,depth+1,deps,active,done)?;}}
  active.remove(id);done.insert(id);Ok(())
 }
 let(mut active,mut done)=(BTreeSet::new(),BTreeSet::new());for id in roots{visit(id,0,&dependencies,&mut active,&mut done)?;}
 if done.len()!=records.len(){return bad();}Ok(v)
}
pub fn record(v:Value,s:&Scope,graph:&Value,reference:&str)->Result<Value,String>{
 validate(graph.clone(),s)?;exact(&v,&[COMMON.as_slice(),&["record","content"]].concat())?;envelope(&v,s)?;
 if v["schema"]!="wls.domain-graph-record.v1"||v["purpose"]!=graph["purpose"]||v["record"]["id"]!=reference{return bad();}
 descriptor(&v["record"],&v["cutoff"],&[])?;
 same(&v["record"],array(&graph["records"],512)?.iter().find(|r|r["id"]==reference).ok_or("domain_graph_contract")?)?;
 let c=&v["content"];exact(c,&["encoding","value","complete","byteLength","reason"])?;
 let size=crate::codec::safe_u64(&c["byteLength"]).filter(|n|*n<=1048576).ok_or("domain_graph_contract")? as usize;
 if c["complete"]==true{
  if size>32768||!c["reason"].is_null(){return bad();}
  let bytes=if c["encoding"]=="utf-8"{
   let s=text(&c["value"],32768,true)?;if s.bytes().any(|b|b<32&&!matches!(b,9|10|13)){return bad();}s.as_bytes().to_vec()
  }else{
   if c["encoding"]!="hex"{return bad();}let s=text(&c["value"],65536,true)?;
   if s.len()%2!=0||!s.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b)){return bad();}
   (0..s.len()).step_by(2).map(|i|u8::from_str_radix(&s[i..i+2],16).map_err(|_|"domain_graph_contract".to_owned())).collect::<Result<Vec<_>,_>>()?
  };
  if bytes.len()!=size||v["record"]["digest"]!=format!("sha256:{:x}",Sha256::digest(&bytes)){return bad();}
 }else if c["complete"]!=false||size<=32768||!c["encoding"].is_null()||!c["value"].is_null(){return bad();}
 else{text(&c["reason"],4096,false)?;}Ok(v)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn shared_graph_contract_and_original_content_vectors(){
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let s=&corpus["scope"];let scope=Scope{product:s["product"].as_str().unwrap().into(),projection_ref:s["projectionRef"].as_str().unwrap().into(),cutoff:s["cutoff"].as_str().unwrap().into(),input_cutoff:s["inputCutoff"].as_str().unwrap().into()};
  for c in corpus["cases"].as_array().unwrap(){
   let mut state=json!({"graph":corpus["graph"],"detail":corpus["detail"]});
   for change in c["changes"].as_array().unwrap(){
    let target=&mut state[change["target"].as_str().unwrap()];
    *target.pointer_mut(change["path"].as_str().unwrap()).unwrap()=change["value"].clone();
   }
   for state in [state.clone(),crate::codec::parse(&serde_json::to_string(&state).unwrap()).unwrap()]{
    let result=if c["kind"]=="graph"{validate(state["graph"].clone(),&scope)}
     else{record(state["detail"].clone(),&scope,&state["graph"],corpus["detail"]["record"]["id"].as_str().unwrap())};
    assert_eq!(result.is_ok(),c["valid"].as_bool().unwrap(),"{}",c["name"]);
   }
  }
 }
}
