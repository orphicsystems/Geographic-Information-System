# Private CI qualification status

A manual-only workflow is configured for the owner-provisioned
`self-hosted, wls-private-qualified` runner class. The runner must provide
Node 24.19.0, Python 3.12.14, Rust 1.90.0, an offline npm/Cargo cache and
`/opt/wls/wheelhouse`. Checkout is pinned to the reviewed actions/checkout
commit. It retains no Git credential and has read-only repository permissions.

No workflow run was dispatched or qualified in this environment. A configured
workflow is not a hosted-CI pass. There are no automatic push/PR triggers,
artifact uploads, notifications, production credentials or GPU jobs.

The equivalent local CPU commands have run; their results are in current/checks.json.
A clean environment and fully hashed wheelhouse still need packaging qualification.

The 20 October runner-list read returned HTTP 403: “Resource not accessible by
integration.” This proves that the current integration cannot inspect that API;
it does not prove that no runner exists. Private Git, GraphQL repository identity
and draft PR access work. No workflow was dispatched. Current local source-only
reproduction is recorded independently from hosted qualification.
