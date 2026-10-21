# Authority and implementation boundaries

The [commercial R01–R12 execution ledger](commercial-execution-packages.md) refits every package’s scope, dependencies, deliverables and acceptance tests. Execute in that order; retain every unresolved obligation and original task. Independent preparation is not ordered acceptance.

## Current data-vendor architecture direction — 21 October 2026

The primary deliverable is a maintained canonical industrial data product. Internal interoperability supports customer-facing coherence and scoped verification. [The dated decision](adr/20261021-canonical-data-vendor.md), [capability mapping](vendor-refit.md) and [module inventory](vendor-refit-inventory.json) refit the full engineering system, including all shared components; they do not replace or remove it.

Source-specific assertions retain their original IDs, source lineage and time semantics. Ledger review decisions and FrameMapper projections preserve alternative identities and conflicts separately from those assertions. Reversible merge/split work issues new superseding decisions and release versions, preserving prior IDs, rulings and snapshots. WLS release composition references native evidence packets, source assertions, reviewed projections, verification reports and NCP occurrences; it creates no alternate canonical store. Canonical does not mean absolute truth. Every verification must specify checked targets, evidence, method and limitations.

The local `services/pipeline/data-release.mjs` implementation provides versioned release composition/reopening, record-selection diff and review transitions, quality/missingness/freshness fields, and current rights/purpose/commercial-use checks for local export preparation. Its implementation and test status are tracked in the current status index, not inferred from this design paragraph. `python/wls/ledger_snapshot.py` implements bounded local cold backup/verified restore; it is not production PostgreSQL/PostGIS or independent disaster-recovery acceptance. Broader ontology/concordance, delivery/entitlement integration, genuine data and customer evaluations remain engineering work.

Repository identity was checked as ID 1424870323, private `orphicsystems/World-Logistics-System`, main `8b457fb9dcf700043214859398bfb5ab898be3b4` on 21 October. Later commits described in the local status are integration work, not remote main. Older identity/baseline paragraphs below are historical.

The owner authorized implementation on 18 October 2026. The governing work order
remains `work-order.md`; no task or product has been removed from its scope.

Data Intake (`daf`) owns source acquisition and extraction. Ledger owns canonical
retention, admission, rights and corrections. NCP (`ciw`) owns registered operations
and execution occurrences. WLS owns logistics/material/procurement contracts,
projections and investigation presentation. This repository adds no canonical journal.

An offline fixture is explicitly synthetic. Its local evidence bytes and identifiers
are test inputs, never a Ledger admission. Neither a schema pass nor a successful
render upgrades it to recorded genuine-source evidence.

Reference imports preserve package/provider/schema names. Native Bench UTF-8 and
Recompiler ASCII-escaped JSON digests are distinct from the outer envelope digest.
Upstream licenses remain attached. No distribution clearance is inferred from a
private build or from process isolation.

The target is repository ID 1424870323, `notationsystems/World-Logistics-System`.
An earlier GitHub check recorded nonempty private main at
`602b3ea912b298a6e2216b7c1592d4c1ff5755ea` and reported push access. That commit
is an ancestor of main. It is not the current baseline. The status index uses main
at `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`. This paragraph does not repeat a
live access check. Earlier empty-repository observations are initialization
history and do not describe the current baseline.
The product remains World Logistics Systems; identity/privacy/access are rechecked before writes.

Only narrow read views belong in Bevy. Workers, ingestion and external sharing
are not reachable through those views. Missing source/authority integrations
must remain blocked and visible; the fixture reader cannot impersonate them.

The current native adapters exercise the actual selected authority modules in isolated
local integration tests. They do not establish an operational configured canonical
service or genuine-source collection. See integration-gates.md and qualification/report.md.
