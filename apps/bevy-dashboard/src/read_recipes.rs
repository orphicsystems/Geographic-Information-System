//! Closed host request templates. No code, source acquisition or permission grants.
use serde_json::{Value,json};
use std::{collections::BTreeSet,io::Read};
use crate::findings::Scope;
fn fields(v:&Value,names:&[&str])->bool{v.as_object().is_some_and(|o|o.len()==names.len()&&names.iter().all(|n|o.contains_key(*n)))}
fn text(v:&Value)->bool{v.as_str().is_some_and(|s|!s.is_empty()&&s.len()<=256&&!s.contains('\0'))}
fn reference(v:&Value)->bool{text(v)&&v.as_str().is_some_and(|s|!["http:","https:","file:","data:","javascript:"].iter().any(|p|s.to_ascii_lowercase().starts_with(p)))}
const KEYS:&[&str]=&["id","label","product","contract_profile_ref","intent","relation_type_refs","analytical_operation_refs","model_profile_ref","output_kind","budget_profile_ref"];
pub fn validate(r:&Value)->Result<(),String>{
 let bad=||"read_recipe_contract".to_owned();
 if !fields(r,KEYS)||!reference(&r["id"])||!text(&r["label"])||!matches!(r["contract_profile_ref"].as_str(),Some("wls:retrieval-cpu.v1"|"wls:retrieval-temporal-cpu.v1"))||!matches!(r["budget_profile_ref"].as_str(),Some("wls:interactive.v1"|"wls:interactive-paged.v1")){return Err(bad());}
 if !fields(&r["intent"],&["type","ast_profile_ref","nodes"])||r["intent"]["type"]!="typed_plan"||!matches!(r["intent"]["ast_profile_ref"].as_str(),Some("wls:retrieval-read-ast.v1"|"wls:retrieval-retained-science-ast.v1"|"wls:retrieval-packet-ast.v1")){return Err(bad());}
 let request=base(r,&Scope{product:r["product"].as_str().unwrap_or("").into(),projection_ref:"catalog:validation".into(),cutoff:"2000-01-01T00:00:00Z".into()},"catalog-validation","catalog-validation",None);
 crate::retrieval_wire::validate(&request).map_err(str::to_owned)?;
 let nodes=r["intent"]["nodes"].as_array().ok_or_else(bad)?;let mut consumed=BTreeSet::new();
 for n in nodes{
  if !reference(&n["arguments_ref"]){return Err(bad());}let inputs=n["input_refs"].as_array().ok_or_else(bad)?;let arity=inputs.len();
  if inputs.iter().map(Value::as_str).collect::<BTreeSet<_>>().len()!=arity||if matches!(n["kind"].as_str(),Some("ResolveEntity"|"Filter"|"Lexical")){arity>1}else if n["kind"]=="Fuse"{!(1..=3).contains(&arity)}else{arity!=1}{return Err(bad());}
  for id in inputs{consumed.insert(id.as_str().ok_or_else(bad)?);}
 }
 if nodes[..nodes.len()-1].iter().any(|n|!consumed.contains(n["node_id"].as_str().unwrap_or(""))){return Err(bad());}
 let has=|kind:&str|nodes.iter().any(|n|n["kind"]==kind);let packet=r["output_kind"]=="evidence_packet";
 if has("AssemblePacket")!=packet||packet&&(r["intent"]["ast_profile_ref"]!="wls:retrieval-packet-ast.v1"||nodes.last().unwrap()["kind"]!="AssemblePacket"||nodes.iter().filter(|n|n["kind"]=="AssemblePacket").count()!=1||r["budget_profile_ref"]!="wls:interactive.v1"){return Err(bad());}
 if has("Semantic")!=!r["model_profile_ref"].is_null()||!r["model_profile_ref"].is_null()&&!reference(&r["model_profile_ref"])||["Semantic","Aggregate","TemporalJoin","SpatialFilter"].iter().any(|k|has(k))&&r["intent"]["ast_profile_ref"]=="wls:retrieval-read-ast.v1"{return Err(bad());}
 let op_kind=|op:&str|match op{"wls.read.aggregate.v1"=>Some("Aggregate"),"wls.read.temporal-join.v1"|"wls.read.chronological-paths.v1"=>Some("TemporalJoin"),"wls.geo.route-region-intersection.v1"|"wls.geo.region-intersection.v1"=>Some("SpatialFilter"),_=>None};
 let ops=r["analytical_operation_refs"].as_array().ok_or_else(bad)?;
 if ops.iter().any(|op|!op_kind(op.as_str().unwrap_or("")).is_some_and(has))||["Aggregate","TemporalJoin","SpatialFilter"].iter().any(|k|has(k)&&!ops.iter().any(|op|op_kind(op.as_str().unwrap_or(""))==Some(*k)))||ops.iter().any(|op|op=="wls.read.chronological-paths.v1")&&r["contract_profile_ref"]!="wls:retrieval-temporal-cpu.v1"{return Err(bad());}
 for key in ["relation_type_refs","analytical_operation_refs"]{if r[key].as_array().unwrap().iter().any(|v|!reference(v)){return Err(bad());}}
 Ok(())
}
fn base(r:&Value,scope:&Scope,purpose:&str,id:&str,token:Option<&str>)->Value{
 let mut v=json!({"schema":"wls.retrieval-request.v1","contract_profile_ref":r["contract_profile_ref"],"request_id":id,"intent":r["intent"],"entity_refs":[],"relation_type_refs":r["relation_type_refs"],"temporal_scope":{"mode":"system-available-as-of","system_cutoff":scope.cutoff},"requested_scope":{"product":scope.product,"purpose":purpose,"action":"internal-display"},"snapshot_requirement":{"type":"resolve"},"data_mode":"admitted","output_kind":r["output_kind"],"budget_profile_ref":r["budget_profile_ref"],"analytical_operation_refs":r["analytical_operation_refs"],"branch_policy_ref":"wls:baseline.v1"});
 if !r["model_profile_ref"].is_null(){v["model_profile_ref"]=r["model_profile_ref"].clone();}if let Some(t)=token{v["page_request"]=json!({"continuation_token":t});}v
}
pub fn request(r:&Value,scope:&Scope,purpose:&str,id:&str,token:Option<&str>)->Result<Value,String>{
 validate(r)?;if r["product"]!=scope.product||purpose.trim().is_empty()||purpose.len()>256||token.is_some()&&r["budget_profile_ref"]!="wls:interactive-paged.v1"{return Err("read_recipe_scope".into());}let v=base(r,scope,purpose,id,token);crate::retrieval_wire::validate(&v).map_err(str::to_owned)?;if serde_json::to_vec(&v).map_err(|_|"read_recipe_json")?.len()>16384{return Err("read_recipe_request_budget".into());}Ok(v)
}
pub fn catalog(value:&Value)->Result<Vec<Value>,String>{
 if !fields(value,&["schema","recipes"])||value["schema"]!="wls.read-recipe-catalog.v1"||serde_json::to_vec(value).map_err(|_|"read_recipe_json")?.len()>16384{return Err("read_recipe_catalog".into());}
 let recipes=value["recipes"].as_array().ok_or("read_recipe_catalog")?;if recipes.len()>16{return Err("read_recipe_catalog".into());}let mut ids=BTreeSet::new();for r in recipes{validate(r)?;if !ids.insert(r["id"].as_str().unwrap()){return Err("read_recipe_duplicate".into());}}Ok(recipes.clone())
}
pub fn configured()->Result<Vec<Value>,String>{
 let Some(path)=std::env::var_os("WLS_READ_RECIPES")else{return Ok(vec![]);};let file=std::fs::File::open(path).map_err(|_|"read_recipe_config_unavailable")?;if !file.metadata().map_err(|_|"read_recipe_config_unavailable")?.is_file(){return Err("read_recipe_config_file".into());}
 let mut bytes=Vec::new();file.take(16385).read_to_end(&mut bytes).map_err(|_|"read_recipe_config_read")?;if bytes.len()>16384{return Err("read_recipe_catalog_budget".into());}let raw=std::str::from_utf8(&bytes).map_err(|_|"read_recipe_utf8")?;catalog(&crate::codec::parse(raw)?)
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn shared_fixture_binds_host_scope_and_packet_budget(){let c=crate::codec::parse(include_str!("../../../fixtures/synthetic/read-recipes.json")).unwrap();let recipes=catalog(&c).unwrap();let s=Scope{product:"corridor".into(),projection_ref:"projection:1".into(),cutoff:"2026-10-19T01:00:00Z".into()};for r in &recipes{let v=request(r,&s,"purpose","request:1",None).unwrap();assert_eq!(v["intent"],r["intent"]);assert_eq!(v["requested_scope"]["purpose"],"purpose");assert_eq!(v["analytical_operation_refs"],json!([]));}assert!(request(&recipes[1],&s,"purpose","request:1",Some("page")).is_err());let mut bad=c.clone();bad["recipes"][0]["principal"]="owner".into();assert!(catalog(&bad).is_err());bad=c.clone();bad["recipes"][0]["intent"]["nodes"][0]["arguments_ref"]="https://external.invalid".into();assert!(catalog(&bad).is_err());}
}
