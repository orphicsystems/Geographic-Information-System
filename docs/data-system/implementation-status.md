# D1 implementation evidence

D1 inputs in `design-inputs/` remain the governing design; they are not acceptance evidence.

Implemented and locally tested: existing-canonical-codec manifest construction,
empty leaves, typed ordering, duplicate refusal, 512-entry and dual 512-KiB limits,
fanout 128 and height limit; exact semantic projection field whitelist; prerequisite
closure with explicit admission/receipt/availability clocks, current access and
epoch fence; deterministic NFKC/casefold/alphanumeric BM25 (1.2/.75), normalized
cosine and RRF (60; 1/1/.5), exact-ID reserve before 40/20 candidate limits.

SciPy 1.16.3 CPU reference has dense component solves up to 256 and seeded sparse
SA solves above, up to 16 nonconstant modes, connected components, isolate handling,
parallel-edge existence semantics, retained self-loop lineage, independent finite,
symmetry, orthogonality and residual checks, and boundary-degeneracy refusal.
Registered through the existing NCP operation registry as
`wls.spectral-reference.v1`; it is not enabled as a retrieval branch. Linux CPython
3.12 wheel is hash pinned. There is no benefit claim or adjudicated benchmark.

`services/retrieval-engine` contains the Petgraph 0.8.3 StableDiGraph implementation,
private index maps, deterministic incoming/outgoing CSR, parallel edge references
and bounded typed directed/reverse expansion. Dependency download failed at the
managed proxy; this crate is explicitly outside the qualified workspace until its
pinned dependencies and tests can run. Its source is unqualified, not a release
artifact. It does not accept raw unfiltered Ledger rows.

Still open: production retrieval request/result contract and service wiring,
registered ontology/role/profile resolution, strict cross-language manifest vectors,
time-state automata, full Ledger-backed eligibility and current-policy attestation,
model/embedding profiles, lexical/semantic index persistence, delivery/reopen/page
fences, exact evidence packet/token budgeting, complete contradiction and source
independence semantics, PostgreSQL/PostGIS migration qualification, 120 genuinely
adjudicated questions and 40 adversarial retrieval fixtures. Large benchmarks
remain gated on resource review. No new graph database or alternate journal exists.
