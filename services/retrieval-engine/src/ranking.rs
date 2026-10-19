use crate::RecordRef;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;
use unicode_normalization::UnicodeNormalization;
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Document {
    pub record: RecordRef,
    pub text: String,
    pub embedding: Option<Vec<f64>>,
}
#[derive(Clone, Debug, Serialize)]
pub struct Ranked {
    pub record: RecordRef,
    pub score: f64,
}
#[derive(Deserialize)]
struct UnicodeProfile {
    assigned_ranges: Vec<[u32; 2]>,
    alnum_ranges: Vec<[u32; 2]>,
    casefold: BTreeMap<String, String>,
}
fn profile() -> &'static UnicodeProfile {
    static DATA: OnceLock<UnicodeProfile> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../../../contracts/retrieval/unicode-profile.json"
        ))
        .expect("pinned Unicode data")
    })
}
fn contains(ranges: &[[u32; 2]], c: char) -> bool {
    let n = c as u32;
    let i = ranges.partition_point(|r| r[0] <= n);
    i > 0 && n <= ranges[i - 1][1]
}
pub fn tokens(text: &str) -> Result<Vec<String>, &'static str> {
    let p = profile();
    if text.chars().any(|c| !contains(&p.assigned_ranges, c)) {
        return Err("unprofiled-codepoint");
    }
    let mut folded = String::new();
    for c in text.nfkc() {
        if let Some(s) = p.casefold.get(&(c as u32).to_string()) {
            folded.push_str(s)
        } else {
            folded.push(c)
        }
    }
    Ok(folded
        .split(|c: char| !contains(&p.alnum_ranges, c))
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .collect())
}
pub fn lexical(query: &str, documents: &[Document]) -> Result<Vec<Ranked>, &'static str> {
    if documents.len() > 25000
        || query.len() > 4096
        || documents.iter().any(|d| d.text.len() > 262144)
    {
        return Err("lexical-budget");
    }
    let q: BTreeSet<_> = tokens(query)?.into_iter().collect();
    let mut counts = vec![];
    let mut lengths = vec![];
    let mut df: BTreeMap<String, usize> = BTreeMap::new();
    for d in documents {
        let mut c = BTreeMap::new();
        for t in tokens(&d.text)? {
            *c.entry(t).or_insert(0usize) += 1;
        }
        for t in &q {
            if c.contains_key(t) {
                *df.entry(t.clone()).or_default() += 1;
            }
        }
        lengths.push(c.values().sum::<usize>());
        counts.push(c);
    }
    let avg = if documents.is_empty() {
        0.0
    } else {
        lengths.iter().sum::<usize>() as f64 / documents.len() as f64
    };
    let mut ranked = vec![];
    for (i, d) in documents.iter().enumerate() {
        let mut score = 0.0;
        for t in &q {
            let f = *counts[i].get(t).unwrap_or(&0) as f64;
            if f > 0.0 {
                let frequency = *df.get(t).unwrap_or(&0) as f64;
                let idf =
                    (1.0 + (documents.len() as f64 - frequency + 0.5) / (frequency + 0.5)).ln();
                score += idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * lengths[i] as f64 / avg));
            }
        }
        if score > 0.0 {
            ranked.push(Ranked {
                record: d.record.clone(),
                score,
            });
        }
    }
    ranked.sort_by(|a, b| b.score.total_cmp(&a.score).then(a.record.cmp(&b.record)));
    ranked.truncate(200);
    Ok(ranked)
}
pub fn semantic(query: &[f64], documents: &[Document]) -> Result<Vec<Ranked>, &'static str> {
    if query.is_empty() || query.len() > 4096 || documents.len() > 25000 {
        return Err("semantic-budget");
    }
    let valid = |v: &[f64]| {
        v.len() == query.len()
            && v.iter().all(|x| x.is_finite())
            && (v.iter().map(|x| x * x).sum::<f64>() - 1.0).abs() <= 1e-8
    };
    if !valid(query) {
        return Err("normalized-vector-required");
    }
    let mut ranked = vec![];
    for d in documents {
        let v = d
            .embedding
            .as_ref()
            .ok_or("embedding-coverage-unavailable")?;
        if !valid(v) {
            return Err("normalized-vector-required");
        }
        ranked.push(Ranked {
            record: d.record.clone(),
            score: query.iter().zip(v).map(|(a, b)| a * b).sum(),
        });
    }
    ranked.sort_by(|a, b| b.score.total_cmp(&a.score).then(a.record.cmp(&b.record)));
    ranked.truncate(200);
    Ok(ranked)
}
pub fn fuse(
    lexical: &[Ranked],
    semantic: &[Ranked],
    graph: &[RecordRef],
    exact: &[RecordRef],
) -> Result<(Vec<RecordRef>, Vec<RecordRef>), &'static str> {
    let mut scores = BTreeMap::new();
    for (ranking, weight) in [
        (
            lexical.iter().map(|r| r.record.clone()).collect::<Vec<_>>(),
            1.0,
        ),
        (semantic.iter().map(|r| r.record.clone()).collect(), 1.0),
        (graph.to_vec(), 0.5),
    ] {
        let mut seen = BTreeSet::new();
        for (i, r) in ranking.into_iter().enumerate() {
            if !seen.insert(r.clone()) {
                return Err("duplicate-ranked-id");
            }
            *scores.entry(r).or_insert(0.0) += weight / (61.0 + i as f64);
        }
    }
    let exact: BTreeSet<_> = exact.iter().cloned().collect();
    if exact.len() > 20 {
        return Err("exact-evidence-reserve-budget");
    }
    let mut all: Vec<_> = scores
        .into_iter()
        .filter(|(r, _)| !exact.contains(r))
        .collect();
    all.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    let mut result: Vec<_> = exact.into_iter().collect();
    result.extend(all.into_iter().map(|(r, _)| r));
    result.truncate(40);
    let mut generation = result.clone();
    generation.truncate(20);
    Ok((result, generation))
}
#[cfg(test)]
mod tests {
    use super::*;
    fn d(id: &str, text: &str) -> Document {
        Document {
            record: RecordRef {
                id: id.into(),
                revision: "r:1".into(),
            },
            text: text.into(),
            embedding: Some(vec![1.0, 0.0]),
        }
    }
    #[test]
    fn unicode_ties_and_exact_lane() {
        assert_eq!(
            tokens("STRAẞE ﬁber Ａ＿Ｂ ١").unwrap(),
            vec!["strasse", "fiber", "a", "b", "١"]
        );
        let docs = vec![d("b", "steel"), d("a", "steel"), d("c", "plastic")];
        let ranked = lexical("steel", &docs).unwrap();
        assert_eq!(ranked[0].record.id, "a");
        assert_eq!(semantic(&[1.0, 0.0], &docs).unwrap()[0].record.id, "a");
        let exact = RecordRef {
            id: "exact".into(),
            revision: "r:1".into(),
        };
        assert_eq!(
            fuse(&ranked, &[], &[], &[exact.clone()]).unwrap().1[0],
            exact
        );
    }
}
