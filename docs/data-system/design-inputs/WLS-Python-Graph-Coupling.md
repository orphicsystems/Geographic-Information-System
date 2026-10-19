# WLS: Python graph tools and Rust coupling

Research checked against official documentation and project repositories, 18 October 2026, America/Toronto (19 October UTC). Recommendations below are architectural judgments, not measured WLS benchmarks. No software was installed or external state changed.

## Bottom line

Yes to a Python scientific/workflow layer around Rust runtime kernels. No to making Python objects the canonical storage architecture. Keep durable domain facts under Ledger authority, targeting PostgreSQL/PostGIS and versioned retained artifacts; let Python, Rust, and JavaScript consume explicit projections. “The engine is Rust” does not require rewriting the operating system, database, BLAS, GPU stack, or every scientific library in Rust.

## What the proposed libraries actually provide

| Tool | Verified role | WLS recommendation |
|---|---|---|
| Neo4j GDS Python client | Python API to GDS analytics. GDS uses a specialized in-memory graph catalog, populated from database projections or supported external inputs. Python objects are handles, not the database storage engine. | Optional analytics service/projection only if Cypher exploration or its algorithm catalog materially helps; do not introduce as a second canonical write store. |
| Memgraph + GQLAlchemy | Memgraph is the database; GQLAlchemy is a Python object-graph mapper/query builder translating Python calls into database queries. A running database is required for the documented quickstart. | Optional serving projection for graph-query workloads that justify another service, not a prerequisite for Python/Rust interoperability. |
| PyGSP | Graph-signal-processing library with sparse adjacency/Laplacian matrices, Fourier analysis, filters and graph signals. | Good scientific worker for graph smoothing, diffusion and frequency analysis. Explicitly cap basis size. |
| sklearn SpectralClustering | Clustering algorithm based on a normalized-Laplacian embedding, not storage or a general graph engine. | Good baseline using a sparse, precomputed affinity; retain output labels and provenance. |
| Spektral | TensorFlow/Keras graph neural-network library, including graph convolution and learning models. | Add only for a defined learning objective with data and evaluation; not needed merely for spectral clustering or a graph database. |
| STAG | C++ spectral/graph algorithm library with accompanying Python interface; includes spectral and local clustering. | Evaluate when large-graph spectral/local clustering is a proven bottleneck; its compiled backend already provides native computation. |
| Old py-sgtl | Its own README explicitly says deprecated and will not be updated, directing users toward STAG. | Do not choose for new WLS implementation. |
| CogDB (cogdb.io) | Actual persistent embedded graph database written in Python, with built-in triple storage and Torque traversal API. | Useful for isolated prototypes/notebooks. Do not replace canonical multi-service geospatial storage without testing durability, recovery, concurrency, scale and interoperability. |

