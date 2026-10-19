//! Bounded trusted-host IPC, never a browser command or a source-of-truth service.
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::BTreeSet,
    io::{self, Read},
    time::Instant,
};
use wls_retrieval_engine::{
    RecordRef, Relation, SnapshotGraph, Transition, codec,
    ranking::{self, Document},
};
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    schema: String,
    snapshot_ref: String,
    access_attestation_ref: String,
    snapshot_digest: String,
    documents: Vec<Document>,
    relations: Vec<Relation>,
    query: String,
    query_vector: Option<Vec<f64>>,
    seeds: Vec<RecordRef>,
    transitions: Vec<Transition>,
    accepting: Vec<u16>,
    #[serde(default)]
    plan: Option<Vec<wls_retrieval_engine::plan::Node>>,
}
fn run(value: Value) -> Result<Value, String> {
    let start = Instant::now();
    let r: Request = serde_json::from_value(value).map_err(|_| "kernel-fields")?;
    if r.schema != "wls.retrieval-kernel.v1"
        || r.snapshot_ref.is_empty()
        || r.access_attestation_ref.is_empty()
        || r.documents.len() > 25000
        || r.relations.len() > 25000
        || r.accepting.len() > 16
    {
        return Err("kernel-profile-budget".into());
    }
    let mut bound = json!({"documents":r.documents,"relations":r.relations});
    if let Some(plan)=&r.plan { bound["plan"]=serde_json::to_value(plan).map_err(|_|"ast-binding")?; }
    if codec::digest(&bound)? != r.snapshot_digest {
        return Err("immutable-snapshot-binding".into());
    }
    let graph = SnapshotGraph::new(
        r.documents.iter().map(|d| d.record.clone()).collect(),
        r.relations,
    )
    .map_err(str::to_owned)?;
    if let Some(plan)=r.plan {
        if !r.query.is_empty() || r.query_vector.is_some() || !r.seeds.is_empty() || !r.transitions.is_empty() || !r.accepting.is_empty() { return Err("ast-mixed-query".into()); }
        let result=wls_retrieval_engine::plan::execute(&r.documents,&graph,plan).map_err(str::to_owned)?;
        return Ok(json!({"schema":"wls.retrieval-kernel-result.v1","snapshot_ref":r.snapshot_ref,"input_snapshot_digest":r.snapshot_digest,"access_attestation_ref":r.access_attestation_ref,"plan":result,"rerank_candidates":result.record_refs.iter().take(40).collect::<Vec<_>>(),"generation_candidates":result.record_refs.iter().take(20).collect::<Vec<_>>(),"elapsed_seconds":start.elapsed().as_secs_f64(),"tokenizer_profile_ref":"wls.nfkc-casefold-alnum.v1","fusion_profile_ref":"wls.equal-rrf-60.v1","authority":"trusted eligible snapshot only; current permission must be rechecked at delivery"}));
    }
    let lexical = ranking::lexical(&r.query, &r.documents).map_err(str::to_owned)?;
    let (semantic, semantic_status) = if let Some(v) = &r.query_vector {
        (
            ranking::semantic(v, &r.documents).map_err(str::to_owned)?,
            "complete",
        )
    } else {
        (vec![], "unavailable")
    };
    let expanded = graph
        .expand(&r.seeds, &r.transitions, &r.accepting)
        .map_err(str::to_owned)?;
    let mut seen = BTreeSet::new();
    let graph_rank: Vec<_> = expanded
        .witnesses
        .iter()
        .filter_map(|w| w.records.last())
        .filter(|r| seen.insert((*r).clone()))
        .cloned()
        .collect();
    let (rerank, generation) =
        ranking::fuse(&lexical, &semantic, &graph_rank, &r.seeds).map_err(str::to_owned)?;
    if start.elapsed().as_secs_f64() > 10.0 {
        return Err("retrieval-deadline".into());
    }
    Ok(
        json!({"schema":"wls.retrieval-kernel-result.v1","snapshot_ref":r.snapshot_ref,"input_snapshot_digest":r.snapshot_digest,"access_attestation_ref":r.access_attestation_ref,
  "lexical":lexical,"semantic":semantic,"semantic_status":semantic_status,"graph":expanded,"rerank_candidates":rerank,"generation_candidates":generation,
  "elapsed_seconds":start.elapsed().as_secs_f64(),"tokenizer_profile_ref":"wls.nfkc-casefold-alnum.v1","fusion_profile_ref":"wls.rrf-60-1-1-0.5.v1","authority":"trusted eligible snapshot only; current permission must be rechecked at delivery"}),
    )
}
fn main() {
    let mut raw = Vec::new();
    let result = io::stdin()
        .take(1_048_577)
        .read_to_end(&mut raw)
        .map_err(|_| "kernel-input")
        .and_then(|_| std::str::from_utf8(&raw).map_err(|_| "kernel-utf8"))
        .and_then(|s| {
            codec::parse(s).map_err(|_| "kernel-strict-json")?;
            serde_json::from_str(s).map_err(|_| "kernel-native-json")
        })
        .and_then(|v| run(v).map_err(|_| "kernel-refused"));
    let output = match result {
        Ok(v) => v,
        Err(code) => {
            json!({"schema":"wls.retrieval-kernel-error.v1","status":"refused","code":code})
        }
    };
    let bytes = serde_json::to_vec(&output).unwrap();
    if bytes.len() > 1_048_576 {
        println!(
            "{{\"schema\":\"wls.retrieval-kernel-error.v1\",\"status\":\"refused\",\"code\":\"kernel-output-budget\"}}"
        );
        std::process::exit(1);
    }
    println!("{}", String::from_utf8(bytes).unwrap());
    if output["status"] == "refused" {
        std::process::exit(1);
    }
}
