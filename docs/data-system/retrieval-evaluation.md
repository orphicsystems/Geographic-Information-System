# Grouped retrieval qualification evaluator

`tools/evaluate_retrieval.py DATASET_JSON RESULTS_JSON` scores explicit bounded
files and prints an offline qualification report. It does not run retrieval,
models or NCP analyses, acquire evidence, admit records, change branch activation,
or create a competing journal. Files use strict UTF-8/duplicate-key/depth checks
and the unchanged 1 MiB limit. Exact source/configuration and input/result digests
remain separate from canonical, occurrence, verification or decision identities.

The required genuine adjudicated question set is not present. Unit fixtures
generate synthetic contract cases only; their perfect declared labels are not
retrieval-quality, source-rights, scientific or decision-usefulness evidence.

## Dataset contract

The closed `wls.retrieval-benchmark-set.v1` contains provenance (synthetic-contract
or owner-adjudicated), frozen_configuration_ref, requested_baselines, cost_unit
and exactly 120 cases. B0/B1/B2 must be requested; B3 is optional and remains
disabled in the product. Each split has exactly forty cases, eight for each of
identifier, multi-hop, temporal, scope-negation and insufficiency. No automatic
configuration selection or fitting on validation/held-out cases occurs.

Each case carries case_id, split/category, group_refs (source-family, entity,
time, near-duplicate), cutoff, record_pool, allowed/relevant/mandatory refs,
expected_disposition, judgment_refs, input_manifest_digest, request_digests per
requested baseline, and budget_profile_ref. Pool entries bind exact ID/revision,
received_at, available_at and admitted_at (unknown can remain null). Allowed
records require consistent known clocks at/before cutoff. Relevance/mandatory
sets cannot include forbidden or future records. Group sharing across splits
refuses; labels are not independent proof that grouping is scientifically adequate.

## Results and measures

The closed `wls.retrieval-benchmark-results.v1` binds dataset_digest,
frozen_configuration_ref and run receipts. Every provided baseline must include
every case exactly once; missing whole baselines remain explicit. Each run binds
case_id/baseline, declared request/input digests and matched budget, candidates
(at most twenty), citations, model_exposed and delivered sets, operation/answer
status, checks, latency_ms, peak_memory_bytes, cost_decimal and evidence_refs.
No receipt can claim a complete answer from a noncomplete operation.

The four checks are citation_correctness, scope_negation, answer_correctness and
completeness_disclosure, each pass/fail/unreviewed. They require actual scoped
review evidence before genuine qualification; identifier syntax is not a review.
The evaluator does not infer these judgments from relevance or a model score.

The report preserves numerator/denominator for recall@20, precision@20, mandatory
coverage, correct abstention, abstention rate and reviewed checks. An unavailable
receipt contributes no retrieved evidence to end-to-end recall; status counts
remain separate. Deliberate insufficiency is not the same as runtime unavailability.
Unreviewed checks do not become passes; empty denominators are null. Forbidden,
future and forbidden model exposure are counted across all exposed sets, without
double-counting the same revision within one run. This checks declared allowlists,
not production current ACLs, source authenticity or unrecorded model influence.

Intervals use connected declared groups and a pinned 256-replicate seed-zero
percentile cluster bootstrap, nominal 95% coverage. One cluster or insufficient
valid replicates yields no interval. Group IDs alone do not prove independence;
synthetic intervals are conditional algorithm tests, not population guarantees.
Latency p50/p95 use measured values and nearest rank, with measured/total counts.
Peak memory and exact decimal cost retain unit and measurement coverage. Missing
measurements stay unknown, never zero, and no currency conversion is inferred.

Every report explicitly leaves independent adjudication unverified, branch
activation unauthorized and release_accepted=false. Genuine Ledger-backed judgment
qualification, collection of actual B0–B3 receipts, task-specific benefit thresholds,
model generation, named hardware/cost and the complete D1 benchmark remain open.
