# WLS spectral backend decision and source review

Prepared 18 October 2026, America/Toronto. Research and proposed qualification decision, not implemented or benchmarked software.

## Executive decision

Keep the evidence store independent of the numerical library. Use Ledger-owned durable records and artifacts; Rust/Petgraph for typed, snapshot-local graph processing; explicit, versioned sparse operators for analysis; and interchangeable numerical workers. A spectral embedding is a derived artifact, not the graph's identity, storage format or sole retrieval index.

**Do not adopt any of the eight proposed crates as an unqualified all-in-one spectral engine.** Several provide useful pieces, but source inspection reveals real mathematical or scaling mismatches. A crate advertising eigenvalues, a CSR parameter, or Petgraph interoperability is not enough.

### Recommended coupling

1. Rust constructs a policy-qualified graph view with canonical-ID mappings and exact relation/time semantics.
2. An explicit WLS operator recipe converts that view into immutable CSR and component metadata. This step owns parallel-edge, self-loop, directedness, weighting and isolate conventions. It is not delegated to an arbitrary library default.
3. NCP dispatches a registered numerical worker using bounded immutable inputs. Python/SciPy is the initial independent CPU reference candidate, not the storage authority or an irrevocable production choice.
4. Qualify a native Rust backend independently. Direct faer and its matrix-free Krylov–Schur APIs merit evaluation, alongside sparse operator storage such as sprs. The inspected faer 0.24.4 implementation has an explicit panic branch when its effective subspace dimension reaches n; bounded dense fallback and boundary tests are prerequisites, as detailed in the final appendix. lapl's sparse path is an experimental comparison, not an automatic dependency.
5. Validate returned eigenpairs against the original operator in a separate acceptance step. Store accepted numerical artifacts and provenance through existing authority, then use them only as optional retrieval candidates or analytical views.
6. Bevy and the web map consume bounded results. They do not run unrestricted Python, rebuild the graph for each frame, or claim an inferred cluster proves a business relationship.

## Candidate disposition

| Candidate | Useful contribution | Proposed WLS disposition |
|---|---|---|
| lapl, inspected main 0.2.0 | Focused graph construction and genuinely sparse iterative embedding path | Experimental wrapper only; distinguish main commit from published release; add input, residual and convergence contract |
| scirs2-graph 0.6.5 | Broad graph algorithms | Defer spectral backend: weighted-degree and normalized-mode correctness issues in inspected implementation |
| RustyGraph, inspected main 0.5.1 | Time-series visibility graphs, graph conversion | Optional domain adapter if needed; not a low-Laplacian-eigenpair engine |
| neco-spectral 0.2.0 | Generalized eigenproblem interface, residual/eigenspace metadata | Small dense reference candidate only; CSR input does not prevent densification; gate convergence |
| lau-spectral-graph-agent 0.1.0 | Dense spectral demonstrations, heat-kernel ideas | Reference concepts only: duplicate-edge operator inconsistency and Cheeger-convention issues |
| spectral-graph-v2 0.1.0 | Small experimental graph heuristics | Do not adopt runtime; advertised concepts are not general spectral/semantic-learning guarantees |
| spectral-prosody 0.1.1 | Speech/music graph modeling | Not a WLS backend; inspected algebraic-connectivity path selects the wrong spectral end |
| resonance-spectral-gap 0.1.0 | Fixed-graph exact structural calculation | Potential known-spectrum fixture, not an arbitrary graph solver |

The detailed reviews below pin sources, versions, licenses and evidence. Findings are static source analyses, not executed regression results. They do not establish that every API in a package is defective, or that a project is abandoned. No package was installed or built for this comparison.

## Alternatives worth qualifying

