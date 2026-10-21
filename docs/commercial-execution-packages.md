# Commercial execution packages R01–R12

21 October 2026. Governing owner-directed refit of every remaining package. Read
[the decision](adr/20261021-canonical-data-vendor.md), [full capability map](vendor-refit.md),
[current status](status/current.md) and [machine-readable ledger](commercial-execution-packages.json).
All original 104 tasks and 32 D1 sections remain. Execute these packages in order;
blocked prerequisites allow independent permitted preparation, not ordered acceptance.
No package closes from partial local tests. Release remains **NO-GO**.

## R01 — Genuine Canadian polyethylene data product (partial)

Deliver a versioned Canada PE HS3901 data release with source assertions, reviewed entities, scoped verification, customer drilldown and exact analytical replay; retain the dossier as a product explanation surface.

**Dependencies**

- Permitted PE source vintage and source-specific profile
- Named canonical admission decisions
- R02/R03 rights prerequisites for intended delivery

**Deliverables**

- Versioned PE release, schema, lineage, change feed and missingness
- Both-client source/assertion/review drilldown
- Original and replayed NCP identities and comparison receipt

**Acceptance tests**

- Trace every displayed claim to admitted permitted bytes and its scoped review
- Reexecute the retained original analysis and compare declared deterministic outputs; distinguish reopening
- Reject PP substitution, grade inference and supplier-stock claims from HS headings

**Existing evidence**

- python/wls/premise.py
- contracts/materials/product-profiles.v1.json
- docs/qualification/integration-20261021/workflow-preflight.json

**New local work**

- Native release projection, schema, purpose fences and synthetic three-function tests implemented
- Version successor purpose/profile boundary hardened

**Remaining acceptance**

- Genuine PE vintage, admission, complete drilldown and analytical replay not accepted

## R02 — Code and product distribution rights (partial)

Make the selected commercial hosting/distribution model reviewable for all retained shared components without silently removing functionality.

**Dependencies**

- Owner selection of distribution/hosting model
- Ownership or licensing evidence for unlicensed components

**Deliverables**

- Root license decision
- Ledger/SCOUT ownership or licenses
- Reviewed GPL/AGPL obligations and attribution/source-offer plan for selected delivery

**Acceptance tests**

- Match every shipped/hosted component to exact source/license evidence
- Owner/legal approval covers selected model and unresolved components; no private-test inference of rights

**Existing evidence**

- docs/qualification/license-inventory.json
- docs/qualification/integration-20261021/rights-review.md

**New local work**

- 327-module/218-shared-file refit inventory and documentary rights review retained

**Remaining acceptance**

- Root license and owner/legal decisions remain missing

## R03 — Source rights and permitted product use (partial)

Bind acquisition, retention, transformation, display, redistribution and commercial-use permissions to source vintages, products and purposes, preserving uncertainty.

**Dependencies**

- Actual source terms or licenses
- Named authorized source-rights reviewer and validity bounds

**Deliverables**

- Reviewed action-specific profiles with terms hashes and attribution
- Seaway reuse determination and Comtrade redistribution decision
- Revocable export gates for release and predecessor evidence

**Acceptance tests**

- Keep Seaway reuse and Comtrade redistribution UNVERIFIED until real evidence establishes them
- Do not treat Seaway privacy policy, missing terms or historical PP bytes as new grants or PE collection
- Expired/revoked/missing commercial permissions block exports and retain visible missingness

**Existing evidence**

- source-registry/rights-register.json
- docs/source-rights/comtrade-remediation.md
- docs/qualification/integration-20261021/rights-document-fingerprints.json

**New local work**

- Commercial export preparation enforces current source/authored qualifications
- Exact mutable export bytes now bound to final authorization

**Remaining acceptance**

- Seaway reuse and Comtrade redistribution remain UNVERIFIED; no new Comtrade fetch
- CBSA commercial permission and applicable terms/admission inputs remain unresolved

## R04 — Independent reproducible CI (open)

Qualify the canonical product code and full retained engineering stack on an independent pinned CPU runner.

**Dependencies**

- Approved independent host and pinned offline caches
- Exact authorization to publish workflow/run it

**Deliverables**

- Independent run URL, exact commit SHA and immutable logs
- Pinned dependency verification and full integrated suite

**Acceptance tests**

- An independent runner actually executes the reviewed commit with all required stages
- Report local configuration separately from hosted execution; no count-only acceptance

