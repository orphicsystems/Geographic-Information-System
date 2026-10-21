# Authority and implementation boundaries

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
