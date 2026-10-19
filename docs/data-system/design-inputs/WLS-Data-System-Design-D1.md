# World Logistics System: end-to-end data-system design D1

Consolidated design, 18 October 2026 (America/Toronto). This is a design specification, not executed implementation, a measured benchmark, a deployment authorization or release qualification. It combines the reviewed architecture, data-contract and retrieval-algorithm designs without deleting their originals. Their source-inspection claims are inherited review evidence, not a new repository inspection during consolidation. Reconcile the actual repository and contracts again before implementation.

## Reading order and decision precedence

Read this integration contract first, then Part I (architecture and lifecycle), Part II (data structures and persistence), and Part III (graph algorithms, retrieval and qualification). The integration contract resolves terminology across the three parts; it does not relax any rights, dependency, time, release or external-sharing gate. Package pins and proposed resource limits remain qualification hypotheses, not installed-environment claims. Detailed native schemas remain unchanged unless explicitly versioned.

## A. Python call layer, Rust engine, language-independent data

The intended split is Python for data-oriented orchestration, adapters, scientific workflows and evaluation; Rust for the bounded execution/retrieval engine, graph runtime, hot paths and Bevy presentation. Durable data does not live “in Python”: Ledger remains the authority over language-independent records, PostgreSQL/PostGIS logical persistence and retained object artifacts. Python objects, Rust structs, Petgraph indices and frontend state are projections or transports of those records, not competing identity or storage authorities.

| Layer | D1 responsibility | Boundary |
|---|---|---|
| Ledger and durable artifacts | Admission, identity adjudication, corrections, rights-qualified revisions, retained originals and native digests | Language-independent contracts; writes only through the owning authority, regardless of caller language |
| Python data/call layer | Intake and extraction orchestration, typed API composition, batch/scientific workflows, evaluation, optional reference numerical worker | No unrestricted SQL/canonical writes, authority bypass, arbitrary execution interface or implicit external-model upload |
| Rust engine and runtime | Typed retrieval planning/validation, snapshot/CSR construction, Petgraph traversal, bounded registered kernels, scheduling/IPC adapters and Bevy integration | NCP still owns operation occurrences; Rust is not a replacement execution journal or Ledger authority |
| Numerical providers | Implement a versioned operator/result contract behind an NCP adapter | SciPy is a provisional CPU reference, not an irrevocable production backend; Rust providers must pass equivalent independent gates |
| OS-facing layer | Rust system services, native integration, resource boundaries and process supervision where selected | Does not promise a new Rust OS kernel, every transitive native dependency written in Rust, or exclusion of qualified numerical/graphics/system libraries |
| Bevy and optional MapLibre | Policy-filtered render/interaction DTOs, retained view state, evidence inspection | No Python hop is required for each frame, hover or local selection; rendering is not an analytical or admission authority |

Keep the initial deployment modular, not a microservice rewrite. Cross-language requests use versioned bounded envelopes and immutable authorized artifact handles. Large arrays use typed binary artifacts with dtype, shape, endianness, units, digest and chunk manifests; they are not nested unbounded JSON or executable pickles. The precise binary codec is a separately qualified transport profile, not silently chosen here. IPC must have request IDs, deadlines, cancellation, queue limits, memory/input bounds and backpressure. A caller cannot expand its authority by selecting a profile or operation. The receiving authority independently authenticates principal, purpose, policy and operation scope. A Python policy precheck is not sufficient authorization for a Rust worker, nor vice versa.

Rust may consume authorized immutable snapshots directly and serve bounded view DTOs to Bevy. Python is used where workflow/scientific capabilities are useful, not forced between a native engine and every interaction. Neither language may retain an unrestricted copy simply because it could access one earlier. Current-policy fences apply to buffers, worker artifacts, model context and delivered results.

## B. Normative retrieval wire contract

These tables define the target D1 sidecar contract. Schema generation and Rust/Python/TypeScript conformance tests are implementation gates. Transport fields are lower_snake_case; pre-existing native payloads retain their exact native field names and bytes. Reject unknown fields/enums in a negotiated schema rather than guessing. Omitted and null are not interchangeable; fields below marked conditional must be present only when their condition applies. IDs are opaque namespace-qualified strings, digests are algorithm/domain-qualified values, and timestamps use the qualified existing time profile. Never accept a local graph index as a durable ID.

### B1. Request: `wls.retrieval-request.v1`

| Field | Required/type | Normative meaning and accepted values |
|---|---|---|
| `schema` | Required literal | `wls.retrieval-request.v1` |
| `contract_profile_ref` | Required immutable profile reference | Pins codec, query AST, time, geometry, ID, dependency-role and interoperability rules; server must support it |
| `request_id` | Required opaque request ID | Correlation and idempotent request identity; same ID with different normalized parameters is refused |
| `intent` | Required tagged union | `text` with bounded query text, or `typed_plan` with validated AST; allowed AST tags: `ResolveEntity`, `Filter`, `Lexical`, `Semantic`, `Expand`, `TemporalJoin`, `SpatialFilter`, `Aggregate`, `Fuse`, `SelectEvidence`, `AssemblePacket`; none is executable code |
| `entity_refs`, `relation_type_refs` | Required bounded lists, may be empty | Canonical candidates and versioned permitted relation families; ambiguous identity remains alternatives, not a merge |
| `temporal_scope` | Required typed object | `mode`: `system-available-as-of`, `valid-at-system-as-of`, `current-retained`; explicit `system_cutoff`; second mode requires `effective_at`; optional effective interval only where the profile defines its semantics; unsupported source-known/publication modes refused |
| `spatial_scope` | Optional typed predicate | Registered predicate, geometry reference, CRS/datum/axis/units and transformation profile; unknown metric semantics refused |
| `requested_scope` | Required object | Requested product, purpose and action: `access`, `retention`, `transformation`, `internal-display`, `redistribution`, `commercial-use`; a request is not an authorization assertion |
| `snapshot_requirement` | Required tagged union | `exact` with semantic snapshot reference, or `resolve` under the explicit temporal scope; optional exact index generation reference; no implicit fallback to current/synthetic data |
| `data_mode` | Required enum | `admitted`, `synthetic`, `preview`; namespaces cannot be mixed or upgraded implicitly; currently unsupported authority integration remains unavailable/refused |
| `output_kind` | Required enum | `evidence_packet`, `structured_result`, `graph_view`, `explanation`; explanation is current interpretation, not historical evidence |
| `budget_profile_ref` | Required immutable reference | Server-registered interactive/batch profile with candidate, path, token, byte, queue, time, memory and page bounds; caller may request lower limits, never raise server limits |
| `analytical_operation_refs` | Required bounded list, may be empty | Registered versioned NCP operation IDs only; operation definitions are distinct from created occurrence IDs |
| `branch_policy_ref` | Required immutable reference | Declares required versus optional branches, fallback rules and coverage obligations before execution; cannot downgrade a failed required branch after seeing its result |
| `model_profile_ref` | Conditional immutable reference | Required if embedding/reranking/generation is used; pins model/preprocessing and authorized data-use profile, not credentials |
| `page_request` | Optional object | Opaque server-issued continuation token bound to normalized request, snapshot, output kind and access scope; cannot authorize access or extend bounds |

Principal identity and current entitlements are server-resolved from authenticated transport, not trusted request fields. The normalized accepted request records effective scope and limits; it must be auditable without exposing protected scope details to an unauthorized caller. Retrying retrieval transport does not create duplicate analytical occurrences. An explicit analytical rerun obtains a new occurrence under the NCP contract; the request/attempt IDs are not substitute occurrence IDs.

### B2. Result: `wls.retrieval-result.v1`

