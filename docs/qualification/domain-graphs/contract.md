# Retained domain graphs

The browser and native dashboard read original typed graph documents associated
with the committed product projection. They expose original node/relationship
identity, source dependencies, byte digests and explicit relationship-review
history. They do not create another graph authority or execute graph analysis.

Owner configuration uses `wls.recorded-reader-bindings.v5`, retaining the existing
`projectionRefs`, `purpose`, `domainRefs`, `spatialAssetPins` and `scientificPins`,
and adding `graphPins`. Earlier manifest profiles remain closed and readable.
Each graph pin contains exactly:

```json
{
  "product": "materials",
  "projectionRef": "owner:original-projection",
  "purpose": "owner:authorized-purpose",
  "inputCutoff": "2026-10-19T00:20:00Z",
  "nodeRefs": ["owner:original-node"],
  "relationRefs": [],
  "reviewRefs": []
}
```

These identifiers are illustrative, not installed evidence or permission.
Graph product, projection, purpose and input cutoff must match the retained
projection. Pins are snapshotted at reader creation. The existing retrieval
`domainRefs` field does not implicitly grant this graph scope.

`GET /v2/domain-context` and read-only MCP `wls_domain_context` accept only
`product`, `projectionRef`, `cutoff` and optional `ref`. The optional reference
must belong to the configured graph's original dependency closure. The browser
BFF derives the scope from its committed view through `/api/domain-graph` and
`/api/domain-record?ref=…`. It requires a successfully delivered original graph
before record inspection and keeps that entire graph as the access guard.
Public requests cannot supply a purpose, graph roots, URL, effective time or
execution instruction.

Typed nodes and relationships use the existing retained v1 contracts. Every
relationship binds exact configured endpoints and includes both endpoints in
its original input references. Every typed root and ordinary dependency needs
an independent access binding with exact qualification-record membership,
product/purpose scope, original reviewed terms and all four historical/current
actions. Normalized sources use the existing retained normalization validation plus an
explicit historical/current access gate; that access expiry also constrains
final delivery.
Internal review documents must pass their original closed review contract and
predecessor/evidence clocks. NCP/projection documents encountered as graph
dependencies require their own explicit access binding; their kind alone does
not authorize source inspection.

V1 relationships do not record an inference basis. Both clients show
`inferenceBasis: not-recorded`. Explicit review associations must match the
original relationship ID, endpoints and relationship type exactly. Accepted and
rejected statuses remain named-reviewer testimony with their own effective
intervals and predecessor IDs. The graph uses `system-available-as-of`,
`effectiveAt: null` and `activeAdjudication: not-evaluated`. It does not substitute
the availability cutoff for world-effective time or treat disjoint review
intervals as a conflict. Admission does not establish physical truth.

The read budgets are two concurrent operations, eight seconds, 8,192 Ledger
calls, 512 distinct records, 16 MiB total input, 1 MiB per record, 128 KiB per
record metadata, 10,000 policy-inventory rows, 8,192 document dependencies and
dependency depth 32. Configuration is limited to 16 pins, 32 nodes, 64
relationships and 32 reviews per pin, 256 total configured roots and 64 KiB of
pin JSON. Responses are at most 1 MiB. Original source content is complete UTF-8
or hex up to 32 KiB; larger records explicitly withhold content while retaining
the original identity. No content is silently truncated.

Every retained read checks original admitted bytes and metadata fingerprints.
Delivery rechecks the projection, complete graph closure, policy epoch and
minimum permission horizon. HTTP/BFF delivery, including serialization, shares
the original eight-second deadline. Browser state polling includes the full
graph guard under its existing four-second server deadline and six-second client
timeout. Graph and source values clear on pending navigation, access failure and
refresh. Obsolete responses cannot replace a newer view or selection.

The native worker uses one coalesced pending intent and one active read. It
checks scope and view/selection generation before accepting a result, clears
graph/content while refreshing, and refreshes access every five seconds. Source
selection reads the full graph, the selected record and the full graph again,
requiring the original graph fingerprint throughout one shared ten-second
client deadline. This is bounded reauthorization, not an atomic permission
transaction across network requests.

Both clients verify the digest of complete original source content. Layout
positions have no physical meaning. Graph controls select exact retained
records; names, shared sources and layout positions do not invent links to
product rows. Browser keyboard traversal and inspector focus are exercised in
the software walkthrough. Named assistive-technology and physical hardware
acceptance remain separate.

The shared 52-case TypeScript/Rust corpus includes original source bytes, hex
content, explicit oversized-content refusal, scope/identity changes, invalid
review links, unsupported adjudication, duplicate roots/dependencies, cycles
and extra authority fields. Rust runs every case through both Serde's parser and
the production strict HTTP parser. The fixture includes entity, facility,
material and source nodes; its original accepted/rejected reviews and rights
declarations are authored software inputs, not genuine source qualification.

The wider T36/T37 workflows remain partial. Saved graph selection, explicit
world-effective adjudication, original inference-provenance profiles and the
remaining incident/source-age/result workflows require further work. Release
acceptance does not follow from this graph implementation.