**Existing evidence**

- .github/workflows/independent-cpu.yml
- tools/install_cpu_offline.sh
- docs/qualification/continuation-20261021/final-full/checks.json

**New local work**

- Manual-only no-upload workflow configuration and local clean-source installation prepared
- Final local integration suite and subsequent semantic-fix revalidation

**Remaining acceptance**

- No approved independent runner execution, run URL or hosted commit receipt

## R05 — Branch and continuation governance (partial)

Protect reviewed canonical product history and ensure future agents use the full mandate without overriding ownership/lease controls.

**Dependencies**

- Owner branch-protection policy
- Existing continuation owner and lease authority
- Repository publication approval

**Deliverables**

- Approved protection/review/check requirements
- Continuation lease/recovery policy and audit evidence
- Agent startup direction available in approved repository checkout

**Acceptance tests**

- Verify owner-applied protection and lease rules on the exact repository
- No silent lease takeover, scheduler change or branch deletion
- Future checkout contains approved AGENTS and authoritative package ledger

**Existing evidence**

- tasks/continuation-state.json
- docs/status/current.json

**New local work**

- Local AGENTS/startup cross-links and exact private review packet prepared; lease fields unchanged

**Remaining acceptance**

- Owner branch protection and continuation-lease governance remain unapplied
- No push or repository publication approved

## R06 — Reproducible authoritative status (partial)

Provide one status entry point binding code, product scope, evidence, rights limits and all remaining execution packages to an exact local commit.

**Dependencies**

- Known repository identity/PR heads
- Frozen source inputs and complete receipts

**Deliverables**

- Current status links to ordered R01–R12 ledger
- Exact commit/source manifest, test logs and artifact hashes
- Historical checkpoint labels retained without presenting stale counts as current

**Acceptance tests**

- Reproduce hashes and counts from the named commit and receipt
- All 104 tasks and 32 D1 sections remain accounted for
- Distinguish local, uploaded privately, hosted CI and live deployment

**Existing evidence**

- docs/status/current.md
- docs/status/current.json
- docs/qualification/continuation-20261021/final-full/checks.json

**New local work**

- Local status cross-links, source manifest, full suite and artifact hash package
- Per-package existing-evidence/new-work/remaining-acceptance ledger

**Remaining acceptance**

- Remote main does not contain this local status or integrated PRs
- Independent reader reproduction and publication remain unaccepted

## R07 — Shared review-time product walkthrough (open)

Demonstrate both clients inspecting the same canonical release, evidence, correction history and effective review time without admission or hidden execution.

**Dependencies**

- Exact original clients-07 failure recipe and runnable setup
- Same retained release and review roots for both clients
- R01/R08 genuine inputs for commercial walkthrough

**Deliverables**

- Observed browser and native walkthrough tied to commit and source roots
- Before/after failure evidence and saved/reopened selection equivalence

**Acceptance tests**

- Retest the actual failed two-client scenario and retain both failure and corrected observations
- Verify source clocks, review time, conflicts, access loss and exact reopen in both clients
- Programmatic fixtures and unrelated checkpoint passes do not close the reported failure

**Existing evidence**

- docs/status/current.json#failures
- docs/qualification/review-time/report.md

**New local work**

- Existing shared contracts/client behavior preserved; semantic release/reconciliation review performed

**Remaining acceptance**

- clients-07 failed shared review-time check remains unresolved
- Original failed recipe/uncommitted setup or equivalent exact reproduction evidence is missing

## R08 — Three genuine source-to-decision investigations (open)

Validate the maintained data product through all three charters, producing three genuine investigations and a coherent versioned cross-function release.

**Dependencies**

- R01 PE inputs and R03 source permissions
- Corridor scope with explicit missing coverage
- Procurement original/amendment pair and canonical admission

**Deliverables**

- Materials, corridor and procurement investigation records
- Cross-function release with lineage, reconciliation, correction history and change feed
- Exact original/replay evidence and scoped decision explanations

**Acceptance tests**

- Three genuine investigations actually run; one composed fixture is insufficient
- All claims and entity links have retained provenance and explicit uncertainty
- Permitted-use metadata survives release/export; exact replay is demonstrated

**Existing evidence**

- docs/product-charters.md
- docs/qualification/integration-20261021/workflow-preflight.json

**New local work**

- Synthetic three-function release/identity lifecycle and missingness/export regression tests

**Remaining acceptance**

