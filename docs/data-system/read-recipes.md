# Retained read recipes and packet inspectors

Optional host configuration `WLS_READ_RECIPES` names a local JSON file, loaded once
at startup by the recorded host and native client. It is not a browser path or an
acquisition URL. Strict UTF-8/duplicate-key/depth checks and a 16 KiB cap apply.
The closed `wls.read-recipe-catalog.v1` has exactly `schema` and `recipes` (0–16).
Each recipe has exactly `id`, `label`, `product`, `contract_profile_ref`, `intent`,
`relation_type_refs`, `analytical_operation_refs`, `model_profile_ref` (or null),
`output_kind` and `budget_profile_ref`.

Identifiers/labels are bounded UTF-8. HTTP/file/data/script URLs cannot be argument
references. Intents are inert typed plans with 1–16 ordered nodes from the existing
eleven read tags. Arguments name immutable Ledger records. Inline parameters,
execution commands, principals, purposes, clocks, grants and resource increases
refuse. Science/model references consume already-retained qualified outputs; they
cannot prepare, download, infer or replay. Packet plans must end in AssemblePacket
under the packet AST profile and nonpaged interactive budget. The shared synthetic
fixture is fixtures/synthetic/read-recipes.json; it is not automatically activated.

The session-protected GET `/api/read-recipes` returns `wls.read-recipe-view.v1`
after an admitted projection is pinned. Only that product's host template labels,
opaque template IDs, output kinds and stage names appear. Argument/model record
references remain server-side, not discoverable prior to their own authorization.
A template grants no permission or evidence availability. POST `/api/retrieval`
accepts either the existing text fields or exactly `requestId`, `recipeId` and an
optional `continuationToken`. The server inserts purpose, product, shown cutoff
and internal-display/admitted scope, then uses the strict existing wire validator.
Unknown/cross-product recipes and caller authority/plan fields refuse. Page tokens
bind recipe/text selection, session, view and original request.

Ledger independently resolves argument/occurrence revisions, the full historical
prerequisite closure and current access. Native requests use the same closed
catalog and existing wire validator. Retries retain request identity; changing a
recipe/query or projection clears stale delivery state. There is no new canonical
or execution journal. Editing config does not rewrite an old retained result.

Inspectors show operation/answer/coverage separately, exact candidate revisions,
packet byte inclusions/exclusions, rights references, source byte locators and
distinct original operation/execution/result/native digest fields. Browser packet,
mapping and fresh delivery-sidecar handles must be issued by its successful read;
current rights and generation fences apply to every handle. Clients check packet,
request and access-snapshot bindings. This is retained-evidence presentation, not
independent source authentication, physical truth or decision acceptance. No sender
or external upload/download path is added.

Browser controls and source disclosures are keyboard operable, with a structured
candidate table and visible partial/unavailable status. Native work remains on its
bounded background channel. Native graphics, full assistive technology, large-load
performance, saved typed-read narratives, general plan editing, genuine products
and production roles remain unqualified/open.

## Retained-only restoration

POST `/v1/retrieval/reopen` accepts the existing closed request and can only reopen
its retained result. It never claims a missing request or invokes the ranking
kernel. Current scope/closure/index/access checks and a fresh delivery attestation
still apply. Native automatic refresh and next-page requests use this route.

The browser's `wls.map-saved-view.v2` stores only semantic view fields, inert private
notes and the exact original successful read request/attempt/snapshot. The request
stays server-side. A restore uses the retained-only route, then issues fresh local
handles. Missing results, changed source closure, purpose mismatch, revoked rights
and mismatched attempt/snapshot refuse. Older v1 saved views are validated and
migrated without their transient session/receipt history. Current projection and
retained-read guards also cover subsequent polling. A saved note is authored
interpretation, not evidence or a permission grant. Native wls.view.v2 bookmarks now retain the exact request, selection, original
attempt and semantic snapshot. Restore waits for the pinned projection and checks
current host purpose before reopening; missing results never rerank. Old v1 views
remain readable. Ordered revisioned narratives and native graphics/AT qualification
remain open.
