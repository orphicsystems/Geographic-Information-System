# Selected upstream runtimes

These are verbatim subsets of the owner's supplied/pinned sources. Exact
source/destination hashes are in `docs/reference-inventory/vendored-runtime.json`.
They retain the native `daf`, `scout`, `evidence`, `ciw`, `state_estimation_testbed`,
`cbsr` and Ledger method identities. No package claims the upstream's full surface.

Data Intake is Apache-2.0; NCP and Recompiler are AGPL-3.0 (see their original
LICENSE files); Bench is Apache-2.0. The supplied Ledger archive has no root
LICENSE. Its selected source is retained for this owner's private integration;
no distribution, deployment or third-party licence clearance is asserted.
SCOUT's source is pinned at 5e146d5924675cd7b6e1d1ed44fb39f5da012610, now under
repository ID 1340058242 / Notations-Compute-Runtime, with no root licence present in the pinned tree; redistribution remains blocked.

Ledger bindings call these unchanged admission/storage methods against the
operator-bound Ledger database. WLS adds no replacement canonical journal.
Qualification databases are isolated synthetic test instances. Canonical use
still requires the actual configured Ledger authority, rights and admission role.
