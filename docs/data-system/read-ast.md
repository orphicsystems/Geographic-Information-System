# Ledger-resolved read plans and candidate pages

This extends the existing read service and ephemeral Rust/Petgraph projection. It
does not create a canonical store, NCP occurrence journal or model permission.

`wls:retrieval-read-ast.v1` executes six closed read operators in Rust:
`ResolveEntity`, `Filter`, `Lexical`, `Expand`, `Fuse`, `SelectEvidence`. The final
node is the single output sink; disconnected work, forward references, duplicate
inputs, unknown parameters and higher resource limits refuse. ResolveEntity means
exact retained record selection; it never resolves an ambiguous company name.
This profile uses explicit ResolveEntity nodes and requires an empty top-level
`entity_refs` list. Existing text requests retain their exact-ID evidence lane.

Each public AST node's `arguments_ref` names an independently resolved Ledger
record of kind `wls:retrieval-arguments`. Its closed body is
`{schema: "wls.retrieval-plan-arguments.v1", kind, parameters}`. Parameters are:

| Operator | Closed parameters | Read behavior |
|---|---|---|
| ResolveEntity / Filter | `record_ids`, at most 32 distinct exact IDs | Intersect with eligible input; absent IDs refuse |
| Lexical | `text`, at most 4,096 UTF-8 bytes | BM25 statistics use this node's eligible input corpus |
| Expand | `transitions`, `accepting` | Existing typed bounded automaton; retain edge/version witnesses |
| Fuse | Empty object | Deterministic equal-weight RRF with constant 60; distinct from the text baseline's branch weighting |
| SelectEvidence | Integer `limit` in 1–40 | Explicit output selection, never a corpus-total claim |

Arguments require an explicit scoped `accessBinding`. Current source, product and
purpose rights apply to their full dependency closure, including source documents
outside the initial product input list. Rust validates the resolved AST again;
the transport digest binds documents, relations and the exact plan. Truncated
graph stages propagate partial coverage to consumers and the final result.

The optional host reader manifest `wls.recorded-reader-bindings.v2` has exactly
`schema`, `projectionRefs`, `purpose`, `domainRefs`. It selects up to 256 immutable
domain assertion records. No request can add an arbitrary graph root.

- `wls:retrieval-node` body: schema `wls.retrieval-domain-node.v1`, `node_type`,
  `text`, `effective_from`, `effective_to`. It requires evidence `inputRefs` and a
  source/product/purpose-qualified access binding. A node is a retained assertion,
  not a new adjudicated physical entity or a provider-name merge.
- `wls:retrieval-relation` body: schema `wls.retrieval-domain-relation.v1`,
  `source_ref`, `target_ref`, `relation_type`, `effective_from`, `effective_to`.
  Both endpoint references must be declared dependencies and host-selected nodes.
- `wls.domain-retrieval-ontology.v1` retains a revision and relation signatures
  `{id, source_types, target_types}`. Unknown relation families and wrong endpoint
  types refuse before traversal. The old document-only ontology stays supported
  with an empty relation set.

System availability/admission applies to every dependency. The valid-at mode
filters before lexical features or graph construction. Authored intervals are
half-open; a declared null end is open-ended. A null start is unknown. For source
rows an unknown observed end is not promoted to an open interval: those rows are
excluded from exact valid-at ranking and coverage is partial. Profiles requiring
world-valid evidence dependencies still refuse until those semantics are qualified.

`wls:interactive-paged.v1` selects ten records per page from the same bounded
20-candidate result. `page.total` counts pages of this candidate set, never all
matches in the corpus. Opaque tokens bind normalized request, principal, purpose,
output and semantic snapshot. A page request keeps the original `request_id` and
adds only `page_request`; changing any normalized parameter refuses. Unknown pages
cannot start ranking. Publication/restart restores the pinned result and pages
without computation. Every delivery rechecks current rights and creates fresh
delivery/access identities. At most 64 transient delivery artifacts per request
remain addressable; immutable retained computation artifacts have a separate lifetime.

Browser capabilities also bind a token to its issued session/view/query. View
changes and denials clear them; changing the typed query clears the next-page
control. Native retries reattest the selected page and ignore an older page response.

MCP has `wls_retrieval` with a bounded serialized request and
`wls_retrieval_artifact` with an artifact reference. `WLS_MCP_STDIO=1` starts these
alongside the existing recorded host in one process, using its same Ledger owner
and read policy. The host writes diagnostics to stderr in that mode. No additional
database owner, remote relay, execution command or collection tool is exposed.

Still unqualified: the five other AST operators, learned model/index deployment,
full spatial/temporal/scientific composition, native packet adaptation, production
authentication, complete domain adjudication and the required 120-question benefit
benchmark. The native/SQL tests and UI doubles are not that benchmark.
