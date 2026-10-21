//! Recorded effective intervals. Not world-effective adjudication or inference.
use serde_json::{Value,json};
use crate::{domain_graph,retained_science::{Scope,instant}};

fn status(row:&Value,at:Option<i64>)->Result<&'static str,String>{
 if row.get("inferenceBasis").is_some_and(|v|v!="not-recorded"){return Err("recorded-effective-time".into());}
 if row["effectiveFrom"].is_null()&&row["effectiveTo"].is_null(){return Ok("effective-interval-not-recorded");}
 let Some(at)=at else {return Ok("recorded-interval-present-uninspected");};
 if row["effectiveFrom"].is_null(){return Ok("recorded-interval-present-uninspected");}
 let start=instant(&row["effectiveFrom"],false)?;
 let end=if row["effectiveTo"].is_null(){None}else{Some(instant(&row["effectiveTo"],false)?)};
 if at<start{return Ok("recorded-interval-before");}
 if end.is_some_and(|end|at>=end){return Ok("recorded-interval-after");}
 Ok("recorded-interval-covers")
}

pub fn inspect(graph:&Value,scope:&Scope,inspection_at:Option<&str>)->Result<Value,String>{
 let g=domain_graph::validate(graph.clone(),scope)?;
 if g["timeMode"]!="system-available-as-of"||!g["effectiveAt"].is_null()||g["activeAdjudication"]!="not-evaluated"{return Err("recorded-effective-time".into());}
 let at=match inspection_at{None=>None,Some(text)=>Some(instant(&Value::String(text.into()),false)?)};
 let mut nodes=Vec::new();let mut relations=Vec::new();
 for n in g["nodes"].as_array().unwrap(){nodes.push(json!({"id":n["id"],"status":status(n,at)?}));}
 for e in g["relations"].as_array().unwrap(){relations.push(json!({"id":e["id"],"status":status(e,at)?,"inferenceBasis":"not-recorded"}));}
 let result=json!({"schema":"wls.recorded-effective-inspection.v1","inspectionAt":inspection_at,
  "availabilityCutoff":g["cutoff"],"availabilityCutoffUsedAsEffectiveTime":false,
  "physicalEffectiveTime":"not-established","inferenceProvenance":"not-recorded","activeAdjudication":"not-evaluated",
  "nodes":nodes,"relations":relations});
 crate::codec::parse(&serde_json::to_string(&result).map_err(|_|"recorded-effective-time")?)?;Ok(result)
}

#[cfg(test)]mod tests{
 use super::*;
 #[test]fn golden_graph_does_not_use_the_cutoff_as_effective_time(){
  let corpus:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/domain-graph-display-corpus.json")).unwrap();
  let scope=Scope{product:corpus["scope"]["product"].as_str().unwrap().into(),projection_ref:corpus["scope"]["projectionRef"].as_str().unwrap().into(),
   cutoff:corpus["scope"]["cutoff"].as_str().unwrap().into(),input_cutoff:corpus["scope"]["inputCutoff"].as_str().unwrap().into()};
  let inspection=inspect(&corpus["graph"],&scope,None).unwrap();
  assert_eq!(inspection["availabilityCutoffUsedAsEffectiveTime"],false);
  assert_eq!(inspection["physicalEffectiveTime"],"not-established");
  assert!(inspection["relations"].as_array().unwrap().iter().all(|row|row["status"]=="effective-interval-not-recorded"&&row["inferenceBasis"]=="not-recorded"));
 }
}