- No genuine three-investigation acceptance; source/admission and analytical replay inputs absent

## R09 — Full D1 and measured retrieval value (open)

Use all 32 D1 sections and retained eleven-tag AST, paging, science, temporal/spatial/profile functions to improve retrieval and reconciliation of canonical product evidence.

**Dependencies**

- All original D1 requirements
- Genuine independently adjudicated evaluation set and matching baseline

**Deliverables**

- Section-by-section implementation/acceptance evidence
- Reproducible baseline comparison with effort, change detection, false links, citations, freshness/coverage and replay
- Retained browser/native and scientific/spatial regression coverage

**Acceptance tests**

- No D1 section is dropped or closed by aggregate tests
- Show retrieval benefit with independent observations; PR7 display matching is not learned semantic search
- Preserve numeric/digest/permission/bounds contracts and all engineering aspects

**Existing evidence**

- docs/data-system/design-inputs/WLS-Data-System-Design-D1.md
- docs/data-system/implementation-status.md
- tools/evaluate_decision_workflow.py

**New local work**

- Full-stack regression retained; structural release quality/freshness and unknown metrics surfaced
- Deterministic evaluation harness and paired baseline definition

**Remaining acceptance**

- All 32 D1 sections remain open; demonstrated retrieval benefit absent
- Genuine 120-question set and independent labels/timings unavailable

## R10 — Production product storage, security and recovery (open)

Operate canonical releases, source history, rights and corrections durably under approved identity, access and recovery policies.

**Dependencies**

- Selected storage/service topology and owner-approved identities
- Backup custodian/destination/retention and RPO/RTO
- Approved production/independent environment

**Deliverables**

- Production storage/access design and qualification
- Backup/restore procedures with retained identity and revocation
- Measured independent loss/recovery evidence

**Acceptance tests**

- Restore admitted records and releases under approved access controls after representative loss
- Reject tampering, live ownership and stale permissions without broadening access
- Local PGlite recovery is not production PostgreSQL/PostGIS/distributed authentication acceptance

**Existing evidence**

- python/wls/ledger_snapshot.py
- docs/cold-recovery.md
- tests/ledger-backup.test.mjs

**New local work**

- Bounded cold backup/native-verified create-only restore and failure tests implemented
- Local rights/revocation and private-file behavior exercised

**Remaining acceptance**

- Production topology, service identity policy, off-host recovery and actual qualified deployment absent

## R11 — Accessible and supported customer clients (open)

Retain full browser/native visualization and review functions while proving accessible consumption of coherent product evidence on supported hosts.

**Dependencies**

- Named assistive technology and evaluator
- Explicit supported-host matrix
- Qualified release fixture/input and client builds

**Deliverables**

- Observed AT walkthroughs and supported-host evidence
- Keyboard/focus/contrast/selection/readback equivalence
- Separately qualified Windows guarantees if included

**Acceptance tests**

- Named human/AT observations cover evidence, conflicts, time, drilldown and rights loss
- Actual supported hosts pass required guarantees
- PR14 mergeability or CPU Linux tests cannot qualify Windows

**Existing evidence**

- docs/map-workbench/work-order.md
- docs/map-workbench/acceptance.json

**New local work**

- Existing client and accessibility contracts/regressions preserved; PR14 remains isolated

**Remaining acceptance**

- Named AT and supported-host acceptance absent; Windows draft unqualified

## R12 — Commercial product handover and release decision (open)

Deliver a reviewable product package and handover containing canonical release contracts, operation/recovery guidance, rights boundaries and exact acceptance state.

**Dependencies**

- R01–R11 acceptance evidence in order
- Explicit owner release decision
- Exact publication/destination approval

**Deliverables**

- Hashed code/evidence package and complete capability inventory
- Agent guidance, customer delivery limits and operational handover
- Explicit signed-off release decision with unresolved gates

**Acceptance tests**

- No fabricated demand, pricing, savings, human review or commercial advantage
- Package contents and provenance reproduce; rights and deployment scopes are explicit
- Release remains NO-GO until required qualification and explicit decision warrant change

**Existing evidence**

- docs/qualification/continuation-20261021/README.md
- docs/vendor-refit-inventory.json

**New local work**

- Local patches, Git bundle and evidence archive verified; private owner-review packet prepared

**Remaining acceptance**

- Earlier package acceptance remains open; release remains NO-GO
- No publication, merge or deployment authorized