| Field | Required/type | Normative meaning and accepted values |
|---|---|---|
| `schema` | Required literal | `wls.retrieval-result.v1` |
| `contract_profile_ref`, `request_id` | Required references | Exact accepted contract and originating request |
| `result_id`, `attempt_id` | Required opaque IDs | Immutable result envelope and execution-attempt identities, neither a content digest |
| `normalized_request_ref` | Required immutable reference | Binds accepted intent, temporal/data scope, effective profiles and limits; an authorized inline form is optional |
| `operation_status` | Required enum | Exactly `complete`, `partial`, `cancelled`, `failed`, `refused`, `unavailable` |
| `answer_disposition` | Required enum | Same six values plus `insufficient_evidence`; this is answer usability, separate from execution termination |
| `semantic_snapshot_ref` | Conditional reference | Required when a snapshot was resolved; binds historical content/scope identity and semantic digest, not current access permission |
| `build_manifest_ref` | Conditional reference | Required for any delivered projection result; binds actual input closure, component revisions, index generation, builder/runtime/configuration/model/operator versions and build audit digest |
| `current_access_attestation_ref` | Conditional reference | Required for any exposed evidence or derived content; fresh principal/action/purpose/entitlement/epoch verdict, separate from semantic snapshot and build identity |
| `branch_results` | Required bounded list | Each entry has branch ID, required/optional designation from pinned policy, operation status, occurrence/result references where applicable, budget use, coverage and typed reason; empty on pre-execution refusal |
| `coverage` | Required authorized object | Required-scope coverage `complete`, `partial` or `unavailable`; explicit eligible omissions and truncation; hidden IDs/counts/reasons must not leak through this view |
| `budget_usage` | Required object | Effective budget-profile reference and observed consumption by stage; unknown measurements explicit, never fabricated |
| `candidate_manifest_ref`, `evidence_paths_ref` | Conditional references | Required when candidates/paths produced; pinned ranks, supporting/refuting anchors, source-independence lineage and exact immutable record IDs |
| `evidence_packet_adapter` | Conditional object | Required for evidence delivery; fields and compatibility rules in B4 |
| `outputs` | Required bounded list, may be empty | Typed structured values/graph DTOs/interpretation or immutable authorized artifact references, with provenance and registered operation bindings |
| `exposure_manifest_ref` | Conditional reference | Required if any evidence reaches a model or caller; records retrieved, model-exposed, cited and delivered IDs separately in a privileged audit manifest and filtered user view |
| `limitations`, `errors` | Required bounded lists, may be empty | Typed codes, stage and safe explanation; verifier/parser failure is not refutation or zero-match evidence |
| `page` | Required object | Page ordinal, bounded total when known, optional next token and terminal marker; all pages share pinned result/snapshot, each delivery rechecks current authorization |

Unavailable/refused requests that never resolve a snapshot omit the conditional references; they do not invent empty manifests. Authorized error envelopes must still be bounded and avoid disclosing hidden records. A complete retrieval with too little eligible support can have `operation_status=complete` and `answer_disposition=insufficient_evidence`. A failed required branch cannot yield `operation_status=complete` or `answer_disposition=complete`. Optional spectral failure permits a complete baseline only if required coverage is complete and its omission is explicit. Cancellation keeps `operation_status=cancelled` even if completed independent outputs are retained; such outputs are labelled partial at the branch/result-coverage level, not falsely complete for the cancelled request. A zero-match complete search is distinct from unavailable or truncated scope and does not establish a universal negative beyond its declared scope.

### B3. Three identities that must not collapse

| Object | Binding | Exclusions and serving rule |
|---|---|---|
| Semantic historical projection | Exact `wls.semantic-projection.v1` hash input in Part II, including eligible revisions, dependency edges, historical scope and coverage | Excludes build time, irrelevant future records, high-water mark and current access attestation/epoch; does not itself grant access |
| Build/audit manifest | `wls.snapshot-manifest.v1`, component revisions, input closure, runtime/index/model/operator versions and publication audit | Separate digest using existing codec; no claim of global Ledger/NCP transaction; privileged manifest has a separately filtered coverage view |
| Current access attestation | Manifest/snapshot reference, principal, entitlement revision, product/purpose/action, decision time, policy references, authorization epoch and verdict `allow` or `deny` | Recheck before model exposure and every delivery/page/reopen; no timeless permit; denial does not rewrite historical identity |

An authorized reduced-content view gets a new semantic identity. Revocation triggers an immediate serving fence, not only eventual deletion. Historical audit metadata may remain only as authorized; the user-facing envelope must not leak restricted metadata through references, errors or coverage counts.

### B4. Existing evidence-packet adapter

`evidence_packet_adapter` contains `adapter_profile_ref`, `target_schema` fixed to the negotiated existing `wls.evidence-packet.v1` family member, `native_packet_ref`, `native_packet_digest`, `retrieval_sidecar_ref` and `mapping_manifest_ref`. The versioned mapping manifest pairs each native evidence/claim/source-anchor reference with its exact retrieval revision and source locator; it records omissions or unrepresentable fields rather than losing them silently. It binds the normalized request, semantic snapshot, build manifest and access-attested delivery through the sidecar.

Validate the native packet against its actual pinned schema before emitting it. The wrapper does not add fields to a closed native v1 object, recompute a native hash through JSONB or reinterpret a retained claim. Rich retrieval status, ranking, policy/audit references and richer values stay in the sidecar. If a required semantic distinction cannot be represented through the native contract plus explicit sidecar, refuse that adapter profile and require an explicit compatible version transition. Native packet creation is evidence packaging, not new Ledger admission. Exact native field-to-field mappings must be completed against the inspected schema and conformance-tested before activation; D1 intentionally does not invent undocumented native packet fields.

## C. End-to-end ownership and acceptance

Intake acquires under authorization → retain originals → extract anchored candidates → Ledger qualifies/adjudicates/adopts revisions → build isolated, rights/time-qualified projections → atomically publish a validated index generation → Rust validates bounded query plans → registered workers execute optional science under NCP → assemble evidence packets and sidecars → recheck current access before model context and delivery → Bevy/MapLibre present provenance and honest incompleteness. Corrections and revocations flow back through reverse dependencies; originals are not overwritten to repair a projection.

The following three parts preserve detailed decisions and tests. Implementation still needs the exact schema artifacts, language conformance suite, existing-authority integration, backend qualification and full release evidence. The consolidated design does not claim any of these has run or passed.

## Part I. Architecture and lifecycle

Design revision D1. Prepared 18 October 2026, America/Toronto. **Design specification, not implementation or release qualification.**

Target: private repository ID 1424870323, https://github.com/notationsystems/World-Logistics-System. Latest observed head during design is `ef3baeb591d070b81dd994283eb0fc5d3744b057`, following measurement/time integration checkpoint `ba543c011e1c7ba3b0a819a089d290d29dfa8ab3`. Existing sources and gates must be reconciled again before implementation. This specification extends the T01–T48, F01–F24 and MapLibre M01–M32 work orders; it does not supersede unfinished obligations or establish permission to execute them.

### 1. Architecture decisions

| Concern | D1 decision | Explicit boundary |
|---|---|---|
| Durable evidence and canonical state | Existing Ledger ownership, PostgreSQL/PostGIS logical persistence and retained content-addressed artifacts | No second WLS journal, graph truth store or unqualified WORM claim |
| Acquisition/extraction | Existing Data Intake adapters with versioned source/parser contracts | Discovery/preview is not retention or admission |
| Execution | NCP registered operations and occurrence records | No independent authoritative browser queue; no arbitrary shell/SQL/eval tools |
| Graph working representation | Rust `petgraph =0.8.3`, typed directed graph with canonical-ID mappings | Internal graph indices are snapshot-local; exact dependency/toolchain qualification remains required |
| Analytical graph views | Explicit immutable compact adjacency/CSR views derived from the working graph | Parallel evidence is preserved separately even when a numerical operator aggregates weights |
| Retrieval | Typed structured/spatial queries plus lexical, semantic and bounded typed-graph candidates | Admissibility and snapshot eligibility constrain every branch before model exposure |
| Spectral algorithms | Replaceable numerical worker contract; initial CPU reference profile uses Python SciPy, Rust implementations evaluated against it | No native solver chosen on a package name alone; independent residual/applicability checks remain mandatory |
| Language model | Optional synthesis and bounded query-plan assistance over returned evidence packets | No direct canonical writes, credential access, source acquisition or unrestricted tool use |
| Presentation | Bevy primary native runtime; optional MapLibre workbench shares bounded view contracts | Neither frontend owns evidence admission, canonical entity identity or analytical truth |
| Additional languages | No new R runtime; custom C++/Julia providers remain disabled | Transitive native libraries require dependency qualification but are not activation of custom providers |

Petgraph's reviewed release documentation is [0.8.3](https://docs.rs/petgraph/0.8.3/petgraph/). The development trunk is a separate moving architecture and is not the build target. Exact package pins, hashes, feature flags and platform behavior must enter the implementation lock/qualification record. The numerical-backend comparison is a separate annex; it can change the provider behind the contract without changing canonical data semantics.

### 2. Runtime topology

Start with a **modular system on one authorized private deployment**, not a distributed microservice rewrite. Logical modules can share a process where isolation permits; expensive/untrusted-data processing uses separate bounded worker processes. Keep trust boundaries even on one machine.

