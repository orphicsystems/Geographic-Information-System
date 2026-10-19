//! Ephemeral eligible-snapshot graph. Indices never leave this module.
use petgraph::stable_graph::{NodeIndex, StableDiGraph};
use petgraph::visit::EdgeRef;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::time::{Duration, Instant};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(deny_unknown_fields)]
pub struct RecordRef {
    pub id: String,
    pub revision: String,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Relation {
    pub record: RecordRef,
    pub source: RecordRef,
    pub target: RecordRef,
    pub relation_type: String,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Transition {
    pub from: u16,
    pub to: u16,
    pub relation_type: String,
    pub reverse: bool,
}
#[derive(Clone, Debug, Serialize)]
pub struct Witness {
    pub records: Vec<RecordRef>,
    pub edges: Vec<RecordRef>,
    pub state: u16,
}
#[derive(Debug, Serialize)]
pub struct Expansion {
    pub status: String,
    pub witnesses: Vec<Witness>,
    pub visited_states: usize,
    pub scanned_edges: usize,
}
#[derive(Debug, Serialize)]
pub struct Csr {
    pub records: Vec<RecordRef>,
    pub offsets: Vec<usize>,
    pub targets: Vec<usize>,
    pub edge_refs: Vec<RecordRef>,
}

pub struct SnapshotGraph {
    graph: StableDiGraph<RecordRef, Relation>,
    indices: BTreeMap<RecordRef, NodeIndex>,
}
impl SnapshotGraph {
    /// Inputs must already have passed historical and current-access eligibility.
    pub fn new(
        mut records: Vec<RecordRef>,
        mut relations: Vec<Relation>,
    ) -> Result<Self, &'static str> {
        if records.len() > 1_000_000 || relations.len() > 5_000_000 {
            return Err("graph-budget");
        }
        records.sort();
        if records.windows(2).any(|w| w[0] == w[1])
            || records.iter().any(|r| {
                r.id.is_empty()
                    || r.revision.is_empty()
                    || r.id.len() > 256
                    || r.revision.len() > 256
            })
        {
            return Err("record-identity");
        }
        let mut graph = StableDiGraph::new();
        let indices: BTreeMap<_, _> = records
            .into_iter()
            .map(|r| {
                let i = graph.add_node(r.clone());
                (r, i)
            })
            .collect();
        relations.sort_by(|a, b| {
            (&a.source, &a.target, &a.relation_type, &a.record).cmp(&(
                &b.source,
                &b.target,
                &b.relation_type,
                &b.record,
            ))
        });
        let mut refs = BTreeSet::new();
        for e in relations {
            if e.relation_type.is_empty()
                || e.relation_type.len() > 256
                || !refs.insert(e.record.clone())
            {
                return Err("relation-identity");
            }
            let s = *indices.get(&e.source).ok_or("unresolved-source")?;
            let t = *indices.get(&e.target).ok_or("unresolved-target")?;
            graph.add_edge(s, t, e);
        }
        Ok(Self { graph, indices })
    }
    pub fn csr(&self, reverse: bool) -> Csr {
        let records: Vec<_> = self.indices.keys().cloned().collect();
        let positions: BTreeMap<_, _> = records
            .iter()
            .enumerate()
            .map(|(i, r)| (r.clone(), i))
            .collect();
        let mut offsets = vec![0];
        let mut targets = vec![];
        let mut edge_refs = vec![];
        for r in &records {
            let i = self.indices[r];
            let direction = if reverse {
                petgraph::Incoming
            } else {
                petgraph::Outgoing
            };
            let mut edges: Vec<_> = self
                .graph
                .edges_directed(i, direction)
                .map(|e| {
                    let other = if reverse { e.source() } else { e.target() };
                    (positions[&self.graph[other]], e.weight().record.clone())
                })
                .collect();
            edges.sort();
            for (t, e) in edges {
                targets.push(t);
                edge_refs.push(e);
            }
            offsets.push(targets.len());
        }
        Csr {
            records,
            offsets,
            targets,
            edge_refs,
        }
    }
    pub fn expand(
        &self,
        seeds: &[RecordRef],
        transitions: &[Transition],
        accepting: &[u16],
    ) -> Result<Expansion, &'static str> {
        if seeds.len() > 32
            || transitions.len() > 16
            || transitions.iter().any(|t| t.relation_type.is_empty())
        {
            return Err("plan-budget");
        }
        let deadline = Instant::now() + Duration::from_secs(2);
        let mut seeds = seeds.to_vec();
        seeds.sort();
        seeds.dedup();
        let mut queue = VecDeque::new();
        let mut visited = BTreeSet::new();
        for r in seeds {
            if !self.indices.contains_key(&r) {
                return Err("unresolved-seed");
            }
            visited.insert((r.clone(), 0));
            queue.push_back(Witness {
                records: vec![r],
                edges: vec![],
                state: 0,
            });
        }
        let mut output = Vec::new();
        let mut counts = BTreeMap::new();
        let mut queued_counts = BTreeMap::new();
        let mut scanned = 0;
        let mut status = "complete";
        'work: while let Some(path) = queue.pop_front() {
            if Instant::now() >= deadline {
                status = "partial";
                break;
            }
            let current = path.records.last().unwrap();
            if accepting.contains(&path.state) {
                let count = counts.entry(current.clone()).or_insert(0);
                if *count < 3 {
                    if output.len() >= 256 {
                        status = "partial";
                        break;
                    }
                    output.push(path.clone());
                    *count += 1;
                }
            }
            if path.edges.len() >= 3 {
                // A live automaton frontier was cut by the resource profile.
                // No witness is not a complete negative beyond that cap.
                if transitions.iter().any(|r| r.from == path.state) {
                    status = "partial";
                }
                continue;
            }
            let mut next = vec![];
            for rule in transitions.iter().filter(|r| r.from == path.state) {
                let direction = if rule.reverse {
                    petgraph::Incoming
                } else {
                    petgraph::Outgoing
                };
                let mut matches = vec![];
                for e in self.graph.edges_directed(self.indices[current], direction) {
                    if scanned >= 25000 {
                        status = "partial";
                        break 'work;
                    }
                    scanned += 1;
                    if e.weight().relation_type == rule.relation_type {
                        let target = if rule.reverse { e.source() } else { e.target() };
                        matches.push((
                            self.graph[target].clone(),
                            e.weight().record.clone(),
                            rule.to,
                        ));
                    }
                }
                matches.sort();
                if matches.len() > 50 {
                    matches.truncate(50);
                    status = "partial";
                }
                next.extend(matches);
            }
            next.sort();
            next.dedup();
            for (r, e, state) in next {
                if path.records.contains(&r) {
                    continue;
                } // simple witnesses; domain cycles remain valid graph data
                let key = (r.clone(), state);
                if !visited.contains(&key) && visited.len() >= 5000 {
                    status = "partial";
                    break 'work;
                }
                let fresh = visited.insert(key);
                // Preserve up to three alternate simple witnesses at each state.
                let key = (r.clone(), state);
                let queued = queued_counts.entry(key).or_insert(0);
                if !fresh && *queued >= 3 {
                    // Different simple-path histories can permit different
                    // continuations. Pruning one is an unexplored frontier,
                    // even when its (record, automaton state) was seen before.
                    status = "partial";
                    continue;
                }
                *queued += 1;
                let mut p = path.clone();
                p.records.push(r);
                p.edges.push(e);
                p.state = state;
                queue.push_back(p);
            }
        }
        Ok(Expansion {
            status: status.into(),
            witnesses: output,
            visited_states: visited.len(),
            scanned_edges: scanned.min(25000),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn r(id: &str) -> RecordRef {
        RecordRef {
            id: id.into(),
            revision: "rev:1".into(),
        }
    }
    fn e(id: &str, s: &str, t: &str, kind: &str) -> Relation {
        Relation {
            record: r(id),
            source: r(s),
            target: r(t),
            relation_type: kind.into(),
        }
    }
    #[test]
    fn csr_is_sorted_and_preserves_parallel_support() {
        let g = SnapshotGraph::new(
            vec![r("b"), r("a")],
            vec![e("e2", "a", "b", "supports"), e("e1", "a", "b", "supports")],
        )
        .unwrap();
        let c = g.csr(false);
        assert_eq!(c.records, vec![r("a"), r("b")]);
        assert_eq!(c.offsets, vec![0, 2, 2]);
        assert_eq!(c.edge_refs, vec![r("e1"), r("e2")]);
        assert_eq!(g.csr(true).offsets, vec![0, 0, 2]);
    }
    #[test]
    fn typed_direction_and_simple_witnesses_prevent_relation_mixing() {
        let g = SnapshotGraph::new(
            vec![r("a"), r("b"), r("c")],
            vec![
                e("e1", "a", "b", "supports"),
                e("e2", "b", "c", "owns"),
                e("e3", "b", "a", "supports"),
            ],
        )
        .unwrap();
        let plan = vec![
            Transition {
                from: 0,
                to: 1,
                relation_type: "supports".into(),
                reverse: false,
            },
            Transition {
                from: 1,
                to: 2,
                relation_type: "owns".into(),
                reverse: false,
            },
        ];
        let result = g.expand(&[r("a")], &plan, &[2]).unwrap();
        assert_eq!(result.status, "complete");
        assert_eq!(result.witnesses[0].records, vec![r("a"), r("b"), r("c")]);
        let reverse = g
            .expand(
                &[r("c")],
                &[Transition {
                    from: 0,
                    to: 1,
                    relation_type: "owns".into(),
                    reverse: true,
                }],
                &[1],
            )
            .unwrap();
        assert_eq!(reverse.witnesses[0].edges, vec![r("e2")]);
        assert!(g.expand(&[r("missing")], &plan, &[1]).is_err());
    }
    #[test]
    fn truncated_neighbors_never_claim_complete() {
        let mut nodes = vec![r("a")];
        let mut edges = vec![];
        for i in 0..51 {
            let id = format!("b:{i:02}");
            nodes.push(r(&id));
            edges.push(e(&format!("e:{i:02}"), "a", &id, "supports"));
        }
        let g = SnapshotGraph::new(nodes, edges).unwrap();
        let result = g
            .expand(
                &[r("a")],
                &[Transition {
                    from: 0,
                    to: 1,
                    relation_type: "supports".into(),
                    reverse: false,
                }],
                &[1],
            )
            .unwrap();
        assert_eq!(result.status, "partial");
        assert_eq!(result.witnesses.len(), 50);
    }
    #[test]
    fn truncated_hops_never_claim_a_complete_negative() {
        let nodes = (0..5).map(|i| r(&format!("n:{i}"))).collect();
        let edges = (0..4)
            .map(|i| {
                e(
                    &format!("e:{i}"),
                    &format!("n:{i}"),
                    &format!("n:{}", i + 1),
                    "supports",
                )
            })
            .collect();
        let g = SnapshotGraph::new(nodes, edges).unwrap();
        let plan: Vec<_> = (0..4)
            .map(|i| Transition {
                from: i,
                to: i + 1,
                relation_type: "supports".into(),
                reverse: false,
            })
            .collect();
        let over = g.expand(&[r("n:0")], &plan, &[4]).unwrap();
        assert_eq!(over.status, "partial");
        assert!(over.witnesses.is_empty());
        let exact = g.expand(&[r("n:0")], &plan[..3], &[3]).unwrap();
        assert_eq!(exact.status, "complete");
        assert_eq!(exact.witnesses[0].records.len(), 4);
    }
}

#[path = "../../../apps/bevy-dashboard/src/codec.rs"]
pub mod codec;
pub mod ranking;
pub mod plan;

#[path = "../../../apps/bevy-dashboard/src/map_contract.rs"]
pub mod map_contract;
pub mod wire;
