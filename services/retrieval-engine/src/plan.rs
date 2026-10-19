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
#[derive(Debug, Serialize)]
pub struct Stage {
    pub node_id: String,
    pub status: String,
    pub record_refs: Vec<RecordRef>,
    pub evidence_paths: Vec<crate::Witness>,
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
    let consumed:BTreeSet<_>=nodes.iter().flat_map(|n|n.input_refs.iter()).collect();
    if nodes[..nodes.len()-1].iter().any(|n|!consumed.contains(&n.node_id)) { return Err("ast-disconnected-stage"); }
    let deadline = Instant::now() + Duration::from_secs(2);
    let all: BTreeMap<_, _> = documents.iter().map(|d| (d.record.id.clone(), d)).collect();
    if all.len() != documents.len() { return Err("ast-ambiguous-record-id"); }
    let mut positions: BTreeMap<String, usize> = BTreeMap::new();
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
                ranking::lexical(&args.text,&docs)?.into_iter().map(|r|r.record).collect()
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
                ranked.into_iter().map(|(r,_)|r).take(200).collect()
            }
            Operator::SelectEvidence(args) => {
                if parents.len()!=1 || args.limit==0 || args.limit>40 { return Err("ast-selection-budget"); }
                // Selection is an explicit output bound, not an exhaustive count.
                input.into_iter().take(args.limit).collect()
            }
        };
        positions.insert(node.node_id.clone(),stages.len());
        stages.push(Stage{node_id:node.node_id,status:status.into(),record_refs:selected,evidence_paths:paths});
    }
    let last=stages.last().unwrap();
    Ok(ResultSet{status:last.status.clone(),record_refs:last.record_refs.clone(),stages})
}