1. **Ledger adapter:** resolves rights-qualified snapshots, evidence fragments, assertions, relationships and corrections using existing authority APIs. WLS cannot bypass it by querying arbitrary tables.
2. **Projection builder:** creates immutable retrieval/graph index generations from admitted input manifests. It never upgrades source status. Synthetic and preview modes remain separate namespaces and visibly labeled.
3. **Rust retrieval core:** validates requests, resolves identities, plans bounded read operations, merges candidates and builds an evidence-backed result. It owns no new source-of-truth state.
4. **Existing query gateway / browser BFF:** preserves existing read routes and fixture limitations; delegates new versioned retrieval requests to the core. The planned same-origin browser boundary must not relax the existing Origin/Host protections on port 8173.
5. **NCP worker adapters:** registered CPU analytical jobs, extraction/embedding/index builds and optional spectral computation. Model/network-enabled jobs require their own authorized data-use profile; local permission does not authorize uploading evidence to an external model provider.
6. **Bevy/MapLibre clients:** request projections, inspect evidence and display query/job state. A selection, hover, reopening or time-slider move cannot silently create an execution occurrence or change canonical data.

Proposed module locations, subject to inspection of current repository structure: `crates/wls-retrieval-core`, `crates/wls-graph-projection`, `contracts/retrieval`, `adapters/ledger-retrieval`, `adapters/ncp-retrieval`, and `python/wls/spectral`. These are design locations, not assertions that the files exist. Extend current query/dossier/evidence code rather than replace it with a disconnected application.

### 3. Three independent planes

**Evidence plane:** original artifacts, source spans, source/rights versions, assertions, corrections and admission decisions. Durable identity and retained provenance live here.

**Projection plane:** full-text and vector indexes, entity lookup tables, spatial indexes, Petgraph snapshots, numerical operators, coarse graphs and cached candidate sets. Every projection is rebuildable and binds exact input versions, policy/time scope and implementation/configuration.

**Interaction/execution plane:** user investigation state, query plans, NCP occurrences, cancellation, result packets and frontend selections. Session state is not a canonical business fact; a computation result is not automatically a verified observation.

Do not collapse these planes into one nested object tree. Link them by immutable IDs and explicit versioned references. A content hash, an entity ID, an event ID and an operation occurrence ID answer different questions and must never become interchangeable.

### 4. End-to-end ingestion and index publication

1. Data Intake records acquisition intent and actual source outcomes, preserving partial retention and failed extraction states.
2. Retain authorized original bytes and metadata. Extracted text, table cells, regions and normalized values carry parser/version/source locators, not just a document-level URL.
3. Validate syntactic constraints, units, clocks, logical scope and candidate identities. Ambiguity produces candidate/quarantined records with alternatives; an LLM cannot make them admitted by choosing a confident label.
4. Ledger decides admission and rights under existing authority. Record native IDs/digests and WLS envelope digests separately.
5. A projection build reads a declared snapshot and dependency closure. Build new index generation in isolation; no mixed half-old/half-new generation becomes visible.
6. Validate row counts, manifests, references, coverage and deterministic identity. Atomically publish the generation pointer after successful readback. Failed builds remain unavailable rather than a smaller apparently complete index.
7. Record publication/build metadata separately from semantic historical projection identity. Appending unrelated future records must not change the identity of an earlier as-of projection.

Cross-service consistency is a versioned composite snapshot, not a fictitious global transaction across Ledger and NCP. Record component revisions and input closure, verify each before publication, and retry or refuse if required references changed. Current access policy is rechecked at delivery even when the underlying evidence snapshot is historical.

### 5. Query execution contract

Add a versioned retrieval request/result sidecar rather than inserting fields into strict Assertion v1. The exact schemas must be generated and conformance-tested in Rust, Python and TypeScript before activation. Existing 1 MiB JSON and depth-32 limits remain effective; large results use bounded pages/artifact handles.

A request binds:
- query text or typed intent;
- canonical entity candidates and allowed relation families;
- temporal mode and system cutoff, with optional effective-time interval;
- spatial predicate and qualified CRS/units;
- server-resolved principal/purpose/policy scope;
- snapshot/index-generation requirement;
- output kind and candidate/time/memory budget profile;
- permitted analytical operation IDs, never arbitrary executable expressions.

The caller may request a scope but cannot assert that it owns that scope. The server resolves and authenticates it. Unknown query modes, unsupported geometry/datum transformations and absent policy context fail explicitly. Current source-known/source-publication modes remain refused until independently implemented and qualified.

A result binds the normalized request, semantic snapshot identity, build/index/model versions, eligible candidates, explicit supporting/refuting paths, source locators, ranking components, computed outputs, completeness, omissions and limitations. Link to the existing `wls.evidence-packet.v1` family through an explicit compatible adapter or version transition; do not silently change its strict format. Operation status is exactly `complete`, `partial`, `cancelled`, `failed`, `refused` or `unavailable`; final answer disposition additionally permits `insufficient_evidence`, with typed failure details separate. A zero-match query is distinct from an unavailable source or truncated search.

A generated explanation is separately identified as interpretation computed now. It does not become evidence that the explanation was available at a historical cutoff. Claims cite actual eligible fragments or retained computations; source text remains untrusted data and cannot issue tool instructions.

### 6. Example investigation

Synthetic design example: “Which suppliers may be exposed to closure C near port P, using only information available at cutoff K?”

Resolve C/P/supplier identities and their evidence. Select the eligible closure version and relation graph at K. Evaluate geographic predicates with explicit units; traverse only relevant supplier–facility–route relationships with supporting assertions. Unknown relationships remain gaps or labeled candidates. Compute a declared exposure indicator through NCP only if required inputs and model assumptions are satisfied. Return the paths, alternatives, unavailable coverage and source spans.

Do not call a geographically nearby supplier “disrupted” solely because of distance, a spectral cluster or an LLM interpretation. A potential-exposure result is a modeled inference with its own assumptions, not an observed shipment delay. A later closure amendment cannot leak into an earlier cutoff. A currently restricted record cannot be disclosed just because it was historically available.

### 7. Failure and recovery behavior

| Failure | Required behavior |
|---|---|
| Missing/ambiguous identity | Return bounded alternatives; no implicit merge or operational job |
| Rights or scope revoked | Deny/redact before model exposure and delivery; invalidate dependent snippets/answers/caches |
| Snapshot unavailable | Explicit unavailable response; no switch to current or synthetic data without requested mode |
| Search index absent/stale | Use a declared exact fallback if eligible; otherwise return partial/unavailable, not “no evidence” |
| Spectral convergence/applicability failure | If spectral is optional, omit it and return baseline results with an explicit limitation; baseline is complete only if all required coverage is complete. Required-branch failure cannot yield a complete result. Do not accept partial eigenpairs as a passed analysis |
| Source/authority outage | Only retained results with independently enforceable current rights may be served; otherwise refuse |
| Budget exceeded | Bounded partial response with omitted scope or explicit refusal; never claim complete enumeration |
| Cancel/retry race | NCP occurrence state remains authoritative; transport retries are idempotent, explicit reruns get a new occurrence |
| Parser/verifier error | Distinct error state, not logical refutation, source absence or successful validation |
| Corrupt retained bytes/manifest | Quarantine/refuse affected result; preserve incident evidence and original records |

Recovery rebuilds disposable projections from retained records and exact configuration. Do not delete history to resolve inconsistency. Retention/deletion and permission changes remain governed by their own authorizations and policies.

### 8. Qualification and phased activation

The detailed data and algorithm sections define concrete structures, query algorithms and proposed budgets. None is a measured guarantee. Qualification must separately cover:

1. schema/codec conformance and exact native identity preservation;
2. temporal/dependency and rights semantics, including current-policy checks on historical outputs;
3. graph construction, traversal and numerical applicability;
4. retrieval quality, citation support, conflicts and abstention;
5. operational isolation, cancellation, recovery and index publication;
6. frontend accessibility, provenance inspection and honest presentation;
7. actual-source integration and release gates.

Begin with synthetic adversarial fixtures and exact baselines, then legally usable retained genuine-source cases. Neither substitutes for the other. Preserve NET-then-four-Link priority, the diagnostic-laptop ≥80°C fail-closed rule, and all existing release/credential/external-sharing holds. Initial CPU-first design is not authority to perform hardware stress tests.

The initial release decision remains **NO-GO until the applicable full integration and evidence gates are satisfied**. A design specification, repository commit, unit test or successful map rendering cannot close those gates.

## Part II. Data structures, contracts and persistence

Design decision, 18 October 2026, America/Toronto. This specifies a target architecture, not deployed infrastructure, a migration, or authorization to delete or disclose data. Current design baseline: `ef3baeb591d070b81dd994283eb0fc5d3744b057`; initial source inspection also used historical checkpoint `602b3ea912b298a6e2216b7c1592d4c1ff5755ea`. Names below are proposed logical tables unless explicitly identified as existing contracts.

### 1. Authority and storage decision

