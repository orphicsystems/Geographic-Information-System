# Retained science in bounded retrieval

The original six-tag read profile remains supported. The additive profile
`wls:retrieval-retained-science-ast.v1` supports those tags plus Aggregate,
TemporalJoin, SpatialFilter and Semantic. AssemblePacket remains unavailable.
No strict native v1 packet or retrieval-result schema is widened.

An immutable `wls:retrieval-arguments` record still uses
`wls.retrieval-plan-arguments.v1` with kind and parameters. For Aggregate and
TemporalJoin, parameters are exactly `{occurrence_ref}` and the argument's direct
input references include that admitted occurrence. The occurrence must identify
the fixed operation, product, purpose, original cutoff and original independently
resolved request. Its native result/recording/parameter/output identities are
checked without rerunning. The request's analytical_operation_refs must name the
used registered operations and cannot contain an unused or arbitrary operation.

Owner preparation is explicit:

```
node tools/prepare_read_analysis.mjs LEDGER_ROOT OWNER_REQUEST_JSON
```

The owner JSON has exactly inputRef, product, cutoff, authority and conditions.
The inputRef names an admitted `wls:scientific-input` whose native document has
schema `wls.retained-read-analysis-request.v1`, operation, purpose, cutoff,
bindings, parameters and coverage. Bindings has observations (up to 32 immutable
scientific artifact IDs) and basis (a retained artifact ID or null). Direct input
membership must agree exactly. Each observation has schema
`wls.read-analysis-observation.v1`, record_ref (an independently retained domain
node), quantity and interval. Its direct dependencies bind that domain node and
any quantity basis. Every noninternal dependency requires its own reviewed access
binding; permission cannot be laundered through a copied artifact. The existing
scientific rights/expiry/purpose and Ledger/NCP owners are retained.

Aggregate parameters are `{method: "count-records"}` or
`{method: "sum", basis_ref}`. A quantity has numerator/denominator integer strings
and basis_ref. Its retained `wls.quantity-basis.v2` dimensions must be complete and
identical by reference; denominator is positive. Summation is exact over the
listed declared values, with bounded rational arithmetic. It supplies no physical
additivity, independence, uncertainty or global coverage guarantee. The read node
must consume a complete explicit ResolveEntity/Filter root, with at most twenty
records; it cannot turn a ranked, selected or truncated corpus into a total.

TemporalJoin parameters are predicate `overlaps-half-open`, left_refs and
right_refs (each at most 32). The union equals the bound observation domain set.
An interval is null (unknown) or has start/end/end_kind. UTC-second instants are
strict; a finite end is declared, while a null end requires declared-open. Empty
intervals and unknown ends masquerading as infinity refuse. Unknown intervals
produce partial coverage, not a complete negative. Pair output is capped at 256.
This profile is simultaneous validity, not chronological traversal or causality.

SpatialFilter parameters are `{assessments}` with at most sixteen
`{record_ref, occurrence_ref}` entries. Both references are direct argument inputs.
Each completed existing route/region or region/region NCP intersection must bind a
geometry input depending on that domain record. Only EPSG:4326, no vertical datum,
and the existing inclusive local `wls:lonlat-linear-e7.v1` profile are accepted.
Native byte digests and geometry limitations survive. Current access and historical
rights at the geometry input cutoff are independently required.

Semantic parameters are text, model_ref, query_embedding_ref and embedding_refs.
The request model_profile_ref equals model_ref. A retained
`wls.retained-embedding-model.v1` scientific artifact binds model_bundle_ref,
model_bundle_digest, preprocessing_ref, dimension, context_policy and origin.
The bundle is a separately retained `wls:model-bundle` record; all dependencies
must exist and satisfy cutoff/current access. This profile accepts frozen-external
and individual-document-only, and refuses WLS-trained/context-dependent models.
No code path downloads or loads the bundle for inference.

Each `wls.retained-embedding.v1` artifact binds model_ref, content_digest,
record_ref and a normalized vector. A query embedding has null record_ref and the
exact query-text digest; a document vector binds its domain record and exact
frozen text. All vectors for the node's entire parent set are required. Dimension
is at most 1536, at most 200 retained vectors, and zero/unnormalized vectors refuse.
Cosine and fusion relevance scores are returned separately from scientific/source
verification. Native ranking of authored vector fixtures is not a trained-model
or adjudicated retrieval-quality pass.

The recorded launcher uses a separate disposable retrieval-index directory. Its
`wls.exact-scan-index.v1` generation binds the authorized sorted corpus and serving
scope. The build manifest exposes index_generation_ref; exact requests name that
reference through the existing snapshot_requirement. Missing/stale/corrupt or
unpublished exact generations refuse. Atomic publication and a single writer
exclude mixed generations; an interrupted writer leaves future builds unavailable
until the operator explicitly rebuilds this disposable directory. Already
published exact generations remain readable if authorized and intact. The data
is never a replacement for Ledger or an NCP occurrence.


## Native packet adapter

`wls:retrieval-packet-ast.v1` admits the same bounded read tags plus a terminal
`AssemblePacket` with one parent and empty parameters. The request must explicitly
select evidence_packet and the nonpaged interactive budget. Rust refuses empty or
more than twenty selected records and any nonterminal packet stage. The host also
compares the final native stage membership to the delivered candidates; no silent
truncation can become a packet covering a larger set.

The negotiated adapter `wls:retrieval-native-evidence-packet.v1` packages evidence
artifacts only. It uses the inspected existing Python `wls.evidence-packet.v1`
family: schema, investigation, manifest, artifactsHex, createdAt,
externalDelivery=false, limitations and packetDigest. No native claim field is
invented. A closed bounded member schema and separate mapping/delivery schemas
are pinned under contracts/json-schema; the generator is
`tools/generate_packet_adapter_contracts.py`.

The packet preserves exact Ledger bytes and revisions. A direct qualified byte
scope and all transitive source permissions must allow historical and current
redistribution for inclusion. Unqualified records remain explicit reference-only
manifest entries. This is not an external sender or an export-rights grant.
Source anchors retain the exact raw-record revision, normalized row, byte offsets,
artifact and span digest. Standalone retained sources use an explicit whole-artifact
byte locator; missing source locators and other omissions are stated rather than
fabricated. The mapping does not infer physical claims or independent corroboration.

Analytical packet composition also includes each exact retained NCP occurrence
and its input closure. The mapping keeps operation, execution, result and native
record digest identities separate. Native seal reopening performs no execution;
occurrence bytes remain reference-only without a direct redistribution grant.

Native packet and mapping handles are immutable projections. The fresh delivery
sidecar binds normalized request, semantic snapshot, build, exposure, exact native
packet digest and current access attestation. Retrieved, model-exposed, cited,
delivered, byte-delivered and reference-only sets stay distinct. Retry/restart
reopens the same native bytes without ranking, NCP execution or Ledger admission.
Every result/artifact rechecks the current policy/index fence and included-byte
redistribution expiry. Broader packet UI workflows and full D1 acceptance remain
open.
