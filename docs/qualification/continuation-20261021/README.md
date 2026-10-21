# Local continuation — 21 October 2026

Later semantic-review continuation: [review and findings](semantic-review.md), [complete revalidation](semantic-full/checks.json), and [all R01–R12 refitted packages](../../commercial-execution-packages.md). The original final-full receipt below remains evidence for its earlier source tree. No package is closed.

Release remains **NO-GO**. Work is local to `codex/local-integration-20261021`
in `/workspace/wls-integration`. Nothing was pushed, uploaded, sent or deployed.
Windows PR14 remains excluded. GPU and disabled-extension holds remain in place.

## Final integrated verification

All nine stages passed on Linux x86_64, CPU only: **849 Python, 1033 Node,
109 Rust tests**, builds and typecheck. Exact pins: Python 3.12.14, Node 24.19.0,
Rust 1.90.0. Source/input manifest (884 files):
`sha256:47f87c06b311f7a2422ca1b93570465c24fe80c1a3bebb4d339c2c511339638c`.
`final-full/checks.json` and nine fresh logs bind this one unchanged source tree.
Node reported zero failures, skips, cancellations or todo tests. This is local
verification, not hosted CI, Windows testing or production qualification.

## Implemented

- Preserved integration checkpoint `d8f30c490a1c82ce7894a722450eb4dbd0d53565`
  and completed its entire nine-stage pinned CPU suite: Python 844, Node 1030,
  Rust 109 passing. `d8f30c4-full/` contains only the fresh stage logs and receipts.
  Historical files accidentally copied alongside that receipt were removed from
  that new directory; their original `docs/qualification/current` copies remain.
- Commit `35e033ed7dfb3d291559d1597e75d75c59b9a599` added bounded cold Ledger
  backup and native-verified create-only recovery. Recovery excludes UI session
  capabilities, rejects active ownership/tampering, preserves native rights and
  verifies records before restoring. See `../../cold-recovery.md` and focused log.
  The synthetic exercise retained 15 records in 1,008 files / 40,349,616 bytes;
  measured backup 0.2023 s and restore 1.3377 s are local observations, not RTOs.
- Added a native retained industrial release projection and schema, additive
  purpose propagation, three-product source lineage, separate source assertions
  and reviewed projections, merge/split/reversal/conflict history, immutable prior
  snapshots, change feed, quality/missingness and commercial-rights export gates.
  `../../data-product-releases.md` describes the APIs and exact verification scope.
  Synthetic focused tests passed; `synthetic-data-release.json` is labeled evidence
  from authored fixtures, not a genuine customer data product.
- Refit authoritative work orders, architecture, charters, status and agent startup
  guidance. Inventory: 327 owned modules and 218 selected shared files, plus links
  to other governing shared inventories. All 104 tasks, 32 D1 sections and original
  acceptance/hold ledgers are retained. No acceptance was promoted by documentation.

## Exact remaining inputs and independently executable work

1. **Genuine release:** named source-rights reviewer and canonical admission
   authority; action-specific terms evidence, rights version, purpose/product,
   effective/review/expiry dates; a permitted Canadian PE HS3901 vintage; a
   procurement original/amendment pair with exact source passages; qualified
   corridor coverage. Ontario 511 specifically needs an existing owner-supplied
   credential if chosen. No credential creation/configuration is authorized.
   Existing genuine captures and terms captures remain distinct from rights
   qualification, canonical admission, three-function execution and replay.
   Once those inputs exist, run the existing admission/execution/release APIs;
   do not substitute this synthetic release for genuine acceptance.
2. **Independent execution:** approved independently provisioned CPU host and
   matching offline caches, then exact authorization to publish/run CI. Local
   workflow configuration and clean source-only installation are already prepared;
   neither establishes hosted execution or an independent clean host.
3. **Production qualification:** selected storage topology, service identity/access
   policy, recovery operator, off-host backup destination/retention, RPO/RTO and
   supported hardware. Local storage/revocation/cold-recovery engineering and
   failure tests proceeded independently; actual PostgreSQL/PostGIS, distributed
   authentication and disaster recovery require these deployment inputs.
4. **Rights decisions:** Ledger/SCOUT ownership or licenses, root project license,
   intended distribution/hosting model for GPL/AGPL review, source-specific
   commercial display/redistribution permission and attribution. See the preceding
   `../integration-20261021/rights-review.md`; documentary findings do not grant rights.
5. **Independent evaluation:** paired baseline/product analyst observations on the
   same vintages/cutoffs; adjudicated consequential changes, false links, semantic
   citation support and original/replay digests. Harness and metric arithmetic are
   implemented. Human accuracy, effort savings, demand, pricing and moat remain
   unmeasured. Capture-age and structural coverage metrics do not replace them.

Broader ontology/concordance and customer-specific entitlement/delivery protocols
remain explicit engineering work in the full-system mapping; they are not claimed
complete. Local development can continue once those concrete product contracts are
specified. Approval to publish must name the exact content and destination. No
publication approval is presumed from approval to implement locally.