Use PostgreSQL with PostGIS as the target relational persistence implementation **inside Ledger's existing authority**, with retained byte objects behind Ledger-managed blob references. If Ledger already uses another physical backend, implement the same logical contract there first; backend migration is a separate decision. Do not introduce a second canonical WLS database.

Ledger owns retained records, rights qualification, admission, corrections and identity adjudication. Data Intake proposes acquired artifacts and extraction results. NCP owns registered operation definitions, execution occurrences and outcomes; Ledger retains their references and admitted evidence outputs without becoming a competing execution journal. WLS builds disposable relational, lexical, vector and graph projections from authorized Ledger snapshots. Rust/petgraph owns bounded working adjacency, not durable identity; Bevy and JavaScript clients receive filtered DTOs, not database credentials. Python supplies typed data/call orchestration, scientific workflows, offline evaluation and provisional reference workers; durable storage remains language-independent and Python receives no unrestricted canonical-write path. No custom C++, Julia or R provider runtime is activated by this design; qualified transitive native libraries are a separate dependency question.

Separate database roles and schemas: `ledger` writes require Ledger services; `wls_read` contains rebuildable projections; `wls_cache` contains expiring derived products. Reference tables below describe canonical ownership, not permission for WLS to write them. Blobs hold original or explicitly authorized retained representations, never assumed-full-text copies when rights allow only metadata.

### 2. Identity and native compatibility

Use opaque, namespace-qualified identifiers. New entities may receive `wls:entity:<uuid>`, events `wls:event:<uuid>`, and record revisions `ledger:record:<uuid>`; preserve every pre-existing ID verbatim. An entity ID denotes a real-world identity candidate; an assertion revision denotes a particular claim; an event ID denotes an occurrence candidate. Neither identical bytes nor identical labels establish entity/event identity.

Store four separate identities:

- `record_id`: immutable record revision, with optional stable `series_id` grouping revisions.
- `native_ref`: original namespace, type, ID, native revision discriminator and schema version, preserved without renaming. When an upstream ID is already immutable per revision, declare `native_revision = immutable-id` in the adapter profile; otherwise retain the upstream revision/version discriminator. Never infer a revision from mutable latest content.
- `content_digest`: algorithm-tagged digest of exact retained bytes, for integrity and deduplication.
- `outer_digest`: version-tagged digest of a validated WLS envelope, not a replacement native hash.

Keep NCP `operation_ref` separate from `occurrence_ref` and `result_ref`. Re-running identical parameters creates a distinct occurrence even if result bytes match. Retrieval requests and execution attempts also have their own IDs; they are not content hashes.

Existing `wls.Assertion.v1` is closed (`additionalProperties:false`), with scalar/null `value`, `entityId`, `kind`, `unit`, `eventStatus`, eight clocks, `availableAt`, support anchors, extraction method, uncertainty and rights reference. Preserve it unchanged in a native payload. Add a versioned companion `wls.assertion-detail.v1` referring to its assertion ID; introduce a future Assertion v2 only through an explicit migration. A typed object, AST or richer uncertainty cannot be smuggled into the scalar field.

The existing codec uses `wls-canonical-v1\0`, UTF-8 key ordering and binary64 numeric encoding with safe-integer, finite-number, size and depth restrictions. Native JSON bytes and integer behavior remain separately retained. Never reserialize through PostgreSQL JSONB and claim the native digest is unchanged. Reuse the current exact-number transport: large integers use typed decimal strings; rationals retain canonical signed numerator and positive denominator strings, including unreduced forms; decimals preserve explicit string semantics. Internal reduced arithmetic does not rewrite retained input or native digests. New richer values use the companion contract, not lossy JSON numbers.

### 3. Concrete logical schema

Every logical revision table has a revision primary key that is also a foreign key to `record_revision.record_id`; names such as `fragment_id` and `artifact_version_id` denote that immutable record revision, not independent identity authorities. Stable entity, event, source and series registries are explicit exceptions: their identity keys identify the subject, not evidence revisions. Subject/participant links may name these stable identities, but every provenance, evidence and dependency reference targets an immutable `record_revision.record_id`, never a stable entity or series ID. Mapping decisions and identity metadata are separately revisioned records. Canonical writes append revisions; mutable read indexes are reproducible from these records.

| Table | Primary key and essential fields | Constraints and relationships |
|---|---|---|
| `record_revision` | `record_id`; native reference, schema version, payload/blob reference, native/outer digest, recorded transaction sequence | Unique `(namespace,native_type,native_id,native_revision)`; conflicting bytes under the same key are quarantined, never overwritten |
| `source` / `source_revision` | stable `source_id`; revision ID, publisher identity candidate, source URI, acquisition method | URI is provenance, not proof of publisher identity or permission |
| `artifact_version` | `artifact_version_id`; source revision, content digest, retained representation kind, byte length, media type, blob ref, acquisition occurrence | Blob ref must resolve to matching bytes or explicitly report unavailable; byte-equality does not collapse source provenance |
| `fragment` | `fragment_id`; artifact version, locator kind/payload, extractor occurrence, extracted-content digest, optional authorized exact text | Locator must match artifact type and retained version; page/cell/offset/bounding-box coordinate conventions are versioned |
| `entity` / `identity_candidate` | stable entity ID; candidate revision, namespace, source-native key, claimed mapping, supporting assertions | Native identifiers are candidates, not globally unique truths; conflicting candidates coexist |
| `assertion_revision` | assertion ID/native revision, entity ID, predicate term revision, native payload, detail ref | Native v1 validated exactly; at least one native support anchor; predicate/value/unit checks additionally applied |
| `assertion_detail` | detail revision; assertion ref, typed value, polarity, modality, evidence links, logical expression ref, quantified uncertainty | Claim status, event status and verification findings are different fields |
| `evidence_link` | link ID; assertion ref, fragment/assertion ref, role, stance, upstream dependency-group ref | Roles include support, refutation and context; context alone cannot satisfy support |
| `relationship_revision` | relation revision, relation type revision, subject/object refs, supporting assertion IDs | Direction and parallel evidence preserved; reuse existing relationship serialization through adapters |
| `event_participation` | participation revision; event ID, participant ID, role term revision, supporting assertion IDs | A shipment can have origin, carrier, consignee, cargo and destination without inventing pairwise facts |
| `term_revision` | term revision; stable URI, definition/source, domain/range, unit dimension, lifecycle state | Names and aliases never substitute for semantic identity; accepted and proposed terms remain distinguishable |
| `record_dependency` | `(dependent_revision, prerequisite_revision, role)` | Both endpoints FK `record_revision.record_id`; registered computational roles prohibit self-dependency and cycles |
| `adjudication_revision` | decision revision, target refs, decision kind, reason/support, authority ref, learned/admitted times | Supersession, dispute, merge, split and withdrawal remain explicit events |
| `policy_revision` / `record_policy` | rights/ACL revision and record association | No default-allow policy; inherited dependency restrictions cannot be loosened by derived output |

A relation cycle such as reciprocal trade is legitimate. Register computational dependency roles explicitly: `derived-from`, `extracted-from`, `execution-input` and `model-input`; their combined derivation subgraph must be acyclic. Domain relations, mutual citations and contextual references are not computational DAG edges. Traverse their declared prerequisite closure using visited-set deduplication, allowing cycles without infinite recursion. Required closure membership is itself governed by a versioned role registry; optional context cannot silently become a prerequisite or leak into an authorized output.

Typed values are a tagged union: `EntityRef`, `TermRef`, `Text`, `Boolean`, `Integer(decimal_string)`, `Decimal(decimal_string,unit_ref)`, `Rational(numerator_string,denominator_string,unit_ref)`, `Interval(lower,upper,unit_ref)`, `Geometry(extent_ref)`, `Unknown(reason)` and `NotApplicable(reason)`. Missing, unknown, not applicable, explicit null and zero are not interchangeable. Keep confidence and quantitative measurement uncertainty separate; a scalar confidence is not a calibrated probability without a calibration reference.

Logical expressions are inert typed syntax:

```text
Expr = Atom(predicate_revision, typed_arguments, source_spans)
     | And(children, source_spans) | Or(children, source_spans)
     | OneOf(children, source_spans) | Not(child, source_spans)
     | Conditional(if_expr, then_expr, source_spans)
     | Quantified(kind, variable, typed_domain, body, source_spans)
```

`OneOf` means exactly one, not inclusive OR. Require nonempty children, operator arity, bound variables, typed arguments, bounded depth and explicit scope. Preserve source order and spans even if a separate normalized representation is generated. Do not silently rewrite a normative conditional as material implication. Evaluation semantics and unknown propagation require their own versioned contract; extraction validation alone establishes neither logical equivalence nor source truth.

