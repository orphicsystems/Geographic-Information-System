# Retained temporal profile

`wls:retrieval-temporal-cpu.v1` is an additive bounded backend profile. Existing
`wls:retrieval-cpu.v1` behavior is not silently widened. Both use the unchanged
closed retrieval request/result wire schemas, the same native Ledger/Data Intake/
NCP substrate, and current access/purpose/index publication fences. No read runs
science, downloads a model or creates a canonical record.

## Role-qualified valid time

Valid-at queries require an explicit knowledge cutoff and effective instant.
Every selected root is a world-valid subject; only prerequisite roles marked
`world_valid_required` in the pinned four-role registry also require that predicate
on their domain subjects. Artifacts, ontology, policy and execution records are
not world-validity subjects. They still require historical availability and
current rights, purpose and access. An old historical prerequisite can therefore
support a current assertion when its role explicitly permits it.

The immutable record metadata can declare `dependencyRoles`, an exact mapping of
its `inputRefs` to the registered derived-from, extracted-from, execution-input or
model-input role. Unmapped ordinary dependencies retain derived-from semantics;
unknown roles, partial maps and use under an older profile refuse. The combined
computational dependency graph stays acyclic; domain relationship cycles remain
separate.

Node/relation native v1 effective_from/effective_to fields are preserved. Their
existing null-end convention is explicitly open. An optional metadata companion
`wls.retrieval-validity.v1` binds exactly the native start/end and distinguishes a
declared end, declared-open end and unknown end. Unknown never becomes infinity.
Intervals are half-open; an unknown required boundary excludes exact validity and
makes coverage partial. A required argument/registry with an ineligible world
prerequisite refuses rather than silently narrowing an explicit plan.

World selection and prerequisite pruning happen before lexical/vector/graph
features. Necessary historical prerequisites remain in the manifest, not the
search corpus. Unrelated domain roots admitted after the cutoff do not enter an
earlier projection or change its semantic identity. A required late dependency
still refuses. Current-retained uses the explicitly supplied retained cutoff;
it does not authorize present access or imply source-known time. Uncertain
possible-match branches and the general interval/transform matrix remain open.

## Owner-prepared chronological paths

`wls.read.chronological-paths.v1` is distinct from
`wls.read.temporal-join.v1` (simultaneous half-open overlap). Preparation uses the
existing owner-only `tools/prepare_read_analysis.mjs` and
`wls.retained-read-analysis-request.v1`. Bind observations to separately retained
scientific artifacts of schema `wls.read-analysis-event.v1`, with exactly:

- record_ref, source_ref and target_ref: independently resolved Ledger domain
  records and direct input dependencies;
- departure and arrival: strict UTC-second instants or explicit null;
- event_status: reported, planned or estimated; the requested single status is
  retained, never promoted to verified physical movement.

The event artifact also has its schema field. The request bindings name at most
32 observation artifacts and a null quantity basis. Parameters are source_ref,
target_ref, start_at, end_at, max_hops (1–3) and event_status. The horizon is
half-open; arrival must follow departure. Waiting is allowed; a connection cannot
depart before the preceding arrival. Node revisions must agree exactly.

The worker retains simple-path history and arrival state, without earliest-arrival
dominance or an assumed FIFO theorem. It permits at most 512 states and 256 paths.
Unknown times and omitted hop/state/path frontiers produce partial coverage, not a
complete negative. This does not establish causality, route safety, delivery time,
source-known time or a recommendation. Reported times remain documented assertions.

TemporalJoin AST arguments still name an immutable occurrence_ref; the request
explicitly permits the chronological operation under the new temporal contract.
The reader independently resolves the original inputs, verifies native seals and
bindings, and Rust checks exact membership/digest/schema/coverage again. Packet
assembly retains the original operation/execution/result/native digest and input
closure. Reopening performs no execution; explicit owner replay has a new native
occurrence/result identity, and cancellation retains a sealed refusal.
