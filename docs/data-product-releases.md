# Retained industrial data releases

The local API in `services/pipeline/data-release.mjs` composes existing Ledger
packets; it does not create another canonical store. Read the
[vendor decision](adr/20261021-canonical-data-vendor.md),
[full capability mapping](vendor-refit.md) and
[cold recovery procedure](cold-recovery.md) alongside this contract.

`retainIndustrialRelease(ledger, {input, previousReleaseRef, authority, conditions,
at})` retains a native release document. Input names a dataset, revision, purpose,
material profile, cutoff and exactly three packet slots: materials, corridor,
procurement. A slot may explicitly be null. A missing slot remains visible and
prevents commercial export preparation. Canada polyethylene and historical
polypropylene profiles cannot be relabeled across source rows.

The caller supplies previously admitted packets and authorized retention context.
Source collection, rights qualification, canonical admission and NCP execution
remain separate upstream steps. A captured page or a terms document alone does
not satisfy those steps. This API does not register a new NCP operation.

The versioned schema is
`contracts/json-schema/wls.industrial-data-release.v1.json`. Each release binds
native record IDs/digests, source assertions, selected reviewed projections,
identity decisions and supersession, scoped verification reports, capture ages,
missingness and quality denominators. Source assertions remain distinct from
reviewed canonical projections. Rival decisions and contradictory alternatives
are retained. The previous release reference and change feed preserve selection
changes and review transitions without deleting earlier evidence.

`reopenIndustrialRelease(ledger, id)` verifies the release and recomposes its
snapshot from the original retained packets. Its `authorizeDelivery()` callback
rechecks current native permissions and rejects altered response objects.
This proves retained snapshot recomposition, not fresh acquisition or a new
execution of the original NCP analysis. Existing NCP replay remains separately
required for analytical replay claims.

`prepareIndustrialExport(ledger, id, {recipient, actor, purpose})` requires current
purpose, redistribution and commercial-use qualifications, all three products,
and complete permitted packet bytes. Predecessor context used in the diff must
also remain permitted. It returns local bytes, a disabled preview and a delivery
authorization callback. There is no sender or public endpoint. Actual publication
requires separate approval and an implemented customer delivery/entitlement path.

Tests in `tests/industrial-data-release.test.mjs` use explicitly authored synthetic
source fixtures. They exercise merge, split, reversal, rival decisions, retained
historical reopening after restart, profile separation, missingness, mutation,
purpose/commercial-rights refusal and revocation. The captured synthetic releases
in `qualification/continuation-20261021/synthetic-data-release.json` are examples
for review, not a genuine industrial dataset or human accuracy evaluation.

Exact-byte citation coverage tests source span hashes; it does not establish
semantic support or source truth. Capture age is not publisher freshness.
False entity links, market coverage and analyst value remain unknown until
independently measured. Those gaps are explicit engineering/evaluation work;
they do not narrow the retained capability set.