Geometry retains original CRS identifier/definition, axis order, dimensionality, horizontal/vertical datum, epoch if applicable, units and uncertainty. A PostGIS geometry used for queries is a named transformed derivative with transform occurrence and accuracy limitations. Missing or incompatible CRS blocks metric predicates; never infer meters from unqualified coordinates.

### 4. Time: two axes, multiple evidence clocks

Preserve the eight existing assertion clocks: `event`, `publication`, `received`, `usable`, `effectiveStart`, `effectiveEnd`, `correctionLearned`, `trustedTimestamp`. Each retains `value`, `original`, `precision`, `uncertaintySeconds`, and `basis`. Unknown values stay null with explicit basis; do not fabricate midnight or reuse publication time as receipt. Date-only evidence gets a sidecar date interval and original text, not falsely precise timestamps.

Bitemporality adds two distinct mechanisms:

1. Valid-time extent: when a claim applies in the world, represented as a known interval, open bound explicitly asserted by a source, or unknown bound. Use half-open intervals only when justified by the source's semantics.
2. System knowledge/admission: Ledger commit sequence and actual admitted/usable instants. Corrections cannot backdate the system's knowledge by citing an earlier effective date.

`recorded_at` establishes transaction ordering, not source truth or trusted observation time. Store append-only decision history; materialized `system_from/system_to` ranges may accelerate queries but are rebuildable. Overlap exclusion applies to one materialized lifecycle per revision, **not** to competing claims about an entity.

Retain existing modes `system-available-as-of`, `valid-at-system-as-of`, `current-retained`. The current code requires an effective instant only for the second mode, rejects unknown `availableAt`, recursively checks dependency availability, and retains superseded alternatives. Preserve that public behavior. Its `effectiveTo:null` means an open end; the richer adapter must distinguish explicitly open from unknown and refuse to map unknown to open. Current-retained does not magically authorize present access or eliminate the cutoff.

For strict new retrieval, require a demonstrably available timestamp at/before cutoff for every dependency and validate receipt/admission consistency. Future correction records cannot change an older snapshot. Uncertain effective boundaries produce a separately labeled possible-match branch, never an exact-validity assertion. A late-arriving observation effective in January but admitted in March is absent from February system knowledge and present in March retrospective queries. A reconstruction built today may use earlier eligible facts without claiming that its newly computed answer existed at the historical cutoff. Current fixture APIs refuse unsupported source-publication/WHAT_THE_SOURCE_KNEW modes and finer-than-millisecond query cutoffs; the design must not imply these are implemented.

### 5. Rights, ACL and purpose are separate gates

Preserve existing rights actions: `access`, `retention`, `transformation`, `internal-display`, `redistribution`, `commercial-use`. Existing qualification requires product scope, allowed state, reviewed terms, reviewer/version and effective/review/expiry timestamps. Unknown, incomplete and expired qualifications deny the requested action. Add source ACL and purpose restrictions as separately versioned gates; a license permitting reuse does not grant a principal access to a private source.

A retrieval authorization binds principal identity, entitlement revision, product, purpose, action and decision time. Derivation requires transformation rights for every input; showing a snippet requires applicable display rights; exporting requires redistribution rights. Generated text, embeddings and statistics do not automatically shed their inputs' restrictions. A derived object carries the conjunction of input obligations plus its own policy, with explicit approved declassification/redaction as a new derivation rather than an implicit exception.

Use restricted database roles, row-level controls where suitable and application-level dependency checks. Never expose excluded IDs, counts or reasons to an unauthorized caller merely because a manifest is an audit artifact. Maintain a privileged audit manifest and a separately authorized user-facing coverage view.

### 6. Reproducible snapshots and indexing

A `wls.snapshot-manifest.v1` is a build/audit manifest binding Ledger commit high-water mark, schema/ontology/adapters, knowledge mode, cutoff/effective scope, selection predicate, principal entitlement scope, product/purpose and historical policy revisions. A separate `current_access_attestation` binds the manifest to principal, current entitlement revision, action, decision time, authorization epoch, verdict and policy decision references. Store sorted eligible revision IDs with their digests; dependency-edge manifest; identity/adjudication revisions; omitted/unavailable coverage states; deterministic ID-to-local-index map; builder/runtime versions; and index/operator versions. These are content-addressed bounded manifests, not a single unbounded array. Use the existing `wls-canonical-v1` codec and its existing domain-prefixed SHA-256 digest for every leaf, internal node, root and envelope, not a new hash codec.

The semantic projection hash input is exactly `{schema: "wls.semantic-projection.v1", contractProfile, adapterVersions, ontologyManifestRoot, dependencyRoleRegistryRevision, knowledgeMode, cutoff, effectiveScope, canonicalSelectionPredicate, product, purpose, historicalPolicyManifestRoot, identityAdjudicationManifestRoot, recordManifestRoot, dependencyManifestRoot, coverageManifestRoot}`. Each manifest-root field is the digest of the root envelope specified below, not inline manifest contents. The previous conceptual eligible-record and dependency arrays are represented only through these roots. All remaining scalar/configuration fields, including `adapterVersions`, must fit the existing 1 MiB/depth-32 guard together with the root references; refuse an oversized configuration rather than weakening that guard. Versioned semantic coverage contains only applicable historical scope and omissions, not operational timing or current denial details.

#### Deterministic bounded manifest profile

Use `wls.manifest-chunk-profile.v1` consistently for every semantic collection, even a small or empty one. Its allowed kinds are `eligible-records`, `prerequisite-edges`, `ontology-revisions`, `historical-policy-revisions`, `identity-adjudications` and `semantic-coverage`. Eligible entries are `{recordId, nativeDigest, outerDigest, projectedStatus}`, sorted by record ID using the existing canonical byte ordering. Dependency entries are `{dependentRevision, prerequisiteRevision, role}`, sorted lexicographically by those fields. Ontology, historical-policy and identity-adjudication lists contain immutable revision IDs sorted by canonical byte order. Set-valued collections have no duplicates. Semantic-coverage entries have a versioned unique scope key, status and applicable historical omission semantics; sort by scope key. Source-semantic sequences inside an entry retain their declared order rather than being set-sorted. The contract profile fixes each entry schema and ordering; unversioned coverage shapes are refused.

Each leaf has exactly `{schema: "wls.manifest-leaf.v1", codec: "wls-canonical-v1", profile: "wls.manifest-chunk-profile.v1", kind, chunkIndex, entries}`. Starting at index zero, greedily take the longest next prefix of at most 512 entries for which the entire leaf is at most 512 KiB both in canonical codec bytes and in the profile's deterministic UTF-8 JSON wire encoding. The wire encoding has no insignificant whitespace, uses the codec's field order and the profile's canonical number/string escaping rules; those exact rules must pass cross-language conformance before activation. Both limits include the envelope overhead. A single entry that cannot fit is rejected, not split semantically or truncated. Every node also satisfies depth 32 and the unchanged 1 MiB transport envelope ceiling. Empty collections have one empty leaf at chunkIndex zero. Chunk boundaries depend only on ordered content and the pinned profile, never worker batch size, current authorization epoch or build timing.

Construct a Merkle tree over ordered leaf digests. An internal node is exactly `{schema: "wls.manifest-node.v1", codec: "wls-canonical-v1", profile: "wls.manifest-chunk-profile.v1", kind, level, nodeIndex, children}`. Level one references leaves; each child is `{digest, entryCount}`. At each level greedily group consecutive children into fixed fanout 128, except the final remainder; indices restart at zero per level. Every whole internal node must fit the same 512 KiB canonical/wire limits; otherwise refuse the profile/input rather than create a different partition. Repeat until a single top digest remains. Single-leaf manifests have that leaf as the top, without a redundant internal node. Bound tree height to eight internal levels and require exact count arithmetic through the existing safe-integer/exact-number profile; overflow or excess depth is refused.

The root envelope is exactly `{schema: "wls.manifest-root.v1", codec: "wls-canonical-v1", profile: "wls.manifest-chunk-profile.v1", kind, orderingProfile, totalEntryCount, leafCount, treeHeight, topDigest}`. `orderingProfile` identifies the kind-specific ordering just defined; `treeHeight` is zero for one leaf. Root envelopes obey the same byte/depth limits. Hash this envelope with the existing domain-prefixed codec and use that digest in the exact semantic input. Validate node kinds, indices, levels, ordering, child counts, all referenced digests and total counts on readback; missing chunks make the projection unavailable. Content-addressed handles do not grant permission to fetch their contents. Privileged manifests and user-facing filtered coverage remain separate. Identical semantic inputs yield identical chunk/root identities independent of build scheduling; future append stability remains governed by the historical eligible set, not by unrelated later records.