Sources: [GDS architecture and editions](https://www.neo4j.com/docs/graph-data-science/current/introduction/), [GDS client graph creation](https://neo4j.com/docs/graph-data-science-client/current/graph-object/), [GQLAlchemy quickstart](https://memgraph.github.io/gqlalchemy/), [PyGSP graph API](https://pygsp.readthedocs.io/en/stable/reference/graphs.html), [sklearn spectral clustering](https://scikit-learn.org/stable/modules/generated/sklearn.cluster.spectral_clustering.html), [Spektral project](https://github.com/danielegrattarola/spektral), [STAG project](https://github.com/staglibrary/stag), [py-sgtl deprecation](https://github.com/pmacg/py-sgtl), [CogDB overview](https://cogdb.io/docs).

GDS caveat: current documentation places Arrow import/export and some persistence/catalog operations in Enterprise, while Community limits concurrency to four CPU cores. Do not design around Arrow availability without checking deployment and licensing. STAG's repository identifies GPL-3.0: review distribution obligations before integrating it into a shipped proprietary product; this is a dependency-review flag, not legal advice.

## Spectral scaling: the important correction

Spectral analysis does not imply computing or storing every eigenvector. PyGSP supports a partial basis, but `compute_fourier_basis()` with no argument defaults to ALL eigenvectors. Set `n_eigenvectors=k` deliberately. sklearn's spectral embedding defaults to `n_clusters` components and supports sparse inputs plus ARPACK/LOBPCG/AMG choices. Its estimator defaults to RBF affinity, so choose sparse precomputed affinity or an appropriate nearest-neighbor graph intentionally. [PyGSP basis API](https://pygsp.readthedocs.io/en/stable/reference/graphs.html#pygsp.graphs.Graph.compute_fourier_basis), [sklearn estimator](https://scikit-learn.org/stable/modules/generated/sklearn.cluster.SpectralClustering.html).

Derived engineering implications:

- A dense full eigenbasis needs O(n²) values; one float64 basis for 100,000 nodes is 80 GB before workspaces. At one million nodes it is 8 TB. Rust does not remove this mathematical cost.
- A k-vector basis needs O(nk) storage; sparse Laplacians need O(n+m). Iterative eigensolver cost still depends on convergence, spectral gaps and conditioning, not only edge count.
- Prefer bounded geographic/domain subgraphs, multilevel/coarsened graphs, local clustering, selected eigenpairs, or polynomial filtering where the question permits approximation.
- Spektral includes Chebyshev graph convolution based on polynomial recurrence, rather than requiring explicit full diagonalization. STAG also offers seed-local personalized-PageRank clustering. These are different algorithms serving different objectives, not interchangeable drop-in “spectral storage.” [Spektral ChebConv](https://graphneural.network/layers/convolution/#chebconv), [STAG local clustering](https://staglibrary.io/docs/python/docs-2.0.2/namespacestag_1_1cluster.html).

## Recommended coupling contract

1. **Canonical layer:** Ledger owns canonical state, with PostgreSQL/PostGIS as the target physical store for stable domain IDs, topology/geometry facts, revisions and metadata. Immutable artifact storage holds source datasets, snapshots, sparse matrices, embeddings, simulation outputs and model versions. Record content hashes and schema versions.
2. **Runtime layer:** Rust owns latency-sensitive traversal, simulation scheduling, validated state transitions and bounded working sets. Petgraph is an in-process graph representation, not canonical storage. Keep explicit domain-ID-to-runtime-index maps; even StableGraph's index stability across deletion is not a durable cross-system identity guarantee. [Petgraph graph types](https://docs.rs/petgraph/latest/petgraph/), [StableGraph](https://docs.rs/petgraph/latest/petgraph/stable_graph/struct.StableGraph.html).
3. **Scientific layer:** Python workers accept a job specification and immutable snapshot reference, verify the Rust-produced sparse operator against its versioned recipe, run scientific libraries and produce versioned artifacts. Start with process/service boundaries so long numerical jobs never block rendering or the runtime loop. Have a controlled publication step validate output before making it current.
4. **Presentation:** Bevy consumes runtime snapshots/events for interactive simulation; JavaScript/MapLibre consumes API responses and spatial tiles. Neither should need to load the complete analytical graph or mutate canonical facts directly.
5. **Optional tight coupling:** Expose profiled Rust kernels to Python through PyO3 when fine-grained in-process performance is needed. PyO3 supports native Python modules in Rust and embedding Python in Rust, but separate workers are simpler fault-isolation boundaries. [PyO3](https://pyo3.rs/main/doc/pyo3/).

Use typed requests for control (job ID, graph revision, algorithm/version, parameters, seed, resource limits) and bulk columnar/file data for payloads (node/edge tables, CSR arrays, features). Avoid per-edge JSON/RPC loops and claims of automatic zero-copy across services. Every result should retain node ordering, source revision, coordinate reference system, edge-direction/weight semantics, normalization, solver tolerances and quality/convergence checks. Results from stale snapshots must remain identifiable rather than silently overwriting current state.

## Practical selection

Start with the existing canonical authority + Rust runtime + a bounded Python SciPy reference worker. Add sklearn for an explicit clustering baseline or PyGSP for an explicit filtering task, not both by default. Benchmark representative sparse workloads before considering STAG. Its C++ backend must be reconciled explicitly with the later-C++ gate; it is not authorized for activation by this design. Existing native dependencies and future custom C++ providers remain separately inventoried and qualified. Add Spektral only when trained graph models beat a simpler baseline. Add Neo4j or Memgraph only when measured graph-query/analytics requirements justify projection synchronization and operational cost. Keep CogDB as a prototype option, not an architectural requirement. Do not add all seven libraries simply because they expose Python APIs.
