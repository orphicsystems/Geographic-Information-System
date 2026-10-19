//! Non-executable read AST over an already eligible immutable snapshot.
//! Scientific operators are not invoked here; their NCP gate remains separate.
use crate::{ranking, RecordRef, SnapshotGraph, Transition};
use crate::ranking::Document;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::time::{Duration, Instant};

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Node {
    pub node_id: String,
    pub input_refs: Vec<String>,
    #[serde(flatten)]
    pub operation: Operator,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(tag = "kind", content = "arguments", deny_unknown_fields)]
pub enum Operator {
    ResolveEntity(Ids),
    Filter(Ids),
    Lexical(Text),
    Expand(Expansion),
    Fuse(Empty),
    SelectEvidence(Limit),
    Aggregate(RetainedAnalysis),
    TemporalJoin(RetainedAnalysis),
    SpatialFilter(RetainedAnalysis),
    Semantic(SemanticInput),
    AssemblePacket(Empty),
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Ids { pub record_ids: Vec<String> }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Text { pub text: String }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Expansion { pub transitions: Vec<Transition>, pub accepting: Vec<u16> }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Empty {}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Limit { pub limit: usize }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Embedding { pub record: RecordRef, pub vector: Vec<f64> }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct SemanticInput { pub query_vector: Vec<f64>, pub embeddings: Vec<Embedding>, pub model_ref: String }
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct RetainedAnalysis {
    pub input_records: Vec<RecordRef>,
    pub record_refs: Vec<RecordRef>,
    pub coverage: String,
    pub occurrence_refs: Vec<RecordRef>,
    pub result_refs: Vec<String>,
    pub output_digest: String,
    pub output: serde_json::Value,
}
#[derive(Debug, Serialize)]
pub struct Stage {
    pub node_id: String,
    pub status: String,
    pub record_refs: Vec<RecordRef>,
    pub evidence_paths: Vec<crate::Witness>,
    pub operation_refs: Vec<RecordRef>,
    pub relevance_scores: Vec<ranking::Ranked>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub analysis: Option<RetainedAnalysis>,
}
#[derive(Debug, Serialize)]
pub struct ResultSet {
    pub status: String,
    pub stages: Vec<Stage>,
    pub record_refs: Vec<RecordRef>,
}

/// Exact parameter and DAG validation happens again in Rust, after host resolution.
pub fn execute(documents: &[Document], graph: &SnapshotGraph, nodes: Vec<Node>) -> Result<ResultSet, &'static str> {
    if nodes.is_empty() || nodes.len() > 16 { return Err("ast-node-budget"); }
    if nodes[..nodes.len()-1].iter().any(|n|matches!(n.operation,Operator::AssemblePacket(_))) { return Err("ast-packet-terminal-required"); }
    let consumed:BTreeSet<_>=nodes.iter().flat_map(|n|n.input_refs.iter()).collect();
    if nodes[..nodes.len()-1].iter().any(|n|!consumed.contains(&n.node_id)) { return Err("ast-disconnected-stage"); }
    let deadline = Instant::now() + Duration::from_secs(2);
    let all: BTreeMap<_, _> = documents.iter().map(|d| (d.record.id.clone(), d)).collect();
    if all.len() != documents.len() { return Err("ast-ambiguous-record-id"); }
    let mut positions: BTreeMap<String, usize> = BTreeMap::new();
    let mut explicit_scopes = BTreeSet::new();
    let mut stages: Vec<Stage> = vec![];
    for node in nodes {
        if Instant::now() >= deadline { return Err("ast-deadline"); }
        if node.node_id.is_empty() || node.node_id.len() > 256 || positions.contains_key(&node.node_id)
            || node.input_refs.len() > 16 || node.input_refs.iter().collect::<BTreeSet<_>>().len() != node.input_refs.len() {
            return Err("ast-node-identity");
        }
        let parents: Vec<_> = node.input_refs.iter().map(|id| positions.get(id).copied().ok_or("ast-input-order")).collect::<Result<_,_>>()?;
        let mut status = if parents.iter().any(|i| stages[*i].status != "complete") { "partial" } else { "complete" };
        let input: Vec<RecordRef> = if parents.is_empty() { documents.iter().map(|d|d.record.clone()).collect() }
            else { let mut seen = BTreeSet::new(); parents.iter().flat_map(|i| stages[*i].record_refs.clone()).filter(|r|seen.insert(r.clone())).collect() };
        let mut paths = vec![];
        let mut operation_refs = vec![];
        let mut analysis = None;
        let mut relevance_scores = vec![];
        let aggregate = matches!(&node.operation, Operator::Aggregate(_));
        let spatial = matches!(&node.operation, Operator::SpatialFilter(_));
        let explicit_scope = node.input_refs.is_empty() && matches!(&node.operation, Operator::ResolveEntity(_) | Operator::Filter(_));
        let selected = match node.operation {
            Operator::ResolveEntity(args) | Operator::Filter(args) => {
                if args.record_ids.len() > 32 || args.record_ids.iter().collect::<BTreeSet<_>>().len() != args.record_ids.len() { return Err("ast-id-budget"); }
                let mut refs = vec![];
                for id in args.record_ids { let d=all.get(&id).ok_or("ast-unavailable-id")?; if input.contains(&d.record) { refs.push(d.record.clone()); } }
                refs.sort(); refs
            }
            Operator::Lexical(args) => {
                if args.text.len() > 4096 || parents.len() > 1 { return Err("ast-lexical-budget"); }
                // Corpus statistics are computed only on this node's eligible input.
                let docs: Vec<_> = input.iter().map(|r| (*all[&r.id]).clone()).collect();
                let ranked=ranking::lexical(&args.text,&docs)?;
                relevance_scores=ranked.clone();ranked.into_iter().map(|r|r.record).collect()
            }
            Operator::Semantic(args) => {
                if parents.len()!=1 || args.model_ref.is_empty() || args.model_ref.len()>256
                    || args.query_vector.len()>1536 || args.embeddings.len()>200 { return Err("ast-semantic-profile"); }
                let vectors:BTreeMap<_,_>=args.embeddings.iter().map(|e|(e.record.clone(),e.vector.clone())).collect();
                if vectors.len()!=args.embeddings.len() || vectors.keys().any(|r|!input.contains(r))
                    || vectors.len()!=input.len() { return Err("ast-semantic-complete-membership-required"); }
                let docs:Vec<_>=input.iter().map(|r|Document{record:r.clone(),text:all[&r.id].text.clone(),embedding:Some(vectors[r].clone())}).collect();
                let ranked=ranking::semantic(&args.query_vector,&docs)?;
                relevance_scores=ranked.clone();ranked.into_iter().map(|r|r.record).collect()
            }
            Operator::Expand(args) => {
                if parents.len()!=1 || input.len()>32 || args.accepting.is_empty() || args.accepting.len()>16 { return Err("ast-expand-profile"); }
                let expanded=graph.expand(&input,&args.transitions,&args.accepting)?;
                if expanded.status!="complete" { status="partial"; }
                paths=expanded.witnesses;
                let mut seen=BTreeSet::new();
                paths.iter().filter_map(|p|p.records.last()).filter(|r|seen.insert((*r).clone())).cloned().collect()
            }
            Operator::Fuse(_) => {
                if parents.is_empty() || parents.len()>3 { return Err("ast-fusion-arity"); }
                let mut scores:BTreeMap<RecordRef,f64>=BTreeMap::new();
                for i in &parents { for (rank,r) in stages[*i].record_refs.iter().enumerate() { *scores.entry(r.clone()).or_default()+=1.0/(61.0+rank as f64); } }
                let mut ranked:Vec<_>=scores.into_iter().collect();
                ranked.sort_by(|a,b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
                relevance_scores=ranked.iter().take(200).map(|(r,s)|ranking::Ranked{record:r.clone(),score:*s}).collect();
                ranked.into_iter().map(|(r,_)|r).take(200).collect()
            }
            Operator::AssemblePacket(_) => {
                if parents.len()!=1 || input.is_empty() || input.len()>20 { return Err("ast-packet-selection-budget"); }
                input
            }
            Operator::SelectEvidence(args) => {
                if parents.len()!=1 || args.limit==0 || args.limit>40 { return Err("ast-selection-budget"); }
                // Selection is an explicit output bound, not an exhaustive count.
                input.into_iter().take(args.limit).collect()
            }
            Operator::Aggregate(args) | Operator::TemporalJoin(args) | Operator::SpatialFilter(args) => {
                if parents.len()!=1 || args.input_records.len()>32 || args.result_refs.is_empty()
                    || args.result_refs.len()>16 || args.result_refs.iter().any(|r|r.is_empty()||r.len()>256)
                    || args.occurrence_refs.len()!=args.result_refs.len()
                    || args.occurrence_refs.iter().any(|r|r.id.is_empty()||r.revision.is_empty())
                    || !["complete","partial"].contains(&args.coverage.as_str()) {
                    return Err("ast-retained-analysis-profile");
                }
                let mut membership=input.clone();membership.sort();
                if args.input_records != membership || args.record_refs.iter().any(|r|!membership.contains(r))
                    || args.record_refs.iter().collect::<BTreeSet<_>>().len()!=args.record_refs.len()
                    || crate::codec::digest(&args.output).map_err(|_|"ast-analysis-output")?!=args.output_digest {
                    return Err("ast-analysis-input-output-binding");
                }
                let expected_schema=if aggregate {"wls.read-aggregate-result.v1"} else if spatial {"wls.read-spatial-result.v1"} else {"wls.read-temporal-result.v1"};
                let chronological=!aggregate && !spatial && args.output["schema"]=="wls.read-chronological-result.v1";
                if (!chronological && args.output["schema"]!=expected_schema) || args.output["coverage"]!=args.coverage
                    || args.output["record_refs"]!=serde_json::to_value(&args.record_refs).map_err(|_|"ast-analysis-output")?
                    || args.output["input_record_refs"]!=serde_json::to_value(&args.input_records).map_err(|_|"ast-analysis-output")? {
                    return Err("ast-analysis-output-contract");
                }
                if aggregate && (membership.len()>20 || !explicit_scopes.contains(&node.input_refs[0]) || status!="complete" || args.coverage!="complete" || args.record_refs!=membership) {
                    return Err("ast-exact-aggregate-incomplete");
                }
                if args.coverage!="complete" { status="partial"; }
                let result=args.record_refs.clone();operation_refs=args.occurrence_refs.clone();analysis=Some(args);result
            }
        };
        if explicit_scope { explicit_scopes.insert(node.node_id.clone()); }
        positions.insert(node.node_id.clone(),stages.len());
        stages.push(Stage{node_id:node.node_id,status:status.into(),record_refs:selected,evidence_paths:paths,operation_refs,relevance_scores,analysis});
    }
    let last=stages.last().unwrap();
    Ok(ResultSet{status:last.status.clone(),record_refs:last.record_refs.clone(),stages})
}