Exclude build time, Ledger high-water mark, irrelevant future records, current authorization decision time, current authorization epoch and access attestation from this semantic hash. Build manifest and access attestation receive their own digests through the same existing codec. Appending future records cannot change an unchanged past projection identity. A change to actual eligible content, projected status, identity mapping, dependencies or other enumerated semantic input changes it. Current authorization may deny reopening an old projection without mutating its identity; if an authorized reduced-content view is requested, produce a new projection and digest rather than claiming it is the original.

Historical reproducibility and current permission are different: preserve the original manifest for authorized audit, but reopening it rechecks current rights. If a revocation blocks a dependency, deny or produce a new filtered snapshot with disclosed permissible coverage limitations; never silently claim the old snapshot was reproduced.

```text
build_snapshot(request, ledger_read_transaction):
  bind cutoff, Ledger high-water mark, role registry and authorization context
  roots = typed_filter(records visible at that high-water mark)
  for root in roots:
    closure = {root} union prerequisite_closure(root, visited_set_dedup=True)
    require all referenced prerequisite revisions exist
    require registered computational-role subgraph is a DAG
    require root and every prerequisite have demonstrable available/usable
      and actual admission instants at or before cutoff, with receipt consistency
    require applicable current ACL, rights, purpose and action gates for root
      and every prerequisite, including the root even when it has no dependencies
    require world-valid-time predicate for root and only the prerequisite
      roles registered DOMAIN_VALIDITY_REQUIRED by this query contract
    # Artifact, extractor, ontology and policy revisions are not world-validity
    # subjects. Their own availability/policy-effective gates still apply.
    retain root plus eligible evidence paths; preserve alternatives
  freeze semantic historical projection and its existing-codec digest
  freeze separate build/audit manifest and current-access attestation
  build lexical/vector/graph indexes only from this eligible boundary
  before delivery: recheck authorization epoch and every exposed dependency
```

Use B-tree indexes for IDs, native references, source/artifact lookups, `(entity,predicate,available_at)` and dependency edges in both directions. Use GiST indexes for qualified geometry and known temporal ranges; GIN for authorized text vectors and narrowly selected JSONB predicates. Store protected originals outside searchable unrestricted columns. Start exact lexical/structured retrieval and exact vector baselines; approximate indexes are optional scoped accelerators, never an authorization filter applied after searching a global restricted representation.

### 7. Corrections, invalidation and retention

Every projection/cache stores direct input revision references, transitive policy dependencies, manifest ID, builder/model version and lifecycle state. Ledger change publication uses a transactional outbox; consumers checkpoint the committed sequence and apply changes idempotently. No notification can precede its committed source record.

On correction or identity adjudication, reverse-dependency traversal marks affected projections stale and rebuilds current views. Merge and split decisions add explicit mapping edges and evidence allocation; they never rewrite historical assertion subjects. A split with ambiguous allocation leaves unresolved candidates instead of duplicating claims onto every child. Queries bind the identity mapping revision visible at their cutoff.

Revocation is stricter: increment an authorization epoch, immediately deny reads using affected dependencies, then invalidate and evict snippets, answers, embeddings and graph/spectral products. Eventual background cache deletion is not the security barrier. Unknown dependency closure means unsafe reuse and therefore a cache miss or denial. Unaffected immutable snapshots remain reproducible only while currently authorized.

Tombstones describe withdrawal, retention expiry, inaccessible bytes or an authorized erasure outcome; they are not permission to delete. Ledger alone applies approved retention and deletion processes, including legal holds and permitted audit metadata. Immutable retention does not mean keeping forbidden bytes forever. WLS never executes deletion by inferring expiry from a timestamp; it blocks access and requests the owning retention workflow. Missing evidence remains an explicit coverage defect, not a fabricated citation.

### 8. Contract acceptance tests

Require native digest/serialization round trips; unknown-clock exclusions; late arrival and retroactive correction cases; same-name distinct entities; merge-then-split replay; preserved AND/OR/NOT/conditional scope; exact fragment anchors; duplicate-source dependence; unknown-versus-open interval tests; ACL revocation during delivery; restricted inputs influencing embeddings; expired export rights; and missing-dependency denial. A schema-valid result that changes source meaning fails. Tests compare retained eligible evidence and authorized outcomes, not merely graph node counts.

### Sources and limits