- **faer 0.24.4:** dense self-adjoint eigendecomposition and matrix-free Krylov–Schur APIs make it a direct native candidate. Sparse factorizations and iterative eigensolvers are different APIs; qualify the exact one. Default Rayon/global parallelism must be constrained. [Official crate docs](https://docs.rs/faer/0.24.4/faer/) and [matrix-free modules](https://docs.rs/faer/0.24.4/faer/matrix_free/index.html).
- **sprs 0.11.6:** sparse CSR/CSC storage, products and related operations. Useful as an operator representation, not by itself a verified low-eigenpair solver. Avoid keeping duplicate sprs/faer/Petgraph matrices unless the adapter benefit justifies copying. [Official docs](https://docs.rs/sprs/latest/sprs/).
- **SciPy eigsh/eigh:** explicit reference implementations with independent input/residual validation. For low modes use the correct spectral target; do not use the default largest-magnitude selection. Sparse k must be smaller than n; nonconverged partial pairs are not accepted as successful WLS analysis. [eigsh contract](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.eigsh.html).

No speed, memory or accuracy winner has been measured. Select production providers using the exact WLS operators and target hardware, not general package benchmarks. A Python call may invoke compiled numerical kernels; a Rust API may also use native dependencies. Language labels alone do not establish implementation provenance, determinism, safety or performance.

## Required qualification sequence

1. Freeze the operator contract and fixtures before comparing implementations: weighted two-node graph, irregular star/path, bipartite graph, duplicates, loops, isolates, disconnected components, repeated eigenvalues and invalid values.
2. Check finiteness, symmetry, nonnegative weights, weighted degrees, row sums, component count and kernel conventions. Signed or directed operators require different explicit profiles.
3. Check the requested part of the spectrum, normalized original-operator residuals, orthogonality and complete repeated-eigenvalue boundary handling. Compare invariant subspaces, not raw vector signs or bases.
4. Enforce allocation, thread, iteration, queue, wall-time and cancellation budgets before execution. A dense n-by-n f64 matrix alone uses 8n² bytes; implementations may make multiple copies.
5. Verify cross-language serialization and ID mappings. Petgraph 0.6 types cannot be silently treated as 0.8.3 types; bridge stable edge records, not process-local node indices.
6. Record exact source/lockfile, feature set, runtime, BLAS/parallel settings where applicable, seed, input/operator digest, status and diagnostics. Inspect transitive licensing/build/native dependencies before activation.
7. Separately benchmark retrieval utility. Better eigenpair residuals do not demonstrate better RAG answers. Keep the lexical/structured/typed-graph baseline available when the optional spectral branch fails or adds no demonstrated benefit.

## Detailed source review: general-purpose candidates

# WLS Rust spectral core review

Source inspection: 2026-10-19 UTC. No installation, compilation, benchmarks, or tests executed. Findings concern inspected implementation, not advertised performance. Target: retain Petgraph 0.8.3; bounded CPU real-symmetric spectral worker; SciPy as independent reference. A sparse input type is not proof of sparse execution.

## Decision summary

- **lapl: selective reuse / experimental wrapper, not default numerical backend.** The sparse module really avoids n² matrices, but offers a fixed-iteration approximate embedding rather than certified eigenpairs. Dense/faer entry point still allocates dense n² matrices.
- **scirs2-graph: defer spectral backend.** Version 0.6.5 has material weighted-degree and normalized-kernel inconsistencies, dense allocation, and no final Ritz residual acceptance in its Lanczos path. Matching Petgraph version does not resolve these.
- **RustyGraph: defer for this task.** Specialized visibility-graph frontend. Its spectral helper is dominant adjacency power iteration, not smallest Laplacian eigenpairs.
- **neco-spectral: possible small dense generalized-eigen reference/wrapper; defer sparse production use.** CSR is densified, full dense EVD is used, and bisection's unshifted iteration has a different spectral-target issue. Its faer adapter has useful residual/eigenspace metadata worth emulating.

## lapl

### Pin and dependencies
Inspected main commit [e7f67388e71918aa61ed3c1141a937ebc1a2b1d0](https://github.com/arclabs561/lapl/commit/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0), dated 2026-10-09; manifest version 0.2.0. Published 0.2.0 was created 2026-07-05: do not assume later main fixes exist in that release. [Registry metadata](https://crates.io/api/v1/crates/lapl/0.2.0). Published checksum 16057b63aa7dafc28fcff83f75f7fa4c8f26c54b14dfa89890a51e2cad6da4a0.

[Manifest](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/Cargo.toml): MIT OR Apache-2.0; Rust 1.75 declared; ndarray 0.16, thiserror 2; optional faer 0.23.2, Petgraph 0.6, Rayon 1.10. Default features empty. Native Petgraph adapter is not type-compatible with 0.8.3. Convert through explicitly mapped edge data instead of pulling its graph API into WLS.

### Actual algorithms and contracts
[Core source](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/src/lib.rs): `spectral_embedding(&Array2<f64>, k, &SpectralEmbeddingConfig)` computes normalized Laplacian densely first. Default small n≤64 uses Jacobi; larger without faer uses 50 orthogonal iterations on 2I−L then Rayleigh–Ritz. With faer, n≤512 uses full dense self-adjoint EVD, larger uses partial self-adjoint Krylov–Schur, but builds a dense faer matrix too. The partial path is explicitly sequential and checks converged-pair count, returning an error if insufficient; it does not expose useful partial pairs. Jacobi cap returns current estimates silently. Config's 'sweeps' count individual rotations, and maximum-pivot scan repeats across n² entries; do not accept a blanket O(n³) claim for this implementation without measurement.

[Sparse source](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/src/sparse.rs): `CsrAdjacency::from_undirected_edges` and `spectral_embedding_sparse` truly use sparse batched operator application, O(nnz + n*r + r²) working structures apart from construction copies, with r=k+skip_first. Fixed iteration count, modified Gram–Schmidt, Rayleigh–Ritz rotation; no residual stopping or returned eigenvalues/status. Default row normalization changes eigenvectors into a clustering embedding: disable it before residual/orthogonality checks.

Construction deliberately drops self-loops and merges parallel edges by maximum, not sum. It checks endpoint bounds, but does not reject NaN, infinity or negative weights. Dense normalized construction includes only positive adjacency entries but degrees sum all entries; sparse application includes signed weights. Thus signed input produces inconsistent semantics across paths. Reject it upstream for initial worker.

Isolated nodes receive normalized L diagonal 1, unlike a convention that preserves zero modes for isolates; checked dense API rejects nonpositive degree. A disconnected graph has multiple trivial modes, while skip_first removes only one. Directed adjacency is possible in the Petgraph converter, but is not thereby valid for symmetric eigensolvers. Separate directed_laplacian exists; do not silently substitute it into the initial real-symmetric contract. Empty/k=0 behavior is special; invalid dimension otherwise errors. Adapter assigns parallel weights rather than accumulating them.

### Tests and limitations
Repository includes unit tests plus [spectral oracle](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/tests/spectral_oracle.rs), [approximate oracle](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/tests/approximate_spectral_oracle.rs), [Rosetta](https://github.com/arclabs561/lapl/blob/e7f67388e71918aa61ed3c1141a937ebc1a2b1d0/tests/rosetta_lapl.rs), component-count and NaN tests. Their existence is not evidence this checkout passes. No target-platform build verified, no independent benchmark measured. Use this as an algorithm/prototype reference, or pin the actual commit and build a validation/status layer before adoption.

## scirs2-graph 0.6.5

[Manifest](https://docs.rs/crate/scirs2-graph/0.6.5/source/Cargo.toml): Apache-2.0; Petgraph 0.8.3, scirs2-core 0.6.5. Core dependency explicitly enables parallel, simd, random, array even when graph's default features are disabled. Own defaults include std/sysinfo. Broad library footprint includes serde, parking_lot, ordered-float, sysinfo and optional GPU stacks. No blanket bounded-thread assurance follows from its graph feature flags.

[Public spectral implementation](https://docs.rs/crate/scirs2-graph/0.6.5/source/src/spectral.rs), [graph representation](https://docs.rs/crate/scirs2-graph/0.6.5/source/src/base/graph.rs): `laplacian`, `algebraic_connectivity`, `spectral_radius`, `spectral_clustering`, parallel variants. Uses wrapper Graph rather than a bare WLS Petgraph. Laplacian allocates adjacency, f64 adjacency copy, and dense result. Internal small-eigenpair solver accepts Array2, not sparse operator, and is private.

**Weighted correctness blocker:** adjacency_matrix stores edge weights, but degree_vector returns neighbor counts as usize. Standard L therefore uses count-degrees minus weighted adjacency. For a two-node edge of weight 2, inferred result is [[1,−2],[−2,1]], not weighted Laplacian [[2,−2],[−2,2]]. This is directly inferable from source, not an executed test. Parallel edges are assigned rather than summed in adjacency.

**Normalized correctness blocker:** Lanczos initialization hardcodes first pair (0, constant vector) for all requested Laplacian types. For normalized L on an irregular positive-degree graph, the kernel is proportional to sqrt(weighted degree), not constant. RandomWalk option is generally nonsymmetric but shares the symmetric Lanczos route. Isolates get diagonal 1 in normalized L, conflicting further with hardcoded zero pair.

Solver is sequential deflated Lanczos per eigenpair, full reorthogonalization, tridiagonal QL with a 50-iteration per-eigenvalue failure, reconstructing Ritz vectors. Basis length min(n,20) at n≤10, min(n,100) otherwise. No final original-matrix residual test before returning success from the inspected deflated core. No caller tolerance/iteration/partial result contract through clustering. Empty graph errors. Signed/directed policies must be externally separated; no evidence supports treating these variants interchangeably.

Tests in same source cover Laplacian examples, path algebraic connectivity, deterministic behavior, tridiagonal known spectrum, two-cluster recovery, and parallel clustering. These do not prove weighted/irregular normalized correctness. Do not repeat source's 'production-ready' language as validation.

## RustyGraph

Inspected [commit 16ffd1ebed2e7b3dfa46b99c86a680ef3e627db5](https://github.com/PaulMagos/rustygraph/commit/16ffd1ebed2e7b3dfa46b99c86a680ef3e627db5), dated 2026-09-30, manifest 0.5.1. [Manifest](https://github.com/PaulMagos/rustygraph/blob/16ffd1ebed2e7b3dfa46b99c86a680ef3e627db5/Cargo.toml): MIT, edition 2021. Default parallel/csv-import/simd, optional Petgraph 0.6 and ndarray 0.16; optional PyO3 0.23/NumPy 0.23, HDF5, Polars, Arrow/Parquet. macOS target dependencies include metal/objc. Avoid broad feature bundles merely to obtain a spectral helper.

[ndarray integration implementation](https://github.com/PaulMagos/rustygraph/blob/16ffd1ebed2e7b3dfa46b99c86a680ef3e627db5/src/integrations/ndarray.rs): converts to dense adjacency/Laplacian; `dominant_eigenvalue(iterations)` starts from normalized ones, performs fixed power iterations on adjacency, returns Rayleigh quotient only. No smallest-Laplacian eigenvectors, eigenbasis, residual certification, or convergence status. Empty graph returns 0. `graph_energy_approx` computes sqrt(trace(A²)), not exact graph energy, and performs dense matrix multiplication. These are ancillary analytics, not a replacement for eigsh/eigh. Signed/directed/bipartite or zero-gap problems require extra analysis; no solver success contract guards them.

Repository has visibility/property/regression tests and matrix-conversion unit tests; no verified partial-spectrum acceptance suite. Native Petgraph 0.6 converter is version-incompatible with 0.8.3. Retain only if WLS separately needs time-series visibility-graph generation, then couple through edge data. No speedups asserted here.

## neco-spectral 0.2.0

[Manifest](https://docs.rs/crate/neco-spectral/0.2.0/source/Cargo.toml): MIT, Rust 1.82 declared. Exact sibling dependencies neco-eigensolve=0.2.0, neco-eigensolve-faer=0.1.0, neco-generalized-eigen=0.1.0, neco-kmeans=0.1.0, neco-linear-types=0.1.0, neco-sparse=0.2.0. No Petgraph integration needed: map to its CSR. Published manifest points to neco-crates; eigensolver adapter points to neco-algebra, so audit release sources rather than assuming one repository covers every package.

[Clustering source](https://docs.rs/crate/neco-spectral/0.2.0/source/src/spectral.rs): `spectral_cluster(&CsrMatrix<f64>, cluster_count, EigensolveConfig, max_kmeans_iterations)` returns assignments, embedding, convergence and kmeans iterations. Validates square, nonempty, finite, exact symmetry. Degree is weighted row sum. However **allocates a dense n*n Vec immediately, and pushes every Laplacian entry through COO before CSR**. At least O(n²) space/time before EVD; zero-pruning behavior cannot remove that initial cost.

Forms generalized Lx=λDx, using mass=1 for nonpositive degree. Isolates therefore retain zero stiffness with positive surrogate mass. Negative finite symmetric edges are not explicitly rejected, so signed semantics remain unsupported for WLS's nonnegative normalized-Laplacian contract. Empty input errors. Eigenmode request must equal cluster_count. No external process cancellation or memory budget exposed.

[faer adapter source](https://docs.rs/crate/neco-eigensolve-faer/0.1.0/source/src/lib.rs), [manifest](https://docs.rs/crate/neco-eigensolve-faer/0.1.0/source/Cargo.toml): faer 0.24 with defaults disabled, std/linalg enabled. Converts dense stiffness, computes dense mass Cholesky, explicitly inverse lower triangle, congruence transform, then full self-adjoint EVD. Selects low modes after full solve. It checks residuals and records convergence/iteration-limit status; clustering still runs and returns even if that status is not converged, so wrapper must gate acceptance.

Important positive design: groups nearby eigenvalues into eigenspaces using absolute+relative tolerance, retains the complete boundary group even if mode count exceeds requested count, and canonicalizes individual vector signs. Do not assume embedding width equals cluster_count. Sign canonicalization does not canonically fix rotations within repeated eigenspaces. Compare subspaces/projectors, not raw vectors.

[Separate bisection source](https://docs.rs/crate/neco-spectral/0.2.0/source/src/graph_partition.rs): `spectral_bisect(&[Vec<usize>])`, `recursive_partition`, KL refinement. Handles n≤1 and splits disconnected components first. Connected path uses up to 256 unshifted normalized-adjacency power iterations projected against sqrt(degree), then median partition. This selects by eigenvalue magnitude, not algebraic order; on bipartite graphs a −1 high-frequency mode can dominate. It is not a general verified Fiedler solver. Bad adjacency indices can panic; no weighted input. This algorithm is distinct from spectral_cluster's dense faer route.

Tests include two/three-cluster examples, positive weight-scale invariance, isolated shape, relabeling partition, invalid count/symmetry; bisection tests include path balance and bridge cuts. These are useful but do not establish sparse scale or general eigentarget correctness. Adapter's residual/eigenspace interfaces are worth reusing conceptually, but importing the entire cluster stack is not necessary for WLS eigenpairs.

## Required wrapper contract before any reuse

1. Keep WLS Petgraph 0.8.3 as the working graph representation, not the canonical evidence authority. Build explicit dense node-index mapping, sum or reject parallel edges according to declared semantics, define self-loop convention, reject nonfinite/signed/asymmetric input for initial symmetric worker.
2. Define zero/isolate and disconnected policy before eigenvectors. Component-aware zero-mode handling; never blindly remove exactly one mode. Normalize only for downstream clustering, not for raw eigenpair certificates.
3. Budget n, nnz, k, workspace and threads before allocation; dense n² f64 matrix alone costs 8n² bytes, with implementations above making several copies. Bound iterations/restarts and add cancellation at worker boundary.
4. Return operator definition, eigenvalues, raw vectors, residuals, orthogonality, tolerance, iteration count, convergence/partial status, component metadata, and reproducibility seed/version. Reject silent cap estimates; retain partial results distinctly if useful.
5. Cross-check small known graphs, weighted two-node, irregular stars/paths, disconnected/isolated/empty, bipartite, duplicate edges, relabeling, invalid weights and repeated eigenvalues against independently specified SciPy computations. Compare eigenvalues and invariant subspaces with residuals, not exact eigenvector entries.
6. Pin version/commit plus Cargo.lock; validate target builds/MSRV/transitive licenses and bounded threading. No complete transitive FFI/build/license audit or executed regression evidence was obtained in this read-only review.

## Detailed source review: specialized candidates

# WLS: source review of four specialized spectral crates

Reviewed 2026-10-19. Recommendation: keep Petgraph as the typed graph owner and use a separate, optional numerical backend. None of these four should be the production WLS numerical backend as presently published. Some are useful algorithm sketches or small exact test fixtures. This is source inspection, not executed tests, a full security audit, or a benchmark.

## Evidence and reproducibility

Read official crates.io API metadata and downloaded the published crate archives for static inspection; no crate was built, installed, or executed. Where web-index retrieval failed, direct read-only HTTPS retrieval succeeded. Inspect the exact published versions, not an unpinned repository branch.

- lau-spectral-graph-agent **0.1.0**, published 2026-05-31, only release returned; MIT OR Apache-2.0; normal dependencies serde 1 with derive, serde_json 1, rand 0.9. [Metadata](https://crates.io/api/v1/crates/lau-spectral-graph-agent), [published source](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/), [declared repository](https://github.com/SuperInstance/lau-spectral-graph-agent).
- spectral-graph-v2 **0.1.0**, published 2026-05-29, only release returned; MIT; empty dependency section, so zero direct dependencies is verified. No repository field in the published manifest. [Metadata](https://crates.io/api/v1/crates/spectral-graph-v2), [source](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/).
- spectral-prosody **0.1.1**, published 2026-06-08 after 0.1.0 on June 7; MIT; serde 1 with derive. [Metadata](https://crates.io/api/v1/crates/spectral-prosody), [source](https://docs.rs/crate/spectral-prosody/0.1.1/source/), [declared repository](https://github.com/SuperInstance/spectral-prosody).
- resonance-spectral-gap **0.1.0**, published 2026-02-19, only release returned; MIT; Rust 1.75 declared; num-rational 0.4, num-integer 0.1, num-traits 0.2; pretty_assertions 1.4 is dev-only. [Metadata](https://crates.io/api/v1/crates/resonance-spectral-gap), [source](https://docs.rs/crate/resonance-spectral-gap/0.1.0/source/), [repository](https://github.com/Paraxiom/resonance-spectral-gap).

All listed versions were non-yanked when inspected. These release histories are maintenance facts, not proof of abandonment or production readiness. Repository maintenance/CI and target-platform compatibility were not independently audited. License statements are manifest declarations; preserve applicable notices if copying source.

For a reproducible evaluation use exact `=version` pins above plus Cargo.lock. Published checksums from crates.io:

- lau: a45d1eb7f553cc53193b9a0207c0fd99ebeaab34aca77eb033f1bb562232ca6d
- v2: 1529839fdad214d78279e3c5c371581bac51f9cf302d69753b6d24fcbe97c5f4
- prosody: b2c3a3764a949369be591e01517958694843f79f12c1d0c8e99c54a6a43842b3
- resonance: ab06d20d97d7b5da386b213f72a287ac38e77cc602553d63180754701d8d3ecf

## 1. lau-spectral-graph-agent: real primitives, unsafe mathematical coupling

Actual APIs include Graph, DenseMatrix, Spectrum::from_graph_laplacian, from_graph_normalized_laplacian, spectral_gap, fiedler_vector, CheegerInvariant, and GraphWave.

[graph.rs](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/src/graph.rs) stores adjacency lists, but materializes dense Vec<Vec<f64>> adjacency, degree, and Laplacian matrices. The solver is not sparse. add_edge appends without validating finite nonnegative weights or duplicate edges. Crucially, degree sums every duplicate, while adjacency_matrix assigns the last weight rather than summing. Adding the same unit edge twice yields diagonal degree 2 and adjacency weight 1: the resulting purported Laplacian no longer has zero row sums. WLS multiedges would require explicit aggregation before conversion.

[matrix.rs](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/src/matrix.rs) uses full dense Jacobi eigendecomposition with an absolute off-diagonal threshold 1e-12 and maximum 100*n*n rotations. Every rotation scans the upper triangle: the cap permits O(n^4) work, with O(n^2) storage. It returns values/vectors after the cap without convergence status or residual estimates. It checks squareness but does not enforce symmetry in eigendecomposition. Separate eigenvalues() uses Householder/tridiagonal QR for symmetric matrices and a nonsymmetric fallback explicitly unable to represent complex eigenvalues. These are not interchangeable general-purpose solver contracts.

[spectrum.rs](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/src/spectrum.rs) selects the sorted second eigenvalue and matching eigenvector, which is the right indexing for algebraic connectivity of a valid undirected nonnegative-weight Laplacian. However, fixed 1e-10 thresholds stand in for topology and scale-aware error assessment. Disconnected graphs have multiple zero modes; a second eigenvector is then not a unique useful partition direction.

[cheeger.rs](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/src/cheeger.rs) computes cardinality-normalized weighted boundary, exhaustively for n<=20 and via a Fiedler sweep above 20. The larger-graph result is an upper-bound candidate, not an exact minimum, despite the method name. cheeger_from_eigenvalue returns lambda/2 and sqrt(2*lambda), with no degree or Laplacian convention parameter. Its test couples that formula to the combinatorial Laplacian and cardinality expansion. That is not generally valid: for unweighted K10, lambda2=10 and cardinality expansion h=5, which exceeds sqrt(20). This explicit counterexample follows from the implementation's own definitions, without executing code. Distinguish normalized conductance bounds from combinatorial edge-expansion bounds.

[wavelets.rs](https://docs.rs/crate/lau-spectral-graph-agent/0.1.0/source/src/wavelets.rs) implements spectral heat kernels. multi_scale_embedding computes the heat-kernel diagonal at each scale, a useful heat-kernel-signature pattern. The GraphWave name alone does not establish the complete published GraphWave characteristic-function embedding algorithm. Full eigendecomposition remains dense.

Verdict: useful reference for API vocabulary, heat kernels, and small graph fixtures; reject unmodified runtime dependency for WLS. No typed-node/edge semantic layer, sparse solver, reliable convergence contract, or multiedge-preserving adapter is supplied.

## 2. spectral-graph-v2: zero dependencies, not zero risk

[core.rs](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/src/core.rs) explicitly stores a dense adjacency matrix. It implements combinatorial, normalized, and signless Laplacians, eigenvalues(), and eigen() through dense maximum-pivot Jacobi, absolute tolerance 1e-14, maximum 100*n*n rotations, and no convergence/error/residual return. from_adj accepts arbitrary shapes and symmetry, add_edge accepts arbitrary weights. No sparse backend or Petgraph adapter is present.

[spectral.rs](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/src/spectral.rs) provides Fiedler vectors, lambda2, lambda2/lambda_max termed conservation_ratio, eigenvalue cosine similarity termed alignment, and criticality via repeated solves after removing a node/edge. These can be experimental graph descriptors, not proofs of semantic conservation, team health, or graph equivalence. Cospectral nonisomorphic graphs preclude a spectrum-only identity test. cheeger_estimate is n*lambda2/(2*edge_count), not a verified sweep-cut conductance computation; weighted edges are counted, not summed, in its denominator.

[fibonacci.rs](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/src/fibonacci.rs) sets a hard-coded 1/phi health target. No source-level justification links that number to WLS quality. fibonacci_team documentation says groups are bridged, but build_fib_recursive creates within-group cliques and never adds a cross-group edge. For generation 2 it creates two isolated nodes. grow_team indexes k % group_a.len() without guarding an empty group: input graphs with fewer than two vertices produce an empty Fiedler vector, so adding an agent can panic. These are static source findings, not test-run claims.

[negative_space.rs](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/src/negative_space.rs) stores whole graph snapshots and failure strings. avoid uses equal vertex count, case-insensitive action-substring matching, and >80% overlap of indexed positive edges. It ignores weights and is not invariant to relabeling; empty graphs do not match. deadband only uses node count and a recorded ratio drop. This is a simple case-memory heuristic, not learned semantic constraints or counterfactual inference.

[adaptive.rs](https://docs.rs/crate/spectral-graph-v2/0.1.0/source/src/adaptive.rs) provides an EMA baseline with recent-range thresholds. Potentially reusable concept, but not calibrated anomaly detection or a statistically justified alert threshold.

Verdict: reject runtime coupling. Borrow only independently specified, tested metric or failure-ledger patterns. Keep any semantic rejection ledger in WLS's typed domain model, not floating-point graph heuristics.

## 3. spectral-prosody: domain mismatch and incorrect Fiedler selection

[prosody.rs](https://docs.rs/crate/spectral-prosody/0.1.1/source/src/prosody.rs) models time, energy, pitch, duration, and spectral centroid. Its kNN construction uses time/energy/pitch for neighbor selection and Gaussian temporal weights. Despite kNN, both edges and Laplacian are dense n*n matrices. This is a signal-specific frontend, not a general graph backend.

[rhythm.rs](https://docs.rs/crate/spectral-prosody/0.1.1/source/src/rhythm.rs) runs dominant power iteration plus rank-one deflation, default tolerance 1e-8 and 1000 iterations. Its convergence check is change in Rayleigh quotient, not eigenpair residual; exhaustion still returns Ok. It clamps negative eigenvalues to zero, potentially hiding numerical issues. No explicit orthogonal re-projection or zero-mode handling is exposed.

Critical correctness issue: algebraic_connectivity() asks for exactly two dominant eigenpairs, sorts those two ascending, then returns the second. For a general n>2 graph this does not recover the second-smallest eigenvalue. Sorting a truncated high-end spectrum does not turn it into a low-end spectrum. phrase.rs similarly labels the second of a truncated spectrum as a Fiedler vector. Thus reject even as a convenient Fiedler API, independently of its prosody-specific model.

Verdict: reject WLS runtime use. Speech segmentation could inspire a separate application frontend, but fix and independently validate numerical semantics before borrowing its algorithms.

## 4. resonance-spectral-gap: exact special-case certificate, not solver

[lib.rs](https://docs.rs/crate/resonance-spectral-gap/0.1.0/source/src/lib.rs) constructs a fixed 96-vertex Atlas, verifies its decomposition into two 48-vertex hemispheres, then three Q4 blocks per hemisphere. SpectralAnalysis::from_atlas uses known Q4 eigenvalues and exact 3x3 determinant checks with Ratio<i64>. It is not a generic arbitrary-matrix exact eigensolver and not a floating-point sparse iterative backend. Exact rational arithmetic here is bounded-machine-integer arithmetic, not arbitrary-precision proof machinery.

Important terminology: spectral_gap() deliberately means smallest positive eigenvalue, 1. The whole graph has two disconnected components and therefore two zero eigenvalues: its second-smallest eigenvalue/algebraic connectivity is zero. Whole-graph random walks do not mix between disconnected hemispheres. Do not import that positive-gap claim as WLS connectivity or whole-system mixing evidence.

Verdict: useful example of analytical block decomposition and exact known-spectrum fixtures. Do not add it to WLS production dependencies unless the application actually operates on that fixed Atlas graph.

## Coupling boundary recommended for WLS

1. Petgraph owns typed entities/relations and stable domain IDs. Numeric matrices are derived snapshots, never the authoritative semantics.
2. An explicit projection chooses relation types, directed-to-undirected policy, parallel-edge aggregation, self-loop convention, finite nonnegative weights, and combinatorial versus normalized Laplacian. Signed/directed relations require separate mathematical models, not silent casts.
3. Compute connected components topologically first. Treat zero modes componentwise. Specify isolated-vertex conventions and distinguish second-smallest eigenvalue from smallest positive eigenvalue.
4. Put dense reference solves and sparse low-eigenpair solves behind an optional backend interface. Return eigenvalues, vectors, residuals, orthogonality error, convergence status, iteration count, and solver/projection provenance. Enforce matrix-size limits before dense allocation.
5. Test paths, complete graphs, disconnected unions, isolates, repeated eigenvalues, weighted/multiedge projections, NaNs/infinities, and scaled weights. Compare subspaces rather than signed individual vectors for repeated eigenvalues. Require residual checks before downstream claims.
6. Use spectral output as exploratory ranking/partition evidence, not a substitute for typed constraints, causality, authority, or semantic equivalence.

No external communication or repository changes were made.

## Appendix: direct faer 0.24.4 matrix-free alternative

**faer is not dense-only.** The [matrix_free eigen module](https://docs.rs/faer/0.24.4/faer/matrix_free/eigen/index.html) exposes Krylov–Schur partial eigensolvers. [partial_self_adjoint_eigen](https://docs.rs/faer/0.24.4/faer/matrix_free/eigen/fn.partial_self_adjoint_eigen.html) takes output eigenvectors/eigenvalues, `&dyn LinOp<T>`, initial vector, tolerance, explicit `Par`, workspace and `PartialEigenParams`. [LinOp](https://docs.rs/faer/0.24.4/faer/matrix_free/trait.LinOp.html) requires dimensions, scratch planning, apply and conjugate-apply; sparse row/column matrices implement it. A custom operator over WLS-owned CSR can avoid both the Petgraph-version coupling and lapl's dense preparation.

**Target transformation:** this API targets largest magnitude, not smallest algebraic eigenvalues. For an explicitly defined nonnegative symmetric normalized Laplacian with spectrum in [0,2], use the sparse operator B=2I−L and transform μ back to λ=2−μ. For ordinary nonnegative combinatorial L, choose a justified upper bound c≥λ_max (e.g. 2*d_max for loopless weighted graph) and B=cI−L. These are proposed mathematical couplings, not a verified convenience API. Shifting is not shift-invert and may converge slowly for tightly clustered low eigenvalues. Preserve component/nullspace policy and independently check L-residuals.

**Verified implementation caveat, material to adoption:** [public wrapper source](https://docs.rs/crate/faer/0.24.4/source/src/operator/eigen/mod.rs) enforces effective max_dim=min(max(config.max_dim,64,2*k),n). [self-adjoint implementation](https://docs.rs/crate/faer/0.24.4/source/src/operator/self_adjoint_eigen/mod.rs) only implements the max_dim<n branch; its other branch explicitly panics. Therefore nonempty n≤64, or 2*k≥n, or an oversized requested subspace reaches the panic branch in this inspected version. A direct wrapper must route those cases to a bounded dense solver, and test the boundary before enabling. The scratch planner alone does not protect this condition. Do not advertise this as an unconditional drop-in.

The iterative source uses Lanczos projection, reorthogonalization, residual-based locking, restart limit, and sorts accepted pairs by descending magnitude. It copies the accepted prefix into outputs and reports its length as [n_converged_eigen](https://docs.rs/faer/0.24.4/faer/matrix_free/eigen/struct.PartialEigenInfo.html). Do not treat the unused output tail as valid. [Parameters](https://docs.rs/faer/0.24.4/faer/matrix_free/eigen/struct.PartialEigenParams.html) expose min_dim/max_dim/max_restarts, but do not expose actual restart count, residual array or cancellation callback. Default restart cap is 1000. Scratch contains n-by-subspace and subspace-squared buffers, not generally n² when max_dim<<n; the 64/2k floor must be included in budget accounting. Pass Par::Seq initially and ensure operator application does not independently spawn threads.

**Recommendation:** prototype a small direct faer adapter ahead of adopting lapl as WLS's spectral backend, because raw eigenpairs, converged-prefix count, explicit scratch and operator control fit the worker contract better. Keep it opt-in pending boundary/breakdown/repeated-eigenvalue/zero-operator tests, original-operator residual and orthogonality checks, dense fallback, cancellation design and SciPy parity. No build or execution was performed; no claim of production readiness or measured speed is made.

### WLS initial operator clarification
WLS initially uses unit-weight combinatorial L=D−A, not normalized L. For that case the proposed direct adapter must use B=alpha*I−L with certified alpha≥2*d_max for the validated undirected, nonnegative, loopless graph convention (or another independently validated spectral upper bound), not B=2I−L. Reverse returned values with λ=alpha−μ and sort ascending in original-L units. Check residual ||Lv−λv|| and orthogonality on original L, including cancellation error when recovering small λ by subtraction. A connected component's zero eigenvector is constant; disconnected graphs require one independent zero mode per component and component-aware deflation/selection. Do not report the shifted operator's gap or transformed-eigenvalue ratios as WLS Laplacian gaps. Handle empty/all-isolate/zero-operator cases analytically rather than feeding a degenerate operator into the iterative solver. This clarifies the recommended initial coupling; normalized shift above is only a separate future option under its stated assumptions.
