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

At initialization the target was resolved by repository ID 1424870323. GitHub reported the
name `notationsystems/World-Logistics-System`, private, no branches, size zero,
and pull/push/admin access. The product remains World Logistics Systems. This was
the existing repository, not a newly created destination. It now contains the private
implementation commits; identity/privacy/access are rechecked before writes.

Only narrow read views belong in Bevy. Workers, ingestion and external sharing
are not reachable through those views. Missing source/authority integrations
must remain blocked and visible; the fixture reader cannot impersonate them.

The current native adapters exercise the actual selected authority modules in isolated
local integration tests. They do not establish an operational configured canonical
service or genuine-source collection. See integration-gates.md and qualification/report.md.