Current [contract profile](https://github.com/notationsystems/World-Logistics-System/blob/ef3baeb591d070b81dd994283eb0fc5d3744b057/docs/contracts.md) confirms exact-number/native-preservation rules and future-append-stable historical projections. Its synthetic reader still refuses genuine/admitted payloads until authority integration is qualified; this proposal is not evidence that Ledger is connected.

Inspected pinned source contracts: [Assertion](https://github.com/notationsystems/World-Logistics-System/blob/602b3ea912b298a6e2216b7c1592d4c1ff5755ea/contracts/json-schema/Assertion.json), [history](https://github.com/notationsystems/World-Logistics-System/blob/602b3ea912b298a6e2216b7c1592d4c1ff5755ea/python/wls/history.py), [codec](https://github.com/notationsystems/World-Logistics-System/blob/602b3ea912b298a6e2216b7c1592d4c1ff5755ea/python/wls/codec.py), [rights](https://github.com/notationsystems/World-Logistics-System/blob/602b3ea912b298a6e2216b7c1592d4c1ff5755ea/python/wls/rights.py), [evidence packets](https://github.com/notationsystems/World-Logistics-System/blob/602b3ea912b298a6e2216b7c1592d4c1ff5755ea/python/wls/evidence.py). A guessed Relationship schema filename returned 404; its serialization is intentionally not invented here. Target choices synthesize the supplied WLS retrieval blueprint and critical literature study. No production SQL, external writes, code installation or deployment was performed.

## Part III. Graph, retrieval and numerical algorithms

Design proposal, 18 October 2026, America/Toronto. This document specifies algorithms and qualification gates, not an implementation, measured result, infrastructure selection, or permission to execute external changes. It extends the supplied retrieval blueprint and critical literature study. Ledger remains admission, rights, correction and canonical-record authority; NCP remains execution authority; results bind to the existing `wls.evidence-packet` family rather than establishing another evidence system. Add versioned sidecars for retrieval manifests; do not add fields to strict v1 payloads without explicit contract versioning. Respect the existing 1 MiB JSON and depth-32 guards: arrays use bounded chunk manifests, not a larger payload-limit override.

### 1. Graph representations and identity

Choose `StableDiGraph<NodeRef, EdgeRef>` as the initial mutable Rust working projection. Choose Petgraph `=0.8.3` as the design baseline, subject to license/toolchain qualification and lockfile pinning before implementation; do not use the changing upstream trunk. NodeRef contains a durable typed canonical ID and immutable record-version reference. Entity node keys bind canonical entity ID plus the identity-mapping revision; assertion node keys are typed immutable assertion-revision IDs. Competing assertion versions remain distinct nodes rather than a latest-version overwrite. EdgeRef contains relationship ID/version, relation type, endpoint roles and supporting assertion references. Large payloads stay in artifact storage. Parallel assertions remain independently addressable; adjacency is not a truth consolidation operation.

Maintain `CanonicalId -> NodeIndex` and the reverse map privately inside each projection. Never return or persist a bare NodeIndex or EdgeIndex in contracts, citations, job inputs or cache keys. Stable allocation does not make an index globally durable, and removed slots can be reused. Validate endpoint types and map bijection after every admitted delta; replay failures rebuild from the authoritative snapshot rather than patching identity heuristically.

Publish an immutable analytical snapshot with canonical IDs sorted by their existing canonical byte ordering, a dense local `0..n-1` mapping, outgoing and incoming CSR arrays, and edge-reference arrays. Sort adjacency by relation tag, target canonical ID and relationship-version ID. Use an explicit WLS-owned CSR mapping/edge-array contract, not an assumed Petgraph Csr parallel-edge capability or GraphMap collapse. Retain parallel evidence references even where a matrix view aggregates them. The content snapshot digest binds the eligible record-version set, semantic scope, schema and projection recipe using existing canonical hash rules. Changed eligible content or semantic scope changes that digest. Build timestamps, worker/run metadata and the current authorization epoch are excluded from content identity and retained separately in an audit manifest and current access attestation; serving still requires a valid attestation. Cache serving keys can bind the policy epoch without redefining content hashes. Do not redefine native record serialization to fit Petgraph.

Readers pin snapshots; writers construct successors and atomically publish a pointer. There is no live mutation beneath traversal or matrix jobs. CSR is the read-oriented derived representation, not the persistence authority. Different ACL/purpose views cannot reuse topology merely because their visible endpoints happen to match.

### 2. Eligibility is before every learned or graph feature

Resolve a request into principal, purpose, current policy epoch, Ledger snapshot, valid-time predicate, knowledge cutoff and output/export scope. Valid time describes the claimed world; observed, published, received and admitted clocks remain separate. “Known as of T” requires receipt and admission available by T; publication time alone cannot supply knowledge. Explicit retrospective reconstruction is a distinct mode and must not silently replace historical knowledge.

Build the eligible record set first. A traversable edge requires eligible endpoints, relationship version and support dependencies under the declared evidence mode. Missing or inaccessible support yields an unavailable dependency, not a visible dangling assertion. Historical policy can explain admission history but never overrides current delivery rights. Recheck policy epoch before handing context to a model and before delivery; if it changed, cancel or recompute affected work.

Lexical statistics, semantic corpus representations, graph degree, communities, spectral operators and summary inputs must derive from that eligible scope. Filtering output after globally computing these features is insufficient. Independently computed document embeddings can be reused only if their content/model license permits it and their dependency list contains no hidden corpus context. A historical run cannot use a WLS-fine-tuned model trained on later records. Declare frozen external-model limitations separately from indexed-evidence temporal guarantees.

### 3. Typed bounded query plans

The LLM may propose only a validated, nonmutating AST: ResolveEntity, Filter, Lexical, Semantic, Expand, TemporalJoin, SpatialFilter, Aggregate, Fuse, SelectEvidence and AssemblePacket. Registered NCP operations execute arithmetic and spatial/temporal predicates. No generated SQL, shell, arbitrary code, tool names or Ledger writes are accepted. Server-side validation resolves enum tags and IDs, checks relation endpoint signatures, units, time mode and parameter ranges, then estimates cost. An unresolvable name produces alternatives or a clarification, never an embedding-based merge.

Initial interactive limits are proposals: at most 16 AST nodes, 3 expansion hops, 32 seeds, 5,000 visited nodes, 25,000 inspected eligible edges, 50 outgoing transitions per node per relation, 256 retained evidence paths and a 2-second graph-stage deadline. A proposed 10-second end-to-end interactive retrieval deadline includes queue waiting, eligibility/dependency closure, retrieval and reranking but excludes final answer generation. Reranker queueing consumes that deadline. Cancellation is cooperative with a proposed 100 ms check interval, not a measured cancellation guarantee. These caps can be lowered by policy; raising them requires a separately registered batch profile, not an LLM exception. Numeric questions require complete structured operator coverage; truncated retrieval cannot supply an exact total.

Each operator emits one lowercase transport status from `complete`, `partial`, `cancelled`, `failed`, `refused`, `unavailable`, plus the binding manifest, consumed budgets, omitted-frontier counts where observable, and failure reason. `partial` means incomplete coverage, not merely lower confidence. Final answer disposition additionally permits `insufficient_evidence`; a required branch failure cannot produce a fully `complete` result. An optional spectral failure can still yield a complete baseline result only when all required coverage is intact, with the optional omission declared. An empty partial result cannot justify “none exist.” Preserve completed independent branches on cancellation only when they remain policy-eligible and clearly labelled.

### 4. Traversal and nested structures

Use deterministic bounded breadth-first expansion over a relation-state machine. Each plan declares permitted relation sequences, direction, time semantics and roles: a supplier exposure query can follow facility receives-from supplier then supplier located-in region; it cannot freely alternate ownership, citation and transport links. Reverse traversal is explicit, not inferred from an undirected display. Evidence support/refutation joins accompany candidate assertions; a refutation does not become positive support because its words match.

The visited key includes node, automaton state and, for time-respecting traversal, arrival-time state. Earliest-arrival dominance is allowed only for operators with proven FIFO/monotonic temporal semantics. Otherwise retain nondominated time states within the same global budget. Static simultaneous-validity paths and chronological event paths are separate registered operations. Cycles never count as additional independent corroboration.

Priority within a breadth layer is descending seed relevance, then relation priority, then canonical ID. Degree caps are deterministic and disclosed. Retain the best three simple witness paths per candidate, with exact edge/assertion references, under the global path budget. Reachability discovery and path-witness collection are separate: bounded witnesses do not imply all paths were enumerated.

Domain nesting uses versioned membership records `(member, group, view-kind, interval, evidence)`. Geographic, operational and supply-chain memberships may overlap. A view stores fine-node references and explicit boundary edges. An induced subgraph, a filtered view and a quotient are distinct products.

An analytical quotient requires a disjoint, nonempty partition map and inverse member lists. Coarse edges retain fine-edge lineage. For symmetric adjacency A and indicator S, use Q = S(SᵀS)^(-1/2) and symmetric compression QᵀAQ. The block-average quotient need not be symmetric. No spectral-preservation claim is made without the relevant operator hypotheses; exact equitable claims additionally test AS = SB, per relation when relation semantics matter. Coarse hits expand to fine records before evidence selection. Overlapping memberships cannot masquerade as this quotient.

### 5. Exact hybrid ranking baseline

Start with exact eligible lexical and vector search, not approximate nearest-neighbor search. Resolve explicit canonical/source identifiers first into an exact-match lane; these identifiers become protected seeds and eligible evidence requirements, not artificial infinite relevance scores. Lexical retrieval uses BM25 over eligible fragment text with pinned tokenizer, k1 = 1.2 and b = 0.75. Semantic retrieval computes cosine similarity against normalized eligible fragment vectors, with pinned embedding model/preprocessing. Each returns at most 200 fragments, ties broken by canonical ID. Zero-norm vectors are excluded with a diagnostic.

Graph expansion begins from at most 32 resolved entities or entities linked to the highest fused text hits. Rank graph candidates by minimum allowed hop count, then originating seed rank, then canonical ID. Graph scores describe relevance, not source quality. Candidate units are evidence fragments; entity hits must resolve to eligible supporting or conflicting fragments before fusion.

Fuse lexical, semantic and graph lists using weighted reciprocal-rank fusion:

`score(d) = sum_j w_j / (60 + rank_j(d))`, with missing-list contribution zero and proposed weights lexical 1.0, semantic 1.0, graph 0.5. Exact identifier requirements remain separately enforced. Deduplicate exact content copies before final selection and retain all source/version lineage; source-independence groups constrain corroboration counts, not identity. Do not collapse contradictory assertions or nearby paraphrases into one fact.

Intent routing activates only relevant branches: identifier requests prioritize the exact lane, numeric requests use structured operators, dependency requests activate traversal, and text questions use hybrid retrieval. Missing branches contribute zero without treating their absence as uncertainty or truth. Pin the branch policy with the fusion configuration.

Before any top-40 or top-20 truncation, reserve mandatory exact-ID evidence and its eligible support/refutation evidence, including contradictory versions required by the query. Reservations count against every fragment and token limit; only remaining slots are filled by fused relevance. If mandatory evidence exceeds a limit or cannot be covered, return `insufficient_evidence` and no generation represented as covering the requested claim; offer a narrower or batch request. Within those rules, select at most 40 fragments for a bounded, version-pinned relevance reranker and at most 20 for generation under a 12,000-token context budget. If reranking fails, use deterministic fusion order. Scores for relevance, extraction uncertainty, evidentiary status and source independence remain separate fields. Preserve the complete candidate/rank manifest outside model context. Packet assembly records retrieved, model-exposed, cited and delivered IDs separately, with exact source anchors and NCP occurrences.

Calibration uses development cases only: test RRF constants 20/60/100 and graph weights 0/0.25/0.5/1, holding candidate and model budgets fixed. Choose by admissible evidence recall@20, then citation-supported answer correctness, then cost. Freeze one configuration before held-out testing. These defaults are explicit hypotheses, not calibrated WLS results.

### 6. Optional sparse spectral branch

Disable spectral retrieval in the initial release candidate. The first experiment uses one relation-specific, undirected, nonnegative operational-connectivity view. Retain directed transport/causal relations in the evidence graph; any symmetrization is explicitly named connectivity-only and does not support directed reachability or causality. Use unit affinity for an eligible endpoint pair, aggregating parallel supporting records by existence rather than citation count. No ownership/citation mixing, negative refutation weights or incompatible physical units.

Order nodes by canonical ID. Drop self-loops in this operator while preserving their evidence records. Construct symmetric A and degree D; choose combinatorial L = D - A. Isolates have zero rows and zero diagonal; compute connected components explicitly and do not confuse their zero modes with useful low-frequency coordinates. Analyze nontrivial components separately. A normalized Laplacian would be a new operator version, not an invisible substitute.

Use a provisional CPU Python/SciPy reference numerical NCP worker, outside Petgraph, while the newly proposed Rust numerical crates are reviewed. The operator/result contract is backend-independent; replace this reference only after equivalent numerical gates and replay tests. Pin the actual qualified environment before implementation. Use dense `eigh` for components up to 256 nodes and sparse `eigsh` above that threshold, selecting `which="SA"` explicitly for smallest algebraic modes of the positive-semidefinite Laplacian. For a connected component of N nodes request q=min(16,N-1) nonconstant modes plus its constant mode. Enforce sparse requested k=q+1<N; the stated N>256 sparse threshold satisfies this. Keep the validated constant mode for the kernel contract and exclude it from distance coordinates. Never apply naive zero-shift inversion to a singular Laplacian. Request up to 16 nonconstant modes per component, with seeded `v0`, `maxiter=5000`, and recorded solver/version. Validate symmetry and finiteness independently: the dense solver is not a symmetry validator. Nonconvergence fails the optional branch; returned partial Ritz pairs are not accepted as a passed job. This uses SciPy's ordinary numerical dependencies, not a custom C++ provider activation. Deterministic ordering and seed aid replay but do not guarantee bit-identical floating-point output. Store operator digest, mapping, dimensions, normalization, convergence status and diagnostics.

Proposed numerical gates: finite entries; nonnegative A; symmetry error at most 1e-12 relative infinity norm; vector norm error and block orthogonality error at most 1e-8; residual `||Lv - lambda*v||₂ / max(||L||∞, |lambda|, 1)` at most 1e-8. Record absolute residual too. These engineering tolerances require validation across supported scales. Repeated/near-repeated eigenvalues are handled as subspaces, not sign-fixed identity coordinates. If the proposed q=16 boundary cuts a repeated or profile-defined near-degenerate eigenvalue cluster, expand to retain the whole cluster only within the registered mode/memory budget and solver applicability limits; otherwise fail the optional spectral branch. The default 16-mode profile therefore fails on a boundary cluster requiring more modes; a separately registered expanded-mode profile can authorize expansion before execution. Determine the boundary with sufficient validated neighboring modes under that profile; if separation cannot be established, fail rather than treating an arbitrarily truncated basis as a stable artifact. Record cluster tolerance, selected subspace and actual q. The provider validates Rust-produced operators independently; serialization success is not a numerical validity check. Ritz gaps are labelled estimates. No certified gap or perturbation-angle guarantee is issued without independently justified unwanted-spectrum bounds.

Define B3 concretely as a component-local truncated heat-coordinate candidate branch. For L eigenpairs (lambda_i,u_i), set scale s=max(||L||∞,1), dimensionless tau=1, and coordinates z_i(v)=exp(-tau*lambda_i/s)*u_i(v), i=1..q; retain the known constant eigenpair (0,1/sqrt(N)) in the manifest, whose coordinate cancels from pair distances. Rank by squared Euclidean distance between these coordinates and each eligible seed in the same component; take at most 50 nearest entity candidates per seed, canonical ID breaking ties. These are truncated heat-coordinate distances, not certified full heat-kernel distances. Do not compare distances across components: combine per-seed candidate ranks by reciprocal rank, then map entity candidates to eligible supporting/refuting evidence fragments and deduplicate before the final fusion. Add a fourth RRF branch with proposed weight 0.25 and the existing constant 60, calibrated only on development data. Components without a seed contribute no candidates; isolates use the exact seed lane. B3 remains disabled until benchmark gates pass. Spectral candidates must resolve to ordinary typed evidence and pass the same fusion and eligibility gates. Timeout, invalid operator, numerical failure, stale scope or lack of demonstrated retrieval benefit falls back to exact hybrid traversal. Never repair a failed spectrum by silently broadening policy, dropping difficult records, or claiming a certified approximation.

### 7. Invalidation, concurrency and complexity

Track reverse derivation dependencies from record versions through fragments, embeddings, snapshots, operators, rankings and packets. Corrections, identity merge/split and revocation invalidate their impact closure. A local edge change invalidates any containing spectral operator globally; “local edit” does not imply local eigenvector effects. Unknown closure forces conservative scope invalidation. New immutable snapshots do not mutate historical records, but revocation blocks serving their derived artifacts.

Cache keys include canonical input-version digest, operation/schema/ontology version, tokenizer/chunker/model/prompt versions where relevant, principal-equivalence proof or principal ID, purpose, policy epoch, temporal mode/cutoffs, snapshot, relation recipe, operator parameters, query AST and output limits. Do not share principal-specific answers through a content-only cache. Policy invalidation uses a serving fence immediately, before asynchronous physical deletion.

Proposed NCP profile: four interactive retrieval jobs and one background spectral job per tenant; queues hold at most 16 interactive and 2 background jobs, with interactive priority. Cap each interactive job at 512 MiB RAM and 64 MiB authorized input chunks, the spectral job at 2 GiB RAM and 256 MiB input, and tenant working memory at 4 GiB. Input chunk manifests preserve the 1 MiB/depth-32 JSON envelope. An interactive eligibility/dependency closure may inspect at most 100,000 dependency records and 250,000 dependency edges, including ineligible intermediates handled inside the trusted eligibility service; do not disclose hidden counts or identifiers. Count temporal traversal states separately and cap them at 20,000. Cap lexical work at 2 million posting visits and semantic work at 100,000 vectors of dimension at most 1,536; hitting either cap yields partial coverage, never an exact-search claim over the larger population. Output is at most 16 pages, each at most 1 MiB JSON including envelope overhead, with bounded fragment snippets and immutable references for large artifacts. Reject oversized preflight requests or return explicit partial/insufficient status rather than silently dropping required data. Closure overflow is fail-closed for the affected scope, not permission to skip eligibility. All work shares the end-to-end deadline; reject oversized plans rather than spawning unbounded subtasks. These resource/cancellation settings are proposed qualification defaults, not measured capacity promises.

For n eligible nodes and m eligible edges, snapshot construction costs O(n log n + m log m) for deterministic sorting and O(n+m) memory. CSR traversal is O(n_b+m_b) plus frontier ordering within visited budgets; temporal states can multiply this cost and are budgeted explicitly. Exact vector search over F fragments of dimension d costs O(Fd), plus O(F log k) top-k selection. Lexical cost depends on traversed postings; worst case scans the eligible postings. Sparse spectral work is approximately O(tmk + tnk²) for t block iterations and k modes, with O(m+nk) memory, not a guaranteed convergence bound. Quotient and dependency-closure builds are linear in processed edges/dependencies plus ordering. Report actual stage timings, memory and model costs before optimizing.

### 8. Qualification plan and stopping gates

Prepare 120 adjudicated questions: 40 development, 40 validation and 40 held-out, grouped by source family/entity/time so near duplicates cannot cross splits. Balance each split across identifier lookup, multi-hop exposure, temporal revisions, requirements/negation and deliberate insufficiency. Retain ambiguous and failed-extraction cases. Separately create 40 deterministic adversarial fixtures covering policy revocation, future contamination, late receipt, identity splits, contradictory citations, missing pages, nested overlap, disconnected/repeated-eigenvalue graphs, cancellation and malicious source instructions.

Compare B0 structured+lexical, B1 semantic hybrid, B2 typed graph expansion, and B3 optional spectral candidates at matched inputs and budgets. Report recall@20, precision, citation correctness, scope/negation preservation, answer correctness, abstention, completeness disclosures, forbidden/model exposure, latency percentiles, peak memory and cost, with denominators and grouped uncertainty intervals. Forty held-out questions are an initial qualification set, not proof of broad statistical superiority.

Release gates require zero forbidden-record or future-evidence exposure on fixtures, deterministic ID/provenance roundtrips, correct partial-result semantics and complete mandatory operator checks. Admit B2/B3 only with predeclared task-specific evidence gains and no safety/coverage regression; inconclusive benefit retains the simpler baseline. Benchmark synthetic scale tiers of 10,000/100,000/1,000,000 nodes at mean directed degrees 4 and 20, including hub/skew cases, only after resource review. No results in this document are measured.

### Source basis

This design operationalizes the supplied *WLS Retrieval Engineering Blueprint*, §§1–9, and *WLS Critical Literature Study*, executive findings and spectral §§1–6 plus rigorous extension A–E. Those studies supply source-level references and limitations; this document adds proposed budgets, algorithms and gates rather than importing their cited papers' performance numbers. The earlier study inspected checkpoint `602b3ea912b298a6e2216b7c1592d4c1ff5755ea`; the coordinating architecture review reports current head `ef3baeb591d070b81dd994283eb0fc5d3744b057`, retaining the eleven core contracts with measurement/time and MapLibre preparation additions. Verify compatibility at that head before implementation. Numerical selection follows the official [SciPy eigsh contract](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.eigsh.html), verified by the coordinating review; no package version is claimed installed or qualified.
