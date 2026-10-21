# World Logistics System — project premise, delivered work and remaining work order

> **Scope amendment, 21 October 2026:** the [required product expansion](WLS-Product-Scope-Expansion-2026-10-21.md) adds all listed maritime and additional spatial-intelligence domains. The current scope is 163 numbered jobs plus 32 D1 units. This document retains the original 104-task history; its original definition of done must be read together with the expansion.

**Prepared:** 20 October 2026, America/Toronto.

**Repository:** [notationsystems/World-Logistics-System](https://github.com/notationsystems/World-Logistics-System), private repository ID `1424870323`.

**Implementation delivery:** [PR #1](https://github.com/notationsystems/World-Logistics-System/pull/1), merged into `main` as `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81` on 20 October 2026 at 6:48 PM Toronto time. The former PR branch is `codex/bounded-attachment-draft`.

**Document baseline:** main `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`. Its tree is identical to conflict-resolution commit `d2e222a0ee6a4117a6a68fa7cd106bec1e1ad34f`; that commit incorporated the prior main lease head `8b8950171f33e249e935cf42866499fcab64bac6`.

**Latest qualified implementation checkpoint:** `13207eb4a8481f0f1e8c991a51725c252c7f15bd`, frozen source `sha256:05f0db41f1d8e907f2c4029fcbf508cb99729b2d53a95ef468950d6761ec4fc7`.

**Release decision:** **NO-GO. The complete project has not been delivered or accepted.**

This is a consolidated handover and execution work order. It records completed and partial work, accounts for every original numbered task and D1 review section, and specifies what must happen next. It does not replace the governing acceptance criteria, retrospectively promote partial tasks, or represent the remediation work below as already executed. The [spreadsheet task register](WLS-Task-Register-2026-10-20.csv) contains the same 104 tasks and 32 D1 units, with status, performed work, remaining work, acceptance target, dependencies and evidence.

**Navigation:** [Premise](#1-project-premise-and-intended-outcome) · [Scope](#2-scope-architecture-and-governing-constraints) · [Status](#3-honest-completion-and-evidence-accounting) · [Priority work](#4-remaining-execution-packages-in-priority-order) · [Unfinished draft](#5-uncommitted-work-exact-handoff-and-known-failure) · [T01–T48](#6-complete-base-order-job-register--t01t48) · [F01–F24](#7-complete-measurementtime-job-register--f01f24) · [M01–M32](#8-complete-maplibreworkbench-job-register--m01m32) · [D1](#9-all-d1-design-review-sections--32-open-units) · [Inputs and owners](#10-required-inputs-responsible-roles-and-what-can-continue) · [Definition of done](#11-completion-sequence-and-definition-of-done).

## 1. Project premise and intended outcome

Build an evidence-backed materials and logistics intelligence system. It connects material classifications, international supplying regions, legal entities, facilities, transport corridors and procurement requirements. A user should be able to answer what a source reported, which exact version supports it, when it became available for use, what changed, and what remains unknown.

The useful deliverable is an inspectable source-to-decision investigation, with a coherent native Bevy application and linked MapLibre browser workbench. Maps, charts, graphs and optional numerical workers support that investigation. They do not establish source truth, physical operating state, supplier qualification, shipment visibility or decision usefulness by themselves.

### Three required product investigations

| Product | Required scope | Current position and gap |
|---|---|---|
| Materials supply exposure / TRADEWIND | A reviewed material/classification profile, regional supply/concentration and corridor exposure, candidate entity/facility links, and an evidence-backed reproducible dossier. | The existing charter and Comtrade normalizer target **polypropylene, HS 390210**. The user-provided audit identifies the pilot as **polyethylene, HS 3901**. Treat this as an explicit product-profile amendment: qualify the correct edition/subheadings, units and scope, and preserve historical polypropylene evidence without relabeling it. No verified grade-level or inventory claim follows from an HS family. |
| Ontario–Great Lakes corridor | A complete direction-aware industrial movement investigation, border/road events, weather/water context, applicable rail/Seaway notices, changed versions and chronological replay. | The charter is a hypothetical Detroit → Windsor → Highway 401 → Brampton inbound-Canada road movement. Selected genuine captures and authored fixtures exist. Full route/source coverage, reviewed geometry and a genuine accepted corridor dossier remain open. Rail/Seaway context must not become a truck restriction without evidence. |
| Procurement revision intelligence | A capability-relevant queue with procedure/lot identity, original-language specifications, amendments, deadlines, cancellations/awards and exact changed-text evidence. | TED revision/document-reference and bounded text/ZIP/PDF paths exist at qualified technical scopes. Authorized genuine attachment chains, CanadaBuys coverage, full revision decisions and accepted product walkthroughs remain open. |

Public-data investigations may use clearly hypothetical customer assumptions. Do not fabricate actual customer shipments, supplier stock, avoided costs, legal ownership, physical capacity or predictive performance. A public capture, metadata record or authored test is not automatically an admitted, commercially reusable or decision-qualified source.

## 2. Scope, architecture and governing constraints

The retained scope comprises **48 base tasks (T01–T48), 24 measurement/time tasks (F01–F24), 32 MapLibre tasks (M01–M32), and 32 separately tracked D1 design review sections**. The D1 sections are not additional numbered T/F/M tasks and must not be silently omitted or used to inflate the 104-task completion percentage.

The initial stack is Rust/Bevy, Python, JavaScript/TypeScript and the browser MapLibre workbench. Ledger owns canonical evidence/admission; Data Intake owns acquisition; NCP owns registered analytical occurrences. Rust supplies bounded graph/retrieval and selected geospatial execution. Python supplies workflow/scientific/evaluation adapters. Query services and the BFF serve rights-filtered read models. Frontend state, caches and index generations are derived state, not replacement evidence or execution authorities.

Keep the following boundaries throughout completion:

- Preserve native provider/import/schema/operation IDs, original bytes and native hashes; distinguish source artifact, assertion, entity review, operation definition, occurrence, result, verification and decision.
- Keep source event/publication/receipt/usable availability and effective intervals separate. Unknown precision, missing history and conflicting reviews remain visible. Reopening or inspecting retained work must not silently run analysis.
- Qualify rights separately for access, retention, transformation, internal display, redistribution and commercial use, with principal, product, purpose and current policy. A past grant or a saved file is not current permission.
- Enforce bounded input/output/CPU/memory/wall time, cancellation, queues, immutable retry identity and explicit partial/unavailable/refused status.
- Keep optional physical science, models, spectral retrieval, imagery providers, lidar, Earth Engine, splat/street-view and later C++/Julia behind their own applicability and enablement gates. Required exclusions can be accepted without activating an optional feature; lack of execution cannot be called successful enabled-feature qualification.
- Preserve private development. Public deployment, paid services, new credentials/accounts and third-party communications are outside this document's execution. Use existing authorizations without inventing extra permission requirements.

The original orders contain planning-era authorization language. The user subsequently authorized local implementation, GitHub browsing and private pushes/PRs. This document describes that current authorized implementation scope; writing it does not grant new source rights or third-party permissions.

## 3. Honest completion and evidence accounting

| Family | Numbered tasks | Recorded passes | Partial | Not run | Not enabled |
|---|---:|---:|---:|---:|---:|
| Base T | 48 | 3 | 42 | 3 | 0 |
| Measurement/time F | 24 | 24 | 0 | 0 | 0 |
| MapLibre M | 32 | 0 | 27 | 0 | 5 |
| **Total** | **104** | **27** | **69** | **3** | **5** |

**27/104 = 25.96%, approximately 26%, recorded passes.** This is a count from the owning ledgers, not effort-weighted progress, delivery during any particular 9-hour period, independent acceptance, or production readiness. All **32 D1 section reviews remain open**. The last frozen release reconciliation recorded **83 open gates**; that gate count uses a different denominator and includes roll-ups.

“Recorded pass” means the original ledger reports success at its stated boundary. The 24 follow-up passes are bounded technical/CPU/fixture acceptance and do not close their linked base, MapLibre, genuine-source, physical or production criteria. **T02 needs current licensing re-review and T03 needs pilot-scope re-review** in light of the audit. Their historical pass values are retained for traceability, not asserted as current distribution clearance or correct TRADEWIND delivery.

### Delivery states and what they prove

| State | Identified work | Interpretation |
|---|---|---|
| Main baseline | `b8276d7` merges PR #1. Earlier main history was primarily lease updates. | The implementation is now on main. Routine task-lock commits remain administrative changes rather than feature delivery. |
| Pushed and merged implementation | `13207eb` and earlier feature checkpoints; conflict resolved in `d2e222a`; PR merged into main as `b8276d7`. | Actual code and documentation are on main. The conflict fix changed only the continuation lease expiry relative to the implementation head. Merging does not itself close product acceptance. |
| Frozen technical evidence | Source manifest `05f0db41f1d8…`, 839 code/input files; nine local stages, **818 Python / 1022 Node / 108 Rust** tests, same-host offline reconstruction, 17 runtime-rebind checks and 219 upstream pins. | These counts belong to that exact source checkpoint. They are local observations; no hosted CI, production, named assistive technology or physical GPU pass is implied. |
| GitHub automation observation | At the conflict-resolution check, GitHub reported zero Actions runs; the workflow is manual/self-hosted. Main was unprotected. | A configured workflow is not executed independent CI. R04/R05 remain work. |
| Local unfinished draft | Shared original-review-time TS/Python/Rust/BFF/browser/native synchronization and bounded graph-read scheduling. | Not committed, not frozen and not accepted. Earlier passing receipts do not qualify these edits. See Section 5. |

Different historical suite totals describe different source checkpoints and must be read with their manifests. The latest technical report is not evidence that every full work-order criterion passed. No exact token, cost, model-runtime or per-task labor totals are available for this handover; do not derive them from elapsed time or commit counts.

### Governing and evidence sources

- T: [governing order](../../docs/work-order.md) and [owning task ledger](../../docs/task-ledger.json).

- F: [governing order](../../docs/followup/work-order.md) and [owning task ledger](../../docs/followup/acceptance.json).

- M: [governing order](../../docs/map-workbench/work-order.md) and [owning task ledger](../../docs/map-workbench/acceptance.json).

- D1: [normative design](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md), [bounded implementation history](../../docs/data-system/implementation-status.md), and [whole-order inventory](../../docs/order-audit.json).

- Latest frozen technical checkpoint: [report](../../docs/qualification/review-time/report.md) and [verification](../../docs/qualification/review-time/verification.json); [frozen release reconciliation](../../docs/qualification/current/release-gate.json).

## 4. Remaining execution packages, in priority order

R01–R12 below organize the existing scope and the user-supplied audit findings. They are cross-referenced execution packages, **not twelve extra completed tasks or a change to the 104-task denominator**. Each package must end with a concrete reviewable output and its named acceptance evidence. Implementation work remains the implementer's responsibility; owner/source/licensing/reviewer/hardware evidence must come from the appropriate authority and cannot be invented.

### R01 — Align the materials product with TRADEWIND

**Status:** open. **Cross-reference:** T03/T04/T14/T20/T22/T36; F04.

**Starting condition:** The user-provided audit identifies polyethylene, HS 3901, as the pilot. The present charter, Comtrade endpoint and normalizer target polypropylene, HS 390210.

**Work required:** Write a versioned polyethylene product profile and reviewed edition-specific HS mappings. Make supported material scope explicit/configurable. Qualify mass/value, units, periods, reporter/partner and grade limitations. Preserve historical polypropylene captures and outputs under their original profile.

**Closure evidence:** A genuine polyethylene dossier reaches native/browser evidence drilldown and exact replay. Polypropylene regression data keeps its original meaning; HS 3901 is never presented as proof of a specific grade or supplier stock.

### R02 — Reconcile code, dependency, asset and distribution licensing

**Status:** open. **Cross-reference:** T02/T09/T43; M02/M03/M32.

**Starting condition:** No root licence was found. Selected copyleft code is retained; Ledger/SCOUT have no reviewed root licence in the current inventory. Early inventory rows and later integration notes differ.

**Work required:** Inventory every retained/exported source, package, asset and notice against exact bytes. Distinguish GPL/AGPL/MPL/Apache/MIT and unknown permission accurately. Replace stale current-state assertions with an authoritative inventory while preserving historical evidence. Record the owner-approved WLS licence and permissions or keep affected distribution blocked.

**Closure evidence:** Every packaged component has a correct licence/NOTICE and documented permitted use. Unknown rights remain explicit. Do not invent a root licence or claim process isolation removes copyleft obligations.

### R03 — Resolve source-data permission and capture hygiene

**Status:** open. **Cross-reference:** T09/T10/T19–T24/T43; M19–M21.

**Starting condition:** Comtrade response bytes are tracked in fixtures/recorded-source. The Seaway terms endpoint is a privacy-policy URL; that URL alone does not establish all requested data uses.

**Work required:** Assess each committed capture against exact source terms and requested actions. Retain an appropriate terms/version decision. Replace unsuitable distributable fixtures with authored fixtures or an authorized acquisition recipe, preserving internal provenance as permitted. Verify the correct Seaway reuse instrument rather than relying on its label.

**Closure evidence:** A rights-qualified source register separately covers access, retention, transformation, display, redistribution and commercial use. If history cleanup is required, first produce an explicit reviewed rewrite/migration plan; do not erase or relabel evidence silently.

### R04 — Establish executed independent CI

**Status:** open. **Cross-reference:** T05/T42/T43; F23; M30/M32.

**Starting condition:** GitHub reported zero Actions runs at the conflict-resolution check. The sole workflow is manual and requires self-hosted labels; local logs are the available test evidence.

**Work required:** Select and provision an approved runner or adapt an approved existing runner. Reproduce the pinned toolchains and caches, run the relevant checks against exact PR commits, retain failure output and make the successful check part of the merge policy.

**Closure evidence:** At least one genuine runner execution has a run URL, commit SHA and stage results. Report exact suite counts per source checkpoint and do not call a configured workflow a passed CI run.

### R05 — Repair repository and continuation governance

**Status:** open. **Cross-reference:** T40/T43/T48; M01/M32.

**Starting condition:** main was unprotected and its recent history was dominated by continuation-lease commits. The user audit also reports a personal university author email. PR #1 contains the implementation work.

**Work required:** Use approved branch protection/rules and PR review/check requirements. Move routine mutual-exclusion state out of the product commit stream using the supported workflow mechanism. Record an approved commit identity for future work. Stop or replace the hourly schedule when it produces lock churn without useful delivery.

**Closure evidence:** A reviewable change reaches the intended branch with traceable checks; routine execution does not create repeated main commits or stale locks. Any author-history rewrite is a separately reviewed action, not an assumed cleanup step.

### R06 — Make status and evidence reports unambiguous

**Status:** open. **Cross-reference:** T01/T05/T42/T43/T48; F24; M30/M32.

**Starting condition:** Multiple historical reports contain different counts and limitations. The 27/104 pass figure is a ledger count with bounded acceptance, not measured effort or whole-product readiness.

**Work required:** Provide one current status index binding branch, code revision, frozen manifest, run receipts, failures and open criteria. Label every older report as a checkpoint. Re-review T02 licensing and T03 pilot alignment rather than using their historical pass as current pilot acceptance.

**Closure evidence:** An independent reader can reproduce the stated counts, see the exact code they qualify, and distinguish main, PR and uncommitted work. No fabricated token/cost, time-spent or independent-review figures.

### R07 — Finish or explicitly exclude the shared review-time draft

**Status:** open. **Cross-reference:** T04/T05/T36–T39; M04/M05/M09/M10/M14/M27.

**Starting condition:** Uncommitted TS/Python/Rust/BFF/native/browser synchronization work exists. Focused tests passed in development, but the latest actual two-client walkthrough failed with domain-graph-contract.

**Work required:** Keep the queue waiter cap private rather than adding waiting to the closed serialized graph limits. Test backend outputs against the actual closed client contracts. Complete two-client apply/clear, pending save/narrative refusal, newer text/focus, session/generation, restore and revocation cases. Freeze and qualify only after the real walkthrough passes.

**Closure evidence:** No failed or unfrozen shared-client run is presented as accepted. A passing source-bound receipt and fresh package/checkpoint exist, or the draft is explicitly kept outside the release. Do not mix it into the already frozen review-time evidence.

### R08 — Deliver three genuine source-to-decision investigations

**Status:** open. **Cross-reference:** T09–T24/T35–T38/T44/T45; M20/M21/M27/M28.

**Starting condition:** Selected real metadata/captures and authored end-to-end fixtures exist; no accepted genuine dossier and measured decision evaluation closes all three products.

**Work required:** Complete the polyethylene materials chain, the direction-aware Ontario–Great Lakes corridor chain and one original-language procurement amendment chain with authorized retained bodies. Resolve entities/routes/classifications through explicit review and retain source coverage gaps.

**Closure evidence:** For each product, a user can open exact evidence, inspect clocks and changed source versions, compare, save/reopen and reproduce registered outputs without hidden source substitution or a new analytical run on read.

### R09 — Complete D1 and demonstrate retrieval benefit

**Status:** open. **Cross-reference:** T06/T13/T17/T18/T34/T39; all D1 sections.

**Starting condition:** All eleven named AST tags have bounded backend profiles; exact-scan publication, retained packets and an evaluator exist. General semantics, model lifecycle and the genuine independent benchmark remain open.

**Work required:** Complete the declared temporal/spatial/eligibility/model/index/packet profiles and production identity gates. Assemble the genuine grouped 120-question adjudicated evaluation with frozen matched baselines and resource budgets. Keep spectral/learned branches disabled unless their own benefit and permission gates pass.

**Closure evidence:** All 32 D1 review units have criterion-level dispositions; evaluation includes independent judgments, held-out groups, actual baseline/run identities, coverage, latency/resource and benefit results. Synthetic vectors are not the benchmark.

### R10 — Qualify production storage, security and recovery

**Status:** open. **Cross-reference:** T11/T12/T15/T39/T40/T42/T43; M08/M09/M17/M30/M31.

**Starting condition:** Local authority-preserving adapters and bounded recovery checks exist; production PostgreSQL/PostGIS, principal/role/entitlement, backup and full recovery acceptance are not complete.

**Work required:** Implement/qualify the selected private production target, migrations, backups/restore, concurrency, quotas, token/session lifetimes, command authorization, current rights fencing and complete crash/recovery matrix.

**Closure evidence:** Actual target-bound tests demonstrate authenticated scope isolation, approved storage recovery and unchanged canonical/native identities. No public deployment or substitute execution/evidence journal is introduced.

### R11 — Complete supported-host and accessibility acceptance

**Status:** open. **Cross-reference:** T27/T38/T41/T45; M11–M16/M29–M31.

**Starting condition:** CPU Chromium, SwiftShader, Xvfb/llvmpipe and selected keyboard/widget tests have evidence. Named physical-host and assistive-technology acceptance is absent.

**Work required:** Run the required native/browser focus, keyboard, shortcut, non-drag/touch, reduced-motion and failure-state matrix with named assistive technology and supported hardware. Measure dataset/asset/UI budgets and teardown/recovery on those hosts.

**Closure evidence:** Receipts identify host, OS, client/AT versions, dataset and results. Physical GPU work follows the existing >=80 C or absent-telemetry refusal rule. Software rendering is not relabeled physical hardware qualification.

### R12 — Package, hand over and decide release explicitly

**Status:** open. **Cross-reference:** T35/T43–T48; F24; M28/M30–M32.

**Starting condition:** Private source ZIP integrity and same-host offline reconstruction are demonstrated for a frozen checkpoint; portable installed binaries and whole-order release are not accepted.

**Work required:** After prerequisites pass, build the approved installable targets, verify notices/data rights, test fresh install/upgrade/rollback/recovery, document operation and ownership, and complete a criterion-by-criterion release review. Keep C++/Julia and optional providers disabled unless separately qualified.

**Closure evidence:** Deliver exact source/package hashes, run URLs, migration/rollback steps, genuine dossiers, decision-usefulness findings, owner/support handover and a reasoned GO or NO-GO. No package or test success alone implies release acceptance.

## 5. Uncommitted work: exact handoff and known failure

The original local checkout contains a separate **shared original-review-time** draft. It adds a closed shared cursor/event contract in TypeScript, Python and Rust; BFF state/event/save/restore handling; browser Apply/Clear acknowledgement and dirty-input handling; a native bridge/widget path; cross-language vectors; integration tests; and an actual browser/native walkthrough. A graph-reader queue change adds two bounded waiters alongside two active reads.

These edits are outside the merged main baseline and the frozen qualified source. Targeted development observations include a 97-case shared corpus, Node wire tests, four BFF tests, native library/widget checks and type/build checks. Counts from separate subsets overlap and must not be added into a claimed new full-suite total. Several two-client walkthrough attempts failed; an earlier browser regression passing does not override those failures.

**Latest observed failure:** `clients-07` failed during browser graph load with `domain-graph-contract`. The uncommitted query service exports `waiting: 2` in `domainGraphLimits`; graph/detail responses serialize that object, but the closed client contract expects the older limit keys. Queue scheduling must use a private waiter constant, with a real backend-output-to-contract regression. The pending feature also needs the full two-client pending-save/narrative, newer-input/focus, exact restore, session/generation and rights-revocation walkthrough before freezing and delivery.

**Resume points in the local checkout:**

- Contract/state: `contracts/map-workbench/shared-review-time.ts`, `state.ts`, `saved-graph.ts`; `contracts/golden-vectors/shared-review-time-cases.json`.
- Python: `python/wls/shared_review_time.py` and `map_contract.py`.
- Native: `apps/bevy-dashboard/src/shared_review_time.rs`, `map_bridge.rs`, `retained_graph.rs`, `map_contract.rs`, `main.rs`, `lib.rs`; example `apps/bevy-dashboard/examples/shared_review_time.rs`.
- Browser: `apps/map-workbench/app.ts`, `domain-graph.ts`, `graph-review-controls.ts`.
- Host/query: `services/map-browser-bff/server.mjs`, `services/query-api/domain-graph.mjs`.
- Tests/tools: `tests/shared-review-time.test.mjs`, `tests/shared-review-bff.test.mjs`, `tests/test_shared_review_time.py`, `tests/domain-graph-read.test.mjs`, `tools/shared_review_time_walkthrough.mjs`, `tools/browser_review_time_walkthrough.mjs`.
- Development notes and receipts: `docs/shared-review-time.md` and `docs/qualification/shared-review-time/development/`, including `client-run-notes.md`, `clients-07.log`, `wire-node-02.log`, `wire-python-03.log`, `bff-04.log`, `native-tests-03.log`, `native-ui-02.log`, `graph-queue-01.log` and `typecheck-04.log`.

Those paths describe a local draft handoff and may not exist in a checkout of the pushed PR. Preserve them before switching/resetting branches. Do not rerun historical create-only finalizers or push scripts: their assumptions and expected heads belong to earlier checkpoints. No unfinished source files are included in delivery of this document.

## 6. Complete base-order job register — T01–T48

Each entry states the ledger status, performed work, remaining action, original acceptance target and a retained evidence reference. Acceptance targets are requirements to check; reproducing their text here is not a statement that they passed. The linked source orders remain normative for dependencies and detailed output requirements.

### T01 — Freeze references and authority ownership

**Recorded status:** recorded pass — bounded scope.

**Work performed:** All six reference archives matched; pinned Data Intake source interfaces inspected; target identity/privacy/contents rechecked.

**Remaining work / carry-forward:** Continue with retained ownership boundaries.

**Original acceptance target:** All six archive hashes match Section 2, each path is located, remote/attached distinctions remain explicit, and no second admission/journal authority is proposed. Missing Data Intake or industrial captures are named blockers only for affected integration paths.

**Evidence:** [evidence](../../docs/reference-inventory/received-verification.json). **Order:** [T requirements](../../docs/work-order.md).

### T02 — Pin the polyglot build and license matrix

**Recorded status:** recorded pass — bounded scope.

**Current re-review:** required for licensing/distribution; historical pass retained, current affected gate open.

**Work performed:** Selected Linux Rust/Bevy/egui/Node/Python matrix built and pinned; dependency and license inventory recorded.

**Remaining work / carry-forward:** Complete distribution-level hash/wheelhouse/CI work at T43. Re-review the current vendored-code/asset inventory and unresolved Ledger/SCOUT permissions under R02; the historical pass is not a current licensing clearance.

**Original acceptance target:** Minimal native build does not require custom C++ providers or Julia, GeoAI extras, RustGIS renderer or external services. GPL/AGPL and upstream notices are assessed before copying/distribution. No install/deploy script or CI notification runs outside approved scope.

**Evidence:** [evidence](../../docs/qualification/toolchain-and-licenses.md). **Order:** [T requirements](../../docs/work-order.md).

### T03 — Charter all three product investigations

**Recorded status:** recorded pass — bounded scope.

**Current re-review:** required for pilot material alignment; historical pass retained, current affected gate open.

**Work performed:** All three investigation charters defined with real geography and explicit hypothetical customer assumptions.

**Remaining work / carry-forward:** Qualify candidate source packs. Amend the material profile for the user-reported polyethylene TRADEWIND pilot under R01; the existing polypropylene charter is not that delivery.

**Original acceptance target:** Charters cover materials exposure, complete corridor evidence and procurement revision intelligence. Source coverage gaps and non-applicable rail/Seaway context are explained. No invented shipment, inventory, supplier qualification or avoided-cost claim enters the success criteria.

**Evidence:** [evidence](../../docs/product-charters.md). **Order:** [T requirements](../../docs/work-order.md).

### T04 — Specify domain records and shared envelopes

**Recorded status:** partial — open.

**Work performed:** Fifteen schemas, additive measurement/time/basis/uncertainty assertions and Rust/TS/Python map event preparation implemented; original evidence is not reinterpreted; full base contract acceptance remains open.

**Remaining work / carry-forward:** Finish exact-support span, operation reader and complete migration acceptance.

**Original acceptance target:** Valid/adversarial examples distinguish source artifact, assertion, entity map, operation, execution, result, finding and decision. Current/as-of modes are explicit; future-leakage and unsupported-source-knowledge semantics cannot be hidden behind a generic timestamp.

**Evidence:** [evidence](../../docs/contracts.md). **Order:** [T requirements](../../docs/work-order.md).

### T05 — Build numerical and migration conformance harness

**Recorded status:** partial — open.

**Work performed:** Three-language serialization/exact-number vectors, native byte preservation, actual worker dispositions, pinned upstream subsets and no-rerun dossier reopening tested.

**Remaining work / carry-forward:** Finish complete retained migration/semantic-port parity and dependency gates.

**Original acceptance target:** Unicode escaping, unsafe JS integers, exact rationals, binary64, null/omitted, ordered covariance, timestamps and unknown versions pass declared policies. Bench tolerance PSD never substitutes for Recompiler exact PSD. Historical payloads reopen without silent rehash or rerun.

**Evidence:** [evidence](../../docs/reference-inventory/vendored-runtime.json). **Order:** [T requirements](../../docs/work-order.md).

### T06 — Build recorded projection service contract

**Recorded status:** partial — open.

**Work performed:** Atomic retrieval/index publications now also retain a bounded native evidence packet and exact revision/source-locator mapping. Restart reconstructs and compares the same packet, rechecks redistribution and creates a fresh access-bound delivery sidecar without ranking or admission.

**Remaining work / carry-forward:** Complete production authentication/roles, general index/model lifecycle and the remaining query requirements.

**Original acceptance target:** Recorded and synthetic modes are unambiguous; all pages bind one snapshot/cutoff; disconnected, partial, stale and rights-blocked responses retain semantics. This is explicitly a fixture service, not an implemented live connector.

**Evidence:** [evidence](../../docs/qualification/continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T07 — Build the first Bevy investigation slice

**Recorded status:** partial — open.

**Work performed:** Native HTTP-linked views, map/globe projection, search, clock/evidence, counts and lineage; keyboard/failure isolation and software smoke pass. Corrected browser access-loss status and time-coverage count clearing; late local callbacks cannot replace the unavailable notice. A fresh authorized view restores exactly one working time control. Fail-first and corrected CPU browser observations preserve late-restore/current-rights behavior; full production, genuine product and named AT acceptance remains open.

**Remaining work / carry-forward:** Close prerequisites; finish all declared product and interaction requirements.

**Original acceptance target:** A user selects one corridor event and sees exact evidence/clocks in linked panels. Render scheduling never performs synchronous network/parsing work; domain IDs are not ECS handles. Loading, empty, failure, keyboard selection and disconnected states work now, not at the end.

**Evidence:** [evidence](../../docs/qualification/access-loss-status/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T08 — Port Globe semantics without its browser renderer

**Recorded status:** partial — open.

**Work performed:** Three source modes, narrow commands, frame refusal, stale generations and globe-coordinate semantics tested; full scene/industrial port and captures absent.

**Remaining work / carry-forward:** Finish mapped scene/recheck parity; supply exact retained industrial captures.

**Original acceptance target:** Upstream scene/view/recheck tests have mapped equivalents; absent .industrial-data is not fabricated. WGS84 ellipsoidal and NAVD88 heights refuse combination without qualified transforms. DOM/Three.js implementation and unlicensed assets are not pulled into the native application.

**Evidence:** [evidence](../../docs/qualification/current/rust.log). **Order:** [T requirements](../../docs/work-order.md).

### T09 — Implement source rights and access registry

**Recorded status:** partial — open.

**Work performed:** Six independent rights gates remain fail-closed; research candidates preserved and actual terms/access probes recorded. Source-pack continuation: exact STB metadata and Seaway terms now bind private create-only review drafts; all six action gates and reviewer/product/purpose scopes remain unqualified. EPA public documentation and a separate terms HTTP 503 receipt are retained.

**Remaining work / carry-forward:** Research remaining independently available terms and qualify exact source/action/ACL/purpose scopes; do not replace owner decisions with research captures.

**Original acceptance target:** Unknown or expired rights block the affected action and export; an expired internal FMCSA profile never licenses a new logistics source. Public availability alone is insufficient. Paid feeds, account grants and external sharing remain separately authorized.

**Evidence:** [evidence](../../docs/qualification/source-access-attempts.json). **Order:** [T requirements](../../docs/work-order.md).

### T10 — Bind existing Data Intake captures

**Recorded status:** partial — open.

**Work performed:** Added fixed Seaway reference binding and source-qualified binary DAF capture with lossless envelope/original-byte identity separation. Individual bounded retry attempts and partial/cancelled outcomes remain visible. Tests use authored inputs.

**Remaining work / carry-forward:** Finish genuine source terms/actions, authorized captures and source-specific revisions; binary capture does not admit or interpret a notice.

**Original acceptance target:** Capture, timeout, retry, partial pagination, cancellation and restart retain distinct occurrences. Duplicate bytes deduplicate without erasing observation history. Missing access or unpinned Data Intake keeps real integration blocked while contract fixtures remain usable.

**Evidence:** [evidence](../../docs/qualification/full-continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T11 — Bind canonical Ledger retention and admission

**Recorded status:** partial — open.

**Work performed:** Persistent native Ledger gate now uses OS flock exclusion; actual owner kill/recovery, all-row readback, live-owner refusal and corrupt-evidence recovery refusal pass.

**Remaining work / carry-forward:** Qualify production PostgreSQL/PostGIS, storage/backup guarantees and every migration/recovery matrix disposition.

**Original acceptance target:** Interrupted admission cannot expose a claimed admitted assertion without retained evidence. Corrupt/missing readback fails closed; duplicate retries are safe. Unsupported WHAT_THE_SOURCE_KNEW remains refused, and local retention is not labeled independent WORM.

**Evidence:** [evidence](../../docs/qualification/current/node.log). **Order:** [T requirements](../../docs/work-order.md).

### T12 — Harden fetch, parser and worker boundaries

**Recorded status:** partial — open.

**Work performed:** Added bounded per-origin starts/retry policy and an additive pinned static PDF extraction worker. All installed parser source files are checked; active/external/form/object-stream/incremental/malformed/bomb inputs quarantine. Existing text/ZIP behavior remains compatible. Added early bounded native-recovery checkpoint/artifact preflight and fixed owner-process input/output/diagnostic/deadline/settlement checks; broader parser/production boundary criteria remain open.

**Remaining work / carry-forward:** Qualify genuine source document families, broader archive/PDF cases, production shared rate policy and the remaining boundary matrix.

**Original acceptance target:** SSRF, unsafe schemes, hostile archives/documents, leaked query tokens, repeated 429s and parser failures cause safe retained diagnostics, not runaway requests. Untrusted source instructions cannot authorize tool use, outbound messages or permission changes.

**Evidence:** [evidence](../../docs/qualification/native-attempts/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T13 — Implement availability-safe historical queries

**Recorded status:** partial — open.

**Work performed:** An additive temporal contract applies exact dependency roles to world-valid subjects before Rust features. Unknown versus declared-open intervals, half-open boundaries, unrelated future append stability, current-retained cutoff, cache restart and current revocation are exercised through actual Ledger/native reads.

**Remaining work / carry-forward:** Complete general uncertain/possible-match time semantics, model/index vintages and the production principal/entitlement matrix; unsupported source-known modes remain refused.

**Original acceptance target:** A record received 08:04 but usable 09:10 is excluded at 09:00. Late-discovered old records and later-trained models do not leak backwards. Corrections retain old views and unsupported knowledge modes return a structured refusal.

**Evidence:** [evidence](../../docs/qualification/continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T14 — Version entities, classifications and relationship decisions

**Recorded status:** partial — open.

**Work performed:** Strict Ledger-bound reviews preserve namespaced identities, rival/effective branches, many-to-many edition maps, quantity bases and suppression; predecessor cutoff and typed readback bindings are checked.

**Remaining work / carry-forward:** Complete genuine entity/facility/material/route and ownership review workflows; technical fixture reviews are not production adjudication.

**Original acceptance target:** Many-to-many mappings, suppression, ownership changes and unresolved alternatives survive. A later mapping cannot improve an earlier cutoff invisibly. Aggregate trade identities never masquerade as individual shipments or proven manufacturing capability.

**Evidence:** [evidence](../../docs/qualification/current/node.log). **Order:** [T requirements](../../docs/work-order.md).

### T15 — Register bounded NCP execution contracts

**Recorded status:** partial — open.

**Work performed:** Registered bounded NCP workers and preserved original operation, occurrence, execution, artifact and result identities. Implemented owner-only Point preparation, accepted-attempt and asynchronous controllers, successful and non-successful outcomes, bounded failed-worker stream capture, explicit diagnostic replay, cancellation, partial-admission retry and read-only recovery. CPU/native Ledger tests cover interruption, revocation and maximum-attempt limits. Browser inspection does not dispatch jobs.

**Remaining work / carry-forward:** Complete broader required worker/scientific families, failure/replay and production role/quota qualification, genuine product evidence and remaining whole-task acceptance.

**Original acceptance target:** Reopening a result never reruns; explicit replay creates a new occurrence. Failed/held/cancelled/time-limited executions remain inspectable. Read tokens cannot launch arbitrary code, models, URLs or command shells.

**Evidence:** [evidence](../../docs/qualification/native-diagnostic-replay/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T16 — Adapt FrameMapper as a headless projection service

**Recorded status:** partial — open.

**Work performed:** Unchanged industrial-quality rules run over independently Ledger-resolved source profiles and full classified lineage. Fifty-eight original cases and nine original-module STAC vectors pass; scene body changes only three context imports, exposes no asset-fetch path and preserves upstream receipt semantics separately.

**Remaining work / carry-forward:** Finish genuine identity/facility/route relationships, selected remaining engine/adapter rules, full upstream workflow and genuine product/UI acceptance; these tests are synthetic.

**Original acceptance target:** Conflicting entities and sources retain both candidates and provenance. Native source/provider IDs survive. The scalar-weighted matrix compiler is not sold as geometric fusion, and freight-write/carrier/spend/MCP command routes are not reachable through frontend reads.

**Evidence:** [evidence](../../docs/framemapper-runtime.md). **Order:** [T requirements](../../docs/work-order.md).

### T17 — Add lineage and independent verification findings

**Recorded status:** partial — open.

**Work performed:** Persistent optional scientific execution independently resolves Surface report/expected-request roles, retains a fresh native verification UUID and occurrence, rejects tampering/substitution, and preserves unknown physical/source dimensions. Current access/purpose gates propagate through industrial/scientific/scene closure.

**Remaining work / carry-forward:** Finish independent checks for every required genuine dependency/worker family, production roles and all native/browser inspection; postprocessing replay does not verify original integration or source truth.

**Original acceptance target:** Three mirrors of one notice count as one underlying source. Digest equality is not truth, collector signature is not publisher attestation, and unknown checks remain unknown. UI exposes failed/unperformed checks without a universal green badge.

**Evidence:** [evidence](../../docs/scientific-retention.md). **Order:** [T requirements](../../docs/work-order.md).

### T18 — Build rights-aware retained evidence packets

**Recorded status:** partial — open.

**Work performed:** Scoped direct collector qualifications now propagate through industrial/scene/scientific documents and NCP result packet exports. Exact native occurrence reopening remains computation-free; access/purpose/expiry and redistribution are independent gates. Draft attachment results retain exact container/member and native execution/result identities, with rights-fenced computation-free reopening and retention-time revocation tests.

**Remaining work / carry-forward:** Qualify genuine product packets, complete independent reconstruction and all production delivery/role policies.

**Original acceptance target:** Byte mutation fails integrity checks; blocked source bytes are excluded with reason while permitted references remain. An independent operator can reconstruct the same retained result within declared environment assumptions. No external delivery is automatic.

**Evidence:** [evidence](../../docs/qualification/attachments/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T19 — Qualify the corridor source pack

**Recorded status:** partial — open.

**Work performed:** Genuine CBSA, ECCC water and surface-weather captures normalize distinct clocks; Ontario 511 documentation sample retains direction/recurrence/planned ends without route promotion. Source-pack continuation: three genuine CN weekly records and thirty Seaway general-index entries normalize exact support, date-only periods, missingness, explicit pagination and context-only applicability. Native Ledger/NCP restart, purpose and revocation tests pass under fixture authority.

**Remaining work / carry-forward:** Qualify rail methodologies and terminal maps, Seaway notice bodies/regional/radio/revision coverage, authorized 511 key/rights, route mapping and the genuine corridor dossier.

**Original acceptance target:** Direction, location, issue/effective clocks, forecast vintage and missingness survive. Absent/outage is not normal traffic; CBSA historical/API limitations are explicit. Transport Canada remains blocked until working download/license qualification; inaccessible feeds do not silently disappear.

**Evidence:** [evidence](../../docs/qualification/current/python.log). **Order:** [T requirements](../../docs/work-order.md).

### T20 — Qualify the materials source pack

**Recorded status:** partial — open.

**Work performed:** Genuine Comtrade, GLEIF and StatCan metadata/series inputs normalize exact values; scalar codes, periods and unqualified classification/units remain separate; suppressed missing values are unknown. Source-pack continuation: forty-eight genuine EPA facility query results preserve distinct FRS IDs, exact JSON spans, accepted name/state scope and transient query IDs. Legal entity, ownership, capability, material and coordinates remain unqualified; forged capability replay refuses. Added an evidence-bound StatCan review that resolves the fixed coordinate against actual retained dimension members, preserves exact UTF-8 member/footnote locators and refuses ambiguous or conflicting metadata. Unit/scalar, crosswalk, partner and action-rights qualification remain open.

**Remaining work / carry-forward:** Complete importer/mineral adapters, StatCan units/editions/partners and exact source rights; adjudicate EPA/GLEIF/facility/material relationships and complete the genuine materials dossier. Include the R01 polyethylene profile/mappings; do not treat polypropylene outputs as satisfying the TRADEWIND pilot.

**Original acceptance target:** Aggregate quantities reconcile and are not treated as supplier-specific stock/grades. GLEIF identity does not prove capability; annual facilities disclosures are not telemetry. Redistribution constraints remain attached to derived outputs.

**Evidence:** [evidence](../../docs/qualification/annotation-continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T21 — Qualify the procurement source pack

**Recorded status:** partial — open.

**Work performed:** TED eForms 1.13 retains declared change references/reasons, sections, original-language passages and cancellation intent. Ambiguous identities/versions and invalid document-change declarations refuse. Source-pack continuation: the separate ted-notice-documents profile retains lot document IDs/languages/restrictions and inert references, with a distinct candidate namespace. Existing ted-notice outputs and historical normalization replay are unchanged. Draft owner inspection handles already admitted UTF-8 text and supported ZIP members. Actual source acquisition, notice/lot linkage, PDF extraction and genuine amendment qualification remain open.

**Remaining work / carry-forward:** Qualify CanadaBuys, genuine revision chains and authorized attachment bodies/extraction, source rights and original-language product decisions; reference-only fixtures do not satisfy them.

**Original acceptance target:** Amendments do not multiply opportunities; notices, awards, withdrawals and cancellations remain distinct. Exact old/new passages and deadline timezone/precision survive; unsafe attachment extraction is quarantined.

**Evidence:** [evidence](../../docs/qualification/attachments/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T22 — Complete materials exposure vertical slice

**Recorded status:** partial — open.

**Work performed:** Exact materials exposure/concentration operation and correction/suppression tests; retained synthetic NCP dossier available through API/MCP.

**Remaining work / carry-forward:** Complete source pack, canonical chain and native material/entity/corridor drilldown. Include the R01 polyethylene profile/mappings; do not treat polypropylene outputs as satisfying the TRADEWIND pilot.

**Original acceptance target:** Selected periods/units/denominators reconcile; unknown mappings are visible; selecting a chart region updates map/table/inspector coherently. Candidates remain unqualified, and customer-specific risk uses explicit authorized or hypothetical assumptions.

**Evidence:** [evidence](../../fixtures/offline-dossiers/materials.json). **Order:** [T requirements](../../docs/work-order.md).

### T23 — Complete corridor evidence vertical slice

**Recorded status:** partial — open.

**Work performed:** Direction/mode/dispatch intersection and direction-changing correction tests; retained synthetic NCP corridor dossier and native fixture view.

**Remaining work / carry-forward:** Complete genuine origin-to-destination source coverage, geometry and native correction comparison.

**Original acceptance target:** A complete selected origin-to-destination investigation includes applicable road/border/weather/water and rail/Seaway scope. Correction comparison reopens the original unchanged. Forecast, observation, actual and hypothetical alternative are visually distinct.

**Evidence:** [evidence](../../fixtures/offline-dossiers/corridor.json). **Order:** [T requirements](../../docs/work-order.md).

### T24 — Complete procurement revision vertical slice

**Recorded status:** partial — open.

**Work performed:** Explicit Ledger review scopes now feed exact procurement revision edges into actual NCP and v3 recorded projections. Persistent tests preserve original bytes, later review availability, cancellation, native result identity and restart. Missing predecessors, cycles and forks are nonactionable.

**Remaining work / carry-forward:** Complete genuine original-language amendment/attachment investigations, the remaining native comparison workflow and decision acceptance.

**Original acceptance target:** Changed technical requirement/deadline links exact old/new evidence. Cancelled/withdrawn opportunities are not actionable; relevance/evidence confidence are not win probability. Investigation never contacts a buyer or submits a bid.

**Evidence:** [evidence](../../docs/qualification/closeout/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T25 — Implement bounded RustGIS source inspection

**Recorded status:** partial — open.

**Work performed:** Native RustGIS tiled COG decoder runs unchanged under bounded EPSG4326 window adapter and native NCP occurrence; selected tile/byte lineage tested. Added original-Ledger-source preparation and reopening for closed Point collections and single-image uncompressed Gray8 TIFF windows. Strict source/frame/storage budgets, independent subset/sample validation, maximum sealed transport and resealed substitution refusal pass; no generic COG/source-truth claim. Owner-pinned original spatial asset handles now deliver exact retained Point/Gray8 bytes and bounded ranges with unchanged source/native identities and clocks. Real Ledger/NCP-to-HTTP tests cover original opaque keys, cache corruption, scopes, cancellation, expiry and revocation; no new execution or admission occurs during delivery. Added bounded internal source inspection: exact owner-configured opaque choices, original Point text/digest/clocks/provenance and metadata-only Gray8 TIFF. Actual native source selection and CPU browser lifecycle tests pass; no export grant or rendered/genuine-source acceptance is implied.

**Remaining work / carry-forward:** Finish genuine image pair, polygon workflows, qualified datum transforms and range-source qualification.

**Original acceptance target:** Tests prove no desktop/session/assistant/plugin authority imports and no accidental load_all/unbounded allocation. COG overview requests report actual resolution. Renderer build assets are excluded or pinned offline; build-network access is disabled during qualification.

**Evidence:** [evidence](../../docs/qualification/retained-source-ui/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T26 — Qualify geospatial transforms and geometry operations

**Recorded status:** partial — open.

**Work performed:** Named route/region and region/region intersections use an explicit local E7 lon/lat linear model, exact integer predicates, holes and inclusive boundary witnesses; dateline/degenerate/polar/unit cases and Ledger/NCP/packet composition pass.

**Remaining work / carry-forward:** Qualify genuine product geometry and full required tolerance/frame matrix; grid/vertical/survey transforms remain unsupported.

**Original acceptance target:** Antimeridian, poles, degenerate geometry and unit mistakes have explicit outcomes. Unsupported NAD27/grid/vertical transforms refuse rather than silently approximate; Web Mercator or spherical distances are not survey-grade claims.

**Evidence:** [evidence](../../docs/qualification/current/checks.json). **Order:** [T requirements](../../docs/work-order.md).

### T27 — Integrate spatial products and Bevy map layers

**Recorded status:** partial — open.

**Work performed:** Native map/globe semantic picking and double-precision projection; selected inspector input isolation tested.

**Remaining work / carry-forward:** Integrate qualified product geometry, clustering/LOD and large-navigation acceptance.

**Original acceptance target:** Canonical double-precision coordinates remain separate from camera-relative render floats. Large navigation/rebasing, route picking and inspector pointer capture pass. Both map modes preserve identical evidence access and linked semantic selection.

**Evidence:** [evidence](../../docs/qualification/native-smoke.log). **Order:** [T requirements](../../docs/work-order.md).

### T28 — Specify bounded imagery corroboration contracts

**Recorded status:** partial — open.

**Work performed:** Comparability now also binds dimensions and strict digest syntax. Prepared samples, masks, normalization, source metadata and model configuration have distinct immutable bindings. No licensed genuine pair is selected.

**Remaining work / carry-forward:** Supply a licensed paired investigation, qualified preparation lineage and the selected offline GeoAI model/labels.

**Original acceptance target:** No unqualified imagery/model is activated. Comparison preconditions and prohibited claims are explicit: detections do not establish vessel identity, throughput, inventory or industrial operating state. Training/model availability must satisfy replay cutoffs.

**Evidence:** [evidence](../../docs/qualification/closeout/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T29 — Package an isolated CPU-first GeoAI worker

**Recorded status:** partial — open.

**Work performed:** Existing CPU process host executes the separate non-learned baseline without model imports or downloads; selected GeoAI activation remains blocked.

**Remaining work / carry-forward:** Qualify the selected GeoAI constructor, exact offline weights/environment and CPU resource behavior.

**Original acceptance target:** The bounded CPU/offline candidate runs or the exact unsupported-operation blocker is recorded. No default Hugging Face fetch, floating notebook container or exposed upstream MCP server remains. Process termination/resource probes prove enforcement, not only config declarations.

**Evidence:** [evidence](../../docs/qualification/closeout/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T30 — Execute candidate imagery change and detection pipeline

**Recorded status:** not run — open.

**Work performed:** A separately named non-learned baseline executes Ledger-resolved paired artifacts through bounded native NCP and retains masks/scores/provenance. Authored pixel fixtures are not the required selected genuine GeoAI pipeline.

**Remaining work / carry-forward:** Complete the selected licensed genuine imagery and trained-model pipeline after its prerequisite gates.

**Original acceptance target:** Every output traces input imagery, model/configuration, transform, masks and execution. Cloud/sensor/processing/resolution changes trigger comparability review; missing tiles/coverage stay missing. No result is promoted directly into a verified disruption or actual movement.

**Evidence:** [evidence](../../docs/qualification/closeout/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T31 — Evaluate and display imagery corroboration

**Recorded status:** partial — open.

**Work performed:** Independent mask metrics cover baseline mask exclusions and error counts; no valid score is presented as probability or physical uncertainty. Genuine grouped labels and imagery overlay acceptance remain open.

**Remaining work / carry-forward:** Run independently grouped genuine evaluation and complete the selected imagery overlay/review workflow.

**Original acceptance target:** Retained labels, spatial/temporal grouped splits, localization/IoU or task-appropriate detection/change metrics and failure strata are declared. Prevent site/time leakage; do not reuse RMSE/NEES/NIS as generic image confidence. Candidate imagery remains corroboration-only until a named review policy passes.

**Evidence:** [evidence](../../docs/qualification/closeout/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T32 — Wrap Estimator Bench declared-reference evaluation

**Recorded status:** partial — open.

**Work performed:** Integrated the original Bench validators, evaluate_samples and replay-bundle checks in the bounded native worker. Retained exact native bytes, declared references, unavailable metrics and terminal outcomes through Ledger/NCP. Added rights-fenced HTTP/MCP history/detail and browser/native inspection, including covariance, dispositions and stale/access-loss handling. Numerical replay without an independent fresh producer remains indeterminate.

**Remaining work / carry-forward:** Complete T05/T15/T17 prerequisite acceptance and remaining whole-task evidence review. Keep source/reference qualification distinct from native metric validation and binding-only replay.

**Original acceptance target:** Upstream positive/negative contract/replay tests pass; unsupported metrics remain unavailable. No estimator, trusted executor or physical-validity certificate is implied; all input matrices/frames/ordered variables are preserved.

**Evidence:** [evidence](../../docs/qualification/retained-bench/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T33 — Wrap State Recompiler exact-affine reconciliation

**Recorded status:** partial — open.

**Work performed:** Integrated the original exact-affine Recompiler from independently retained states, constraints, policy and evidence. Preserved native candidate/covariance and accepted/held/refused receipts; distinguished malformed/cancelled execution. Added binding-only reopen and browser/native scientific inspection. Original suites and selected upstream comparisons have retained CPU evidence; exact PSD is not replaced with Bench tolerance.

**Remaining work / carry-forward:** Complete T05/T15/T17 prerequisite acceptance and remaining whole-task evidence review; compose only eligible declared states with qualified constraints and compatible units/frames. No physical action or stronger verification claim follows from numerical acceptance.

**Original acceptance target:** Accepted/held/refused and malformed contracts remain distinct. Dimensions above 16, unknown covariance, inconsistent constraints and underflow are tested. Caller assertions are not Ledger evidence. Acceptance never overwrites the original or authorizes a physical action.

**Evidence:** [evidence](../../docs/qualification/retained-recompiler/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T34 — Add bounded temporal and spectral features

**Recorded status:** partial — open.

**Work performed:** The temporal profile adds role-qualified validity and retained chronological simple paths without assuming FIFO/earliest-arrival dominance. A strict grouped evaluator enforces split isolation, frozen matched inputs/budgets, explicit denominators and unknown judgments/measurements.

**Remaining work / carry-forward:** Complete broader temporal/spatial/model profiles, actual 120-question independent adjudication/baseline receipts and measured benefit/resource gates. Synthetic evaluation contracts do not qualify retrieval performance.

**Original acceptance target:** Circularly shifted equal-power series remain distinct in raw identity/time. Future samples/model versions are excluded. Temporal provenance, cryptographic commitments, time-frequency features and physical spectra remain four separate concepts; a spectral match is not material chain of custody.

**Evidence:** [evidence](../../docs/qualification/continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T35 — Qualify cross-instrument composition and policy differences

**Recorded status:** partial — open.

**Work performed:** Native numerical policy/byte scopes and incompatible imagery/frame gates tested separately; full cross-instrument composition not executed.

**Remaining work / carry-forward:** Compose qualified FrameMapper/RustGIS/GeoAI/Bench/Recompiler outputs only after all dependencies pass.

**Original acceptance target:** Tolerance-PSD versus exact-PSD differences, native hashes, covariance order, coordinate frames and unavailable truth are explicit. Unsupported conversion refuses rather than fabricates uncertainty. A pipeline result records every operation/version and cannot inherit a stronger verification claim than its inputs/checks.

**Evidence:** [evidence](../../docs/qualification/current/python.log). **Order:** [T requirements](../../docs/work-order.md).

### T36 — Complete linked graph, charts, timeline and results

**Recorded status:** partial — open.

**Work performed:** Implemented linked browser/native result selection, availability charts, typed graph-path inspectors, scientific history/details, materials concentration charts, procurement revision tracks, scoped original domain graphs and source inspection. Added bounded sortable result pages, receipt ages, corridor incident tracks and explicit original reviewer-testimony time. Existing review-time save/reopen/revocation flows are qualified at the frozen CPU checkpoint. The newer shared two-client review-time draft is separate and unfinished.

**Remaining work / carry-forward:** Complete shared semantic filter/as-of coordination, full physical effective-time graph semantics/inference provenance, genuine geometry and approved large-data qualification.

**Original acceptance target:** Graph edges disclose inferred/adjudicated states; chart units/denominators/missingness are clear. Fast time brushing uses generations and atomic panel revision swaps so map, graph, chart and inspector never silently diverge.

**Evidence:** [evidence](../../docs/qualification/graph-paths/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T37 — Complete evidence, comparisons and saved investigations

**Recorded status:** partial — open.

**Work performed:** Implemented private versioned saved views, exact comparisons, ordered narratives, notes and revisioned geometry annotations with history/CAS and access checks. Saved scientific receipts, original graph selections and explicit review time survive bounded browser/native restart workflows. Stored references, native hashes and current access are checked before restore. No external Storymaps publication is enabled.

**Remaining work / carry-forward:** Complete remaining linked graph/chart/imagery/compare interactions, shared semantic filters/as-of coordination, explicit effective-time adjudication/inference provenance and genuine source, hardware and accessibility workflows.

**Original acceptance target:** Any analytical claim reaches its exact support in a short predictable flow. Saved investigations pin release/cutoff/results; background refresh offers a new version rather than rewriting them. Unavailable evidence does not erase the last valid view or substitute a fixture.

**Evidence:** [evidence](../../docs/qualification/access-loss-status/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T38 — Qualify interaction, accessibility and failure states

**Recorded status:** partial — open.

**Work performed:** Exercised selected keyboard, focus, reduced-motion, narrow-screen/forced-colors, pending/invalid-input, stale-response, session-loss and rights-revocation paths. Added structured alternatives and native widget-input checks. These are CPU/browser and software-rendered native observations; no named assistive-technology or supported physical-host acceptance follows.

**Remaining work / carry-forward:** Complete full native graphics/keyboard/failure and AT matrices, genuine products and supported-host performance.

**Original acceptance target:** Loading/empty/partial/stale/unavailable/unauthorized/disconnected paths work per product. No task depends only on dragging, hover, color or motion. Record actual assistive-technology limitations and semantic assertions plus declared-renderer screenshot evidence.

**Evidence:** [evidence](../../docs/qualification/access-loss-status/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T39 — Expose least-privilege API and MCP reads

**Recorded status:** partial — open.

**Work performed:** Implemented bounded projection, retrieval, retained packet, scientific, product-chart and original-domain-graph HTTP/MCP reads. Reopen and background delivery preserve original identities, recheck current access and refuse unavailable results without implicit analytical execution. Browser/native inspectors and saved selections use scoped read capabilities. Production identity and entitlements remain incomplete.

**Remaining work / carry-forward:** Complete production principal/entitlements, broader model/index/spatial profiles, native saved-query host qualification and genuine retrieval benchmark.

**Original acceptance target:** Snapshot-bound pagination and cutoff semantics survive. A read credential fails every ingestion/admission/adjudication/execution/export-write endpoint and cannot access arbitrary SQL, URLs, filesystem, shell or ECS mutation.

**Evidence:** [evidence](../../docs/qualification/domain-graphs/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T40 — Separate privileged control and external sharing gates

**Recorded status:** partial — open.

**Work performed:** Implemented read-role refusal, disabled privileged/external sending, and an exact-recipient/content-digest export preview. Owner-only execution paths preserve immutable intents, deduplication, accepted/unknown outcomes, cancellation, partial-admission-only retry and explicit completed-original replay. Full production-role and command-audit qualification remains open.

**Remaining work / carry-forward:** Finish retained attempt/outcome audit and command idempotency under explicit roles.

**Original acceptance target:** No frontend read role escalates or inherits FrameMapper freight writes. External recipient and final content require explicit user approval every time under the current instruction; drafts do not authorize sending. Unknown outcome retries cannot duplicate consequential actions.

**Evidence:** [evidence](../../docs/qualification/native-outcomes/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T41 — Measure native performance and bounded web feasibility

**Recorded status:** partial — open.

**Work performed:** Short 1440x900 software Vulkan smoke covers three products and four scientific fixtures; measured software frame costs retained separately; no qualified hardware/browser performance claim.

**Remaining work / carry-forward:** Run approved named-hardware budgets and separate WASM/accessibility feasibility tests; preserve >=80C fail-closed gate.

**Original acceptance target:** Frame/interaction/cold-load/memory results are measured, not guessed. Endurance/GPU work requires approval; on the existing diagnostic laptop GPU qualification is blocked at or above 80°C, including equality, with fail-closed telemetry and no driver/thermal-policy changes. Web remains unqualified unless its own tests pass.

**Evidence:** [evidence](../../docs/qualification/native-smoke.log). **Order:** [T requirements](../../docs/work-order.md).

### T42 — Run integrated adversarial, recovery and replay qualification

**Recorded status:** partial — open.

**Work performed:** Retained local adversarial and recovery evidence for contracts, numeric/CRS boundaries, attachments/PDF, subprocess ownership, cancellation races, expiry/revocation during reads, finite delivery horizons, source/asset session loss, saved views, native attempt interruption and diagnostic replay. Development failures are preserved. The complete governing failure matrix, genuine product and production recovery criteria have not all passed.

**Remaining work / carry-forward:** Finish every matrix disposition and genuine canonical crash/recovery/replay tests.

**Original acceptance target:** All three dossiers reproduce offline without external credentials. Missing dependencies and unperformed GPU/live checks are reported as blocked, not passing. Every injected failure has a retained diagnosis and visible disposition; no history is repaired by overwriting old artifacts.

**Evidence:** [evidence](../../docs/qualification/native-diagnostic-replay/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T43 — Configure approved private CI and reproducible packaging

**Recorded status:** partial — open.

**Work performed:** Implemented manifest-bound private source archives, exact membership/byte verification, notice retention, bounded package handling and same-host offline reconstruction from provisioned caches. Hashed wheel and runtime inventories exist for the selected Linux toolchain. The manual self-hosted workflow has no observed GitHub run; installed portable binaries and distribution clearance remain unqualified.

**Remaining work / carry-forward:** Qualify the approved hosted runner, portable installed binaries, deployment licenses and the remaining release matrix.

**Original acceptance target:** Clean checkout passes approved offline baseline. No source artifact, secret or screenshot is uploaded to unrelated services; no outbound notification is enabled without approval. CPU CI success is not a graphics/GPU pass; initial jobs have no custom C++ provider or Julia requirement; reviewed worker-native binaries follow Section 3.

**Evidence:** [evidence](../../docs/qualification/native-outcomes/report.md). **Order:** [T requirements](../../docs/work-order.md).

### T44 — Run bounded genuine-source end-to-end investigations

**Recorded status:** not run — open.

**Work performed:** No completed implementation or acceptance evidence for this task.

**Remaining work / carry-forward:** Implement remaining source/product path after its declared dependency gates and required source/model inputs pass. Do not count synthetic dossier success as acceptance.

**Original acceptance target:** Inspect genuine source bytes, capture/available clocks, exact code/configuration and rights. Synthetic fixtures never count as live passes. Blocked relevant sources or missing industrial captures retain explicit product impact and remediation; no fake “live” label substitutes for acquisition.

**Evidence:** [evidence](../../docs/work-order.md). **Order:** [T requirements](../../docs/work-order.md).

### T45 — Measure decision usefulness and prepare release gate

**Recorded status:** not run — open.

**Work performed:** No completed implementation or acceptance evidence for this task.

**Remaining work / carry-forward:** Implement remaining source/product path after its declared dependency gates and required source/model inputs pass. Do not count synthetic dossier success as acceptance.

**Original acceptance target:** No universal accuracy/financial benefit is invented. Forecast evaluation, if introduced, uses vintages/grouped splits, horizon/regime error and interval calibration. All three products receive task-based user walkthroughs and explicit technical/source/decision-value pass or blocked status.

**Evidence:** [evidence](../../docs/work-order.md). **Order:** [T requirements](../../docs/work-order.md).

### T46 — Specify the later C++ extension gate

**Recorded status:** partial — open.

**Work performed:** Disabled C++ subprocess/C ABI ADR specifies ownership, bounds, allocator, errors, cancellation and activation evidence.

**Remaining work / carry-forward:** Keep disabled; prerequisite acceptance and later explicit activation remain required.

**Original acceptance target:** No custom C++ provider or required C++ source compilation enters the minimal Bevy baseline. Approved isolated workers may contain pinned transitive native dependencies as specified in Section 3. Activation requires a justified approved operation, license/dependency review, numerical/serialization parity, resource/crash/security tests and explicit enablement approval. An ABI declaration alone does not qualify safety or correctness.

**Evidence:** [evidence](../../docs/adr/046-disabled-cpp.md). **Order:** [T requirements](../../docs/work-order.md).

### T47 — Specify the later Julia extension gate

**Recorded status:** partial — open.

**Work performed:** Disabled Julia process ADR specifies pinned depot/manifests, framing, resource/startup limits and parity gates.

**Remaining work / carry-forward:** Keep disabled; prerequisite acceptance and later explicit activation remain required.

**Original acceptance target:** No Julia runtime/package enters initial builds. Activation requires an approved scientific operation and comparison baseline, license/model review, numeric/serialization parity, deployment/resource tests and explicit enablement. Do not embed a Julia session as hidden global authority.

**Evidence:** [evidence](../../docs/adr/047-disabled-julia.md). **Order:** [T requirements](../../docs/work-order.md).

### T48 — Deliver handover and explicit release decision

**Recorded status:** partial — open.

**Work performed:** Delivered private implementation checkpoints, source archives, evidence reports, an explicit NO-GO decision and a continuing T/F/M/D1 register. PR #1 contains the implementation; its continuation-state merge conflict was resolved in d2e222a. The current document consolidates scope and remaining work, but does not close the release.

**Remaining work / carry-forward:** Continue all original T/F/M/D1 criteria: source rights and genuine dossiers, remaining native/browser/plugin/model/index/production/recovery/distribution work and independent benchmark/hardware/AT evidence.

**Original acceptance target:** Another operator can reproduce dossiers, diagnose outages, renew source qualifications and restore projections without rewriting canonical history. Owners record bounded go/no-go and blocked claims. Repository publication, external delivery, deployment and C++/Julia activation remain separate approvals, not implied by handover.

**Evidence:** [evidence](../../docs/qualification/full-continuation/report.md). **Order:** [T requirements](../../docs/work-order.md).

## 7. Complete measurement/time job register — F01–F24

All 24 follow-up entries are recorded passed **for their bounded technical evidence**. Their original delivery/rejection boundaries and carry-forward obligations are retained below. A numerical/kernel test or authored supplier fixture is not physical calibration, genuine product, production, hosted-CI or independent decision acceptance.

### F01 — Freeze four additional references

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Four ZIP sizes/SHA-256/comments matched; extraction inventory and 78 unchanged supplemental runtime/license files

**Remaining work / carry-forward:** Maintain immutable reference hashes and notices when dependencies change; resolve distribution permissions under R02. No new claim of publisher-authenticated Git provenance.

**Original acceptance target:** Verify the four archive hashes and metadata above, immutable extraction inventory, licenses/notices, source-file fingerprints and dependency lock proposals. Retain the original base manifest unchanged. `pyproject.toml`, LICENSE, NOTICE where present, and ClockSync/MCUR `instrument.json` provide concrete runtime and identity inputs. Rejection boundary: Changed bytes under the same pin, archive comments presented as authenticated commits, renamed providers, or optional SET imports assumed compatible with the base Bench. Neither missing remote access nor a blocked install prevents offline contract design.

**Evidence:** [evidence](../../docs/followup/reference-inventory/received-verification.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F02 — Separate common contracts from optional kernels

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Mandatory common records separated from optional kernels; public providers work with scientific workers absent

**Remaining work / carry-forward:** Keep common evidence contracts usable without optional science; revalidate applicability if a new kernel or genuine product is introduced.

**Original acceptance target:** Applicability ADR dividing core time/quality/lineage records from optional `clock.py::reconcile_time`, `core.py::calibrate`, `ciw_adapter.py::calibrate`, and `TransferMap.propagate`. Specify input domain, dimensional basis, required evidence and refusal for each. Retain all three product charters and unchanged authority boundaries. Rejection boundary: Mandatory calibration of public statistics, detector scores treated as measurements with known errors, or Surface output treated as a route recommendation. A disabled optional provider must not prevent retained public-data dossiers from opening.

**Evidence:** [evidence](../../docs/followup/decisions.md). **Order:** [F requirements](../../docs/followup/work-order.md).

### F03 — Extend temporal envelopes

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Versioned raw clock/text/tick/timezone/precision records and separate event/publication/receipt/usability; 09:00 exclusion tested

**Remaining work / carry-forward:** Preserve raw timestamps and distinct event/publication/receipt/usable clocks in every remaining genuine adapter; complete the broader T13/M05 time semantics separately.

**Original acceptance target:** Extend `ClockFrame`, `TimePoint`, `TimestampObservation` from `src/tbrt/clock.py` with WLS-specific publication, receipt, usable `availableAt`, effective interval and correction-learned fields. Preserve raw timestamp text/ticks, timezone, precision and provenance. `known_at` is metadata, not proof of availability. Rejection boundary: Event 07:00, publication 08:00, receipt 08:04 and usable 09:10 appearing in a system-as-of 09:00 query. Late retrieval cannot fabricate historical collection; changing event time cannot move availability backward. Unknown times remain unknown.

**Evidence:** [evidence](../../python/wls/measurement.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F04 — Specify quantity and normalization basis

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Explicit quantity/commodity/flow/period/mass/currency/boundary and supplier method/installation/batch basis; mismatches refuse comparison

**Remaining work / carry-forward:** Apply the existing basis contract to the polyethylene pilot and qualify edition, unit, mass/value, partner and denominator mappings under R01/T20.

**Original acceptance target:** A versioned quantity-basis contract extending the exact unit/measurand checks in `src/mcur/core.py::calibrate` and assembly binding in `ciw_adapter.py::calibrate`. Include commodity classification/version, reporter/partner, period, flow, net/gross or wet/dry basis, currency/valuation, boundary version and transformation evidence. Supplier records additionally bind method, equipment/installation, material and batch. Rejection boundary: Same unit string being sufficient to merge wet and dry mass, current and constant-price values, or incompatible trade directions. Missing dimensions produce an explicit non-comparable result, not automatic harmonization.

**Evidence:** [evidence](../../contracts/json-schema/wls.quantity-basis.v2.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F05 — Preserve uncertainty knowledge states

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Typed uncertainty knowledge; score .91 remains score; unknown covariance never becomes zero

**Remaining work / carry-forward:** Keep score, probability, error bound and covariance knowledge distinct in remaining product/model displays; do not fill unknown uncertainty with zero.

**Original acceptance target:** Typed uncertainty records informed by `JointCovariance`/`CrossCovariancePolicy` in `src/mcur/core.py` and `TypeA`/`TypeB` in `uncertainty_budget.py`. Preserve standard deviation, standard error, expanded uncertainty, confidence/credible interval, deterministic bound, model score and unknown error as different types; retain variable order, units, method and evidence. Rejection boundary: Unknown covariance becoming zero, a 0.91 classifier score becoming sigma 0.09, or an unsupported 95% interval conversion. Missing sampling design remains visible; intervals cannot all share an unlabeled error-bar presentation.

**Evidence:** [evidence](../../python/wls/measurement.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F06 — Record dependence and coverage once

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Included/excluded/represented coverage, shared sources and separate numerical dependence; identical numbers with different basis have different IDs

**Remaining work / carry-forward:** Apply coverage and dependency accounting to genuine dossiers and evaluation; complete broader source-independence evidence under D1.

**Original acceptance target:** Dependency and uncertainty-basis records adapted from `ciw_adapter_v2.py::validate_covariance_basis`: included, excluded and `represented_by`, plus fitting, reference-standard and shared-systematic coverage. Keep generic provenance dependencies separate from justified numeric covariance. Bind basis evidence even when the resulting number is unchanged. Rejection boundary: Reference error counted both inside fitting and as an independent addition, overlapping additive source IDs, or distinct IDs treated as independence evidence. Two republishers of one statistical-office series cannot become two independent confirmations. Exclusions cannot yield a completeness badge.

**Evidence:** [evidence](../../python/wls/measurement.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F07 — Retain native numerical policies

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Native policy matrix and singular/asymmetric/zero-diagonal/mixed-scale fixtures, without repair

**Remaining work / carry-forward:** Retain each native numerical policy and its adversarial vectors across migrations; complete whole-system composition under T35.

**Original acceptance target:** Cross-worker policy matrix and fixtures using `src/mcur/core.py::_covariance`, `src/tbrt/clock.py::_covariance` and Surface `engine/transfer.py::_validated_covariance`. MCUR uses exact-rational principal-minor checks on supplied binary64 values; ClockSync and other adapters have their own tolerance policies. Preserve symmetry, ordering, scaling, underflow and overflow behavior. Rejection boundary: Clipping, jitter, diagonalization or tolerance substitution to force acceptance. Include singular-valid, tiny-asymmetry, zero-diagonal/nonzero-covariance and mixed-scale indefinite cases. Empirical adequacy is not proved by a PSD check; cross-build byte identity is not promised.

**Evidence:** [evidence](../../docs/followup/qualification/upstream-unit.log). **Order:** [F requirements](../../docs/followup/work-order.md).

### F08 — Separate identities and serializations

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Native bytes vs WLS/input/execution/result/verification identities; both export compatibility probes; separate SET pin remains not enabled

**Remaining work / carry-forward:** Preserve native bytes and separate identity domains during every new adapter and package; optional SET compatibility remains an explicit enablement decision.

**Original acceptance target:** Native payload, WLS envelope, content-input digest, execution/result identity and independent verification identity as separate fields. Use ClockSync/MCUR `exchange.py::export_result` snapshot patterns. Distinguish Surface `engine/canonical.py` rounded 12-significant-digit diagnostic serialization, including nonfinite-to-null handling, from `inspection.py::canonical` strict full-precision UTF-8 evidence serialization. Rejection boundary: Rounded diagnostics replacing raw evidence, a changed execution sharing result identity, caller-supplied revision becoming attested provenance, or rehashing a forged report being accepted as scientific verification. Preserve canonicalization version and comparison policy in every fixture.

**Evidence:** [evidence](../../docs/followup/decisions.md). **Order:** [F requirements](../../docs/followup/work-order.md).

### F09 — Bind observations without silent conflicts

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Actual Ledger isolated SQL fixture admission/readback; retransmission adds zero samples; conflicting bytes retained under separate admitted conflict ID

**Remaining work / carry-forward:** Carry tested conflict/retransmission semantics into qualified production storage and the genuine source chain; fixture SQL acceptance does not close T11.

**Original acceptance target:** Ledger-resolved capture/admission wrappers informed by `observation.py::Quality`, `acquire_or_unavailable`, and `receiver.py::receive`. Preserve acquisition, timing, calibration and inference dimensions; separate observation identity from retransmission metadata. Add a canonical conflict gate before duplicate suppression: same identity/different payload retains a conflict and never silently updates authority. Rejection boundary: Disconnection manufacturing zero, freshening last-known readings, repeated delivery increasing sample count, or copying the legacy file-rewrite receiver into Ledger. Calibration changes create new derivations without rewriting raw history.

**Evidence:** [evidence](../../fixtures/followup/ledger-snapshot.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F10 — Enforce bounded execution ingress

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Strict 1MiB/depth32 ingress; process CPU/memory/wall/output/cancel controls; no partial batch success

**Remaining work / carry-forward:** Apply bounded ingress/execution to every additional worker and supported host; complete production quotas and the full recovery matrix under T12/T15/T42.

**Original acceptance target:** NCP wrappers around ClockSync `cli.py::_unique_object`/`reconcile_payload`, Surface `inspection.py::decode`/`validate_request`, and Metrology `ciw_adapter.py::handle_request`. Enforce duplicate-key, finite-number, non-coercive numeric and schema validation before execution. Retain Surface's 4 MiB/16-candidate/4096-sample limits and Metrology's 8 MiB/512-observation limits or stricter declared limits. Rejection boundary: Booleans/numeric strings, malformed UTF-8, unknown fields, oversized/deep payloads, partial successful batches or a rejection emitting success JSON. Add independent byte/decompression, timeout, memory and cancellation controls; CLI checks are not a sandbox.

**Evidence:** [evidence](../../python/wls/scientific_worker.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F11 — Implement availability-safe model selection

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Transitive resolved dependencies, cycle/late refusal, separate serving status, half-open MCUR vs inclusive ClockSync, post-execution availability

**Remaining work / carry-forward:** Qualify remaining temporal/model scopes and production serving rules without weakening dependency eligibility or treating serving permission as history.

**Original acceptance target:** Dependency-cutoff selection covering observations, rules, clock models, calibration profiles and successful execution. Extend `core.py::calibrate` acquisition checks and ClockSync `AffineClockModel` applicability without conflating their boundaries: MCUR intervals are half-open; ClockSync endpoints inclusive. Record interval conventions and current serving status explicitly. Rejection boundary: A later revision or calibration improving an earlier saved view, an active profile rescuing expired acquisition, or a withdrawn historical profile receiving present operational approval. Derived availability cannot precede any usable dependency. Boundary-crossing uncertainty needs a declared policy, not an invented guarantee.

**Evidence:** [evidence](../../python/wls/scientific.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F12 — Qualify optional clock reconciliation

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Actual native clock reconciliation/replay via NCP, independent reference/reboot/evidence bindings, delta6.5 variance21.75

**Remaining work / carry-forward:** Use clock reconciliation only with independently qualified clock/reference/reboot bindings; no trusted-time or clock-synchronization claim is accepted.

**Original acceptance target:** Register the existing `tbrt.affine-clock-reconcile.v1` contract through `clock.py::reconcile_time` and `replay_reconciliation`. Pin source/reference frame, expected destination, positive skew, origin-plus-delta representation, ordered joint covariance [device time, skew, offset], model version and Ledger-resolved synchronization evidence. The first-order Jacobian is [skew, elapsed, 1]. Rejection boundary: Missing evidence, wrong timescale/reference, extrapolation, reused reboot domain or loss of subsecond delta at a large epoch. Include delta 6.5/variance 21.75. No NTP/PTP, UTC/TAI conversion, confidence guarantee, causal ordering or trusted timestamp certification is implied.

**Evidence:** [evidence](../../fixtures/followup/supplier.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F13 — Qualify scalar calibration applicability

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Actual scalar MCUR profile/observation/serving resolution, range/environment/covariance refusal and six budget terms

**Remaining work / carry-forward:** Supply actual qualified profile/observation/environment evidence before physical calibration use; the scalar numerical fixture is not a calibration certificate.

**Original acceptance target:** Optional MCUR worker retaining sensor, quantity, exact units, half-open acquisition validity, input range, environmental conditions and serving-policy result. `src/mcur/core.py::calibrate` propagates the declared [x,g,b] covariance for y=g*x+b and reports six budget terms. Require independent profile/binding resolution and preserve first-order approximation status. Rejection boundary: Unknown cross covariance, changed coefficient block, mislabeled variable order, expired/environment-incompatible readings or absent calibration evidence. Public statistics bypass this kernel unless a specifically justified measurement operation exists. Successful numerical propagation never qualifies a supplier or laboratory.

**Evidence:** [evidence](../../fixtures/followup/supplier.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F14 — Preserve batch calibration and shared error

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Actual v1/v2 native batch with original raw bytes, full shared covariance and completeness false; 100-repeat shared-zero test

**Remaining work / carry-forward:** Preserve complete shared covariance and original raw values for real batches; unsupported completeness or independence remains explicit.

**Original acceptance target:** Optional Metrology batch worker using `ciw_adapter.py::calibrate` and `ciw_adapter_v2.py::calibrate_v2`. Retain raw bytes/hashes, installation/version binding and the full batch covariance: J*Ctheta*Jᵀ + scale²*Craw + I*sigma², with J rows [raw−zero, −scale]. Preserve declared raw-parameter and residual independence and the v2 basis digest. Rejection boundary: One invalid item yielding a complete accepted batch, duplicate observation IDs, or 100 repeated readings shrinking shared zero error by 1/n. Differencing may cancel genuinely shared offset, not independent residual noise. `completeness_claimed=False` remains visible.

**Evidence:** [evidence](../../fixtures/followup/supplier.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F15 — Prevent double calibration explicitly

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Correction lineage refuses repeat application; qualified H transform gives14, cov-.12, var1.36 and parameter variance2.96; lossy collapse refused

**Remaining work / carry-forward:** Carry correction identity and transform provenance through real supplier/material integration; reject duplicate or lossy correction.

**Original acceptance target:** Transform-lineage gate and qualified representation conversion. RCI uses y=s*(r−z); MCUR uses y=g*x+b. For the same raw-input correction, x=r, g=s, b=−s*z, with coefficient covariance transformed by H=[[1,0],[−z,−s]] and corresponding raw-parameter cross terms. These are alternatives, not consecutive applications; preserve approximation and original binding. Rejection boundary: Reusing the same correction under a new name. Fixture s=2,z=3,r=10 gives 14; reapplying the correction gives 22 and must fail. Outputs 26 or 23 also fail; 23 results from misusing z as b. With Var(s)=0.04, Var(z)=0.25, require Cov(g,b)=−0.12, Var(b)=1.36 and parameter variance 2.96. RCI residual sigma² and inter-record covariance cannot losslessly collapse into MCUR's scalar contract; retain them explicitly or refuse conversion.

**Evidence:** [evidence](../../tests/test_measurement_followup.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F16 — Gate aggregation and uncertainty budgets

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Native mean compatibility and Budget reconstruction; missing off-diagonal, missing rate denominators, correlated expanded U and TypeA Monte Carlo gated

**Remaining work / carry-forward:** Provide qualified denominators and covariance for genuine aggregations; expanded uncertainty and Monte Carlo require separate applicability evidence.

**Original acceptance target:** Operation-specific composition decisions from `core.py::assess_feature_compatibility` and `uncertainty_budget.py::Budget.u_c`, `dof_eff`, `monte_carlo`, `from_record`. Shared affine/window-mean value commutation is not uncertainty equivalence. Wrap `Budget._r` so absent off-diagonal declarations cannot silently become zero. Reconstruct derived totals from declarations. Rejection boundary: Mixed profiles commuting, averaging rates without denominators, correlated budgets receiving supported expanded uncertainty, or diagonal contributions rendered as a guaranteed 100% decomposition. Empty budgets mean unavailable. Optional TypeA Monte Carlo distribution/scale semantics require separate qualification, especially at low degrees of freedom.

**Evidence:** [evidence](../../python/wls/measurement.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F17 — Bound Surface scientific applicability

**Recorded status:** recorded pass — bounded scope.

**Work performed:** All six native built-ins use declared finite local charts, guarded integration and RK4 two-grid refinement

**Remaining work / carry-forward:** Keep Surface optional and within declared local charts/integration limits; no physical routing or geometry qualification is implied.

**Original acceptance target:** Optional local-surface operation specification using `src/geodesic_testbed/engine/surfaces.py::built_in`, `ParametricSurface.require_valid_chart` and `integrators.py::integrate_guarded`. Supported built-ins are plane, sphere, cylinder, pseudosphere, hyperbolic paraboloid and torus. Bind chart, model coordinates, units, initial state, step grid and convergence policy. Rejection boundary: Arbitrary terrain/freight graphs entering this model, invalid chart states or sampled guards being described as continuous-domain proof. Guarded integration checks stepped states; it is neither a security sandbox nor proof of all between-step behavior. No physical actuation follows.

**Evidence:** [evidence](../../python/wls/scientific_worker.py). **Order:** [F requirements](../../docs/followup/work-order.md).

### F18 — Distinguish sensitivity from safety claims

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Native propagate/box bound/covariance/Wronskian/sampled-route operations; missing clearance refuses; no continuous safety claim

**Remaining work / carry-forward:** Require actual clearance/frame and error evidence for any proposed safety use; sampled sensitivity cannot establish continuous route safety.

**Original acceptance target:** Surface result semantics using `TransferMap.propagate`, `worst_case_offset`, `propagate_covariance`, `wronskian_drift`, and `engine/routing.py::assess_route`/`required_inputs`. Separate deterministic input-box bounds from covariance propagation Phi*C*Phiᵀ. Document local first-order assumptions and numerical refinement evidence. Rejection boundary: Missing clearance/covariance being fabricated, a sampled route assessment certifying continuous clearance, or det(Phi)/Wronskian preservation generalized beyond the normalized Jacobi system to logistics graphs. RSS or standard uncertainty is not a worst-case guarantee. Review `tests/test_covariance_validation.py` and `tests/test_safety.py` before designing execution evidence.

**Evidence:** [evidence](../../fixtures/followup/geometry.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F19 — Verify Surface exchange at its actual scope

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Native v2 transfer record and strict inspection evaluate/verify with independent Ledger-resolved expected request; rehashed forgery refuses

**Remaining work / carry-forward:** Extend independent expected-request and report verification to each enabled genuine worker family; digest binding alone does not verify original source truth.

**Original acceptance target:** Retained `path-transfer-record-v2`, `surface-inspection-request-v1` and `surface-inspection-study-v1` exchange through `inspection.py::evaluate` and `verify(report, expected_request)`. Independently resolve the expected request and compare complete canonical recomputed content. Keep verification UUID separate from result identity and evidence authenticity findings. Rejection boundary: Rehashed fake metrics, changed grids/candidates, substituted expected requests or unknown evidence references. This verifier recomputes inspection postprocessing, not original numerical integration. Use `tests/test_inspection_exchange.py` as source evidence; original trajectory correctness needs separate retained integration/convergence qualification.

**Evidence:** [evidence](../../fixtures/followup/geometry.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F20 — Build visual-only geometry preview

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Actual Bevy local preview, original coordinate match to retained actual Ledger result readback, bounded ingress and coordinate-table alternative

**Remaining work / carry-forward:** Finish real-product spatial and supported-host/accessibility work under T27/M29; visual preview does not create an admitted fact.

**Original acceptance target:** A separately labeled optional Bevy preview adapted from `src/csr_polyline_view.py` and `examples/engines/bevy_polyline.rs`. Respect ≤100,000 points/16 MiB, finite geometry and explicit local-model frame. Resolve caller-text `source_result_id` through Ledger before presenting evidence links. Preserve authoritative source coordinates separately from render transforms. Rejection boundary: Model coordinates labeled WGS84, drag/transform mutating scientific input, or a preview becoming an admitted measurement. `docs/MICROTOOLS_QUALIFICATION.md` marks the native example UNQUALIFIED; qualify the actual WLS port and accessibility rather than inheriting template status.

**Evidence:** [evidence](../../apps/bevy-dashboard/src/scientific.rs). **Order:** [F requirements](../../docs/followup/work-order.md).

### F21 — Integrate evidence and uncertainty interaction

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Linked selection/cutoff measurement read assertions and four native inspectors; reported/derived/basis/quality/uncertainty/coverage/scope separated; reopening does not execute

**Remaining work / carry-forward:** Complete shared native/browser workflows and named accessibility observations under T36–T38; retain separation of value, basis, quality, coverage and verification.

**Original acceptance target:** Linked clock, quality, quantity-basis and uncertainty inspector projections informed by `Quality`, `ReconciledTimestamp`, MCUR result budgets and Surface inspection findings. Show reported versus derived values, applicability, availability, exclusions, model versions and verification scope. Reopening is read-only; explicit replay creates a new NCP occurrence without rewriting old availability. Rejection boundary: One universal “verified” badge, hidden unknowns, cross-panel cutoff mismatch or a projection action triggering scientific execution. Distinguish cryptographic integrity, attribution, numeric replay, physical plausibility and decision validity; none automatically grants the others.

**Evidence:** [evidence](../../services/query-api/measurement.mjs). **Order:** [F requirements](../../docs/followup/work-order.md).

### F22 — Complete four bounded walkthroughs

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Four retained author-owned walkthroughs exercise native functions and old dossiers; supplier/imagery genuine-source limitations explicit

**Remaining work / carry-forward:** Retain these four authored walkthroughs as regression evidence; perform three genuine product investigations under T44/M28 separately.

**Original acceptance target:** Four retained acceptance narratives: (1) public-statistics normalization with source-clock/publication/availability distinctions, without sensor calibration; (2) an authorized supplier-measurement fixture with applicable calibration and shared uncertainty; (3) GeoAI corroboration whose score stays a score unless separately calibrated; (4) geometry preview with no logistics route or clearance certification. Exercise the specific functions and gates in F03–F20, not disconnected mock screens. Rejection boundary: Synthetic supplier data labeled live, imagery scores converted into physical uncertainty, or optional physical workers blocking the three core public-data products. Include a procurement amendment learned after cutoff and a corridor notice with unknown event time.

**Evidence:** [evidence](../../fixtures/followup/inspector.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F23 — Run adversarial replay qualification

**Recorded status:** recorded pass — bounded scope.

**Work performed:** CPU-first local/selected upstream adversarial tests, native exports/batchv2/Surface verification, Ledger conflict and worker cancellation/crash; no cross-platform/authentication claim

**Remaining work / carry-forward:** Obtain independent CI and complete production/cross-platform/security recovery evidence under T42–T45/M30; historical local runs do not satisfy those gates.

**Original acceptance target:** CPU-first tests spanning `replay_reconciliation`, both `export_result` implementations, `calibrate_v2`, Surface `verify` and canonical Ledger conflict handling. Retain positive/refusal evidence, environment pins, cancellation/crash outcomes, native/WLS identity checks and three offline product dossiers. Include same-number/different-basis and new-execution/same-input cases. Rejection boundary: Same-environment determinism represented as cross-platform byte identity, unrun tests counted as passes, or scientific test success treated as independent source authentication. Keep GPU/heavy work blocked until approved and thermally permitted. Missing genuine sources remain explicit product limitations.

**Evidence:** [evidence](../../docs/qualification/current/checks.json). **Order:** [F requirements](../../docs/followup/work-order.md).

### F24 — Deliver merged implementation handover

**Recorded status:** recorded pass — bounded scope.

**Work performed:** Merged technical handover, source/license/optional registry, packets and bounded NO-GO; does not close incomplete base T or new M tasks

**Remaining work / carry-forward:** Maintain the bounded technical handover while completing the base, MapLibre and D1 acceptance; a NO-GO handover is not a product release.

**Original acceptance target:** Updated acceptance/migration register for affected T-IDs, the supplemental manifest, license/dependency decisions, optional-worker registry, four walkthrough packets and bounded go/no-go findings. Trace each completion to source function, pinned input, execution and retained outcome; identify owners for unresolved scientific assumptions and source qualifications. Rejection boundary: A standalone follow-up claimed complete while base dossiers fail, mandatory physical infrastructure added to public delivery, or handover implying publication permission. Keep C++/Julia disabled. Separate technical correctness, source rights and measured decision usefulness; report blocked claims without substituting forecasts or invented business benefits.

**Evidence:** [evidence](../../docs/followup/handover.md). **Order:** [F requirements](../../docs/followup/work-order.md).

## 8. Complete MapLibre/workbench job register — M01–M32

Twenty-seven tasks remain partial and five remain not enabled. Disabled optional features may close only through their explicitly required exclusion decision/tests or through separately qualified activation; do not require all optional providers merely to open a core public-data dossier.

### M01 — Reconcile the nonempty baseline and programme schedule

**Recorded status:** partial — open.

**Work performed:** Repository identity, private visibility and sequential lease checked.

**Remaining work / carry-forward:** External NET/four-Link programme completion is not retained here.

**Original acceptance target:** no empty-repository reset, duplicate project, blanket “T01–T48 complete” claim or forced toolchain upgrade. Existing synthetic fixture capability is labeled honestly. Existing RustGIS adapter is reused and audited before proposing another geospatial worker. Implementation starts only in the authorized environment and at the approved queue position.

**Evidence:** [evidence](../../tasks/continuation-state.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M02 — Receive and freeze all reference inputs

**Recorded status:** partial — open.

**Work performed:** All eighteen GitHub reference revisions inventoried.

**Remaining work / carry-forward:** Complete source/API intake for selected additional plugins; reviewed metadata is not an archive.

**Original acceptance target:** all 18 have explicit received or missing status; received hashes are computed, never guessed. Mismatched packages and suspicious executable hooks are held. No source-qualified badge for a README or repository name alone. If attachments arrive in batches, preserve each batch and continue unaffected contract work without silently substituting moving GitHub heads.

**Evidence:** [evidence](../../docs/map-workbench/github-review-pins.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M03 — Qualify licenses and lock compatibility

**Recorded status:** partial — open.

**Work performed:** Pinned locally bundled MapLibre 6.15 and three compatible controls; peer conflicts retained.

**Remaining work / carry-forward:** Full selected-export, asset and distribution license qualification.

**Original acceptance target:** license unknown means copying/distribution blocked; process/browser separation is not a license exemption. No floating CDN imports, hidden postinstall downloads, sample API keys, default analytics or unreviewed production demo assets. Initial build needs neither C++/Julia nor R. A dependency conflict produces a justified smaller compatible set or isolated adapter, not blanket inclusion of all packages.

**Evidence:** [evidence](../../docs/map-workbench/runtime-selection.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M04 — Extend shared envelopes and identity contracts

**Recorded status:** partial — open.

**Work performed:** Rust/TS/Python map event and retrieval wire profiles exist.

**Remaining work / carry-forward:** Complete all asset, session and geometry contract families and their migration vectors.

**Original acceptance target:** legacy fixtures reopen without digest reinterpretation; negative zero, Unicode, NUL-prefix rules, null/omitted and numeric bounds retain declared behavior. Cross-language property and golden tests distinguish domain, feature, ECS, job and asset IDs. Neither JSON.stringify nor an assumed JCS canonicalizer replaces `wls-canonical-v1`.

**Evidence:** [evidence](../../contracts/map-workbench/state.ts). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M05 — Define temporal selection and atomic view state

**Recorded status:** partial — open.

**Work performed:** Shared exact availability profile and atomic generation/disconnection-fenced projection loads; displayed committed cutoff, retained comparison and saved precision verified on CPU. Explicit original pinned reviewer-testimony time now remains separate from availability and survives exact saved graph restoration in both clients; original physical intervals and missing history remain unknown.

**Remaining work / carry-forward:** Independent qualified effective interval/current-retained semantics, complete linked native panel and preview/committed state across all workflows.

**Original acceptance target:** delayed responses cannot restore old selection/cutoff; a late-discovered old observation stays excluded from earlier availability views. Unsupported source-publication knowledge modes remain structured refusals. Unknown observation time remains unknown. Fast brush/playback cannot silently mix map, table and evidence revisions, and display cadence cannot change recorded availability.

**Evidence:** [evidence](../../docs/qualification/time-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M06 — Define layer and annotation ownership

**Recorded status:** partial — open.

**Work performed:** Layer intent reducer and persistent point draft revisions exist. The fixed two-layer host registry now derives revision/source metadata independently of presentation intent. Versioned TS/Python/Rust presentation events preserve provenance and reject injected authority.

**Remaining work / carry-forward:** Extend the fixed point registry to qualified grouped/style/asset families; complete broader annotation editing, geometry conflicts and rollback workflows.

**Original acceptance target:** a plugin cannot create a competing canonical entity store; layer order survives style reload without changing identity. Concurrent geometry edits produce a conflict rather than last-writer-wins evidence replacement. User notes and geometric hypotheses remain separate from admitted source facts and from scenario outputs.

**Evidence:** [evidence](../../docs/qualification/layer-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M07 — Specify spatial and asset contracts

**Recorded status:** partial — open.

**Work performed:** Explicit frame refusals and bounded geometry/window profiles exist.

**Remaining work / carry-forward:** Opaque rights-aware raster/point-cloud/splat asset contracts and all frame cases.

**Original acceptance target:** WGS84 ellipsoidal height and NAVD88 cannot silently combine. Unsupported datum/grid transforms refuse. Render float conversion does not alter canonical coordinates; Web Mercator distance is not survey evidence. A remote URL or signed token cannot stand in for retained asset identity, and user-provided URLs cannot bypass fetch policy.

**Evidence:** [evidence](../../services/geospatial-worker/src/main.rs). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M08 — Design and threat-model the browser boundary

**Recorded status:** partial — open.

**Work performed:** Separate native/browser capabilities, Host/Origin/CSP and expiring local session tested.

**Remaining work / carry-forward:** Production principal/entitlements, full threat matrix and supported-host audit.

**Original acceptance target:** a malicious website, plugin HTML or localhost neighbour cannot read protected evidence or trigger jobs through ambient loopback access. No wildcard CORS, arbitrary proxy or native eval bridge. A token issuance/persistent-access requirement is separately authorized; the design itself does not create credentials. Unavailable embedded hosting does not block the qualified external-browser option.

**Evidence:** [evidence](../../tests/map-bff.test.mjs). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M09 — Build the same-origin browser adapter

**Recorded status:** partial — open.

**Work performed:** Loopback BFF mounts retained projection/read/packet and saved-view routes.

**Remaining work / carry-forward:** Full recovery, production authorization and genuine-source delivery matrix.

**Original acceptance target:** positive same-origin session tests and negative hostile Origin/Host/fetch-metadata tests pass independently. BFF routes cannot reach arbitrary files/URLs or mutation endpoints. Offline/disconnected states remain visible; no fallback synthetic record is presented as genuine evidence. Inspect logs for tokens, signed query parameters and sensitive evidence leakage.

**Evidence:** [evidence](../../services/map-browser-bff/server.mjs). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M10 — Mount the first linked map slice

**Recorded status:** partial — open.

**Work performed:** Map/results/evidence, temporal selection and native bridge integrated. Retained typed graph-path inspection preserves exact record/edge revisions, partial and unavailable semantics, bounded local pagination and keyboard focus. CPU browser observations cover narrow forced-colors layout, changed reads and late authorized replies after revocation; full genuine product and named AT acceptance remains open.

**Remaining work / carry-forward:** Complete three genuine linked product paths and all interaction variants.

**Original acceptance target:** selecting the same domain ID in either host yields the same snapshot, clocks and evidence; reselect loops terminate. No synchronous network, parsing or asset decoding on Bevy's render schedule. Source mode is visible in every path. A working synthetic slice is reported as a synthetic slice, not live authority integration.

**Evidence:** [evidence](../../docs/qualification/graph-paths/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M11 — Implement lifecycle and plugin adapter harness

**Recorded status:** partial — open.

**Work performed:** Pinned local-layer adapter owns anonymous listeners/debounce timers; lifecycle snapshots same-frame presentation before style replacement. Actual CPU MapLibre/layer/time/swipe browser checks cover three maps, nine style reloads, listener/control cleanup, request abort and final shared-worker release. Host-owned point-layer state survives actual style replacement; three-map/nine-replacement CPU plugin checks pass with complete teardown.

**Remaining work / carry-forward:** Finish selected plugin capability/resource/memory matrix, broader layer families and actual host/accessibility acceptance.

**Original acceptance target:** repeated mount/unmount and map/style replacement leave no duplicate controls, orphan workers, retained event listeners or active requests. Plugin failure does not crash Bevy or rewrite saved investigation state. Dev examples and templates are excluded from production entry points, bundles and permissions.

**Evidence:** [evidence](../../docs/qualification/layer-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M12 — Select shared controls without overlapping shells

**Recorded status:** partial — open.

**Work performed:** One existing structured shell; no imported rich HTML scripts. Retained typed graph-path inspection preserves exact record/edge revisions, partial and unavailable semantics, bounded local pagination and keyboard focus. CPU browser observations cover narrow forced-colors layout, changed reads and late authorized replies after revocation; full genuine product and named AT acceptance remains open.

**Remaining work / carry-forward:** Full selected-control keyboard/focus/escape and lifecycle matrix.

**Original acceptance target:** no duplicate toolbars, competing selection models or hidden global stores. Untrusted labels, popup content, attribution and annotation text cannot execute scripts or reach IPC. Keyboard focus, escape behavior and control labels work in the chosen host. Excluded overlap is documented rather than importing three stacks and hiding their visual duplicates.

**Evidence:** [evidence](../../docs/qualification/graph-paths/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M13 — Choose one primary layer user interface

**Recorded status:** partial — open.

**Work performed:** One primary local layer-control preserves visibility/opacity/order through actual CPU browser style replacement; sources and controls do not duplicate. Its listener/timer lifecycle is explicitly adapted. The selected control now routes visibility/opacity/order to the host registry, displays source/access explanations, preserves exact saved comparisons and current revocation, and supports keyboard opacity/order and Escape focus return. Plugin background control and automatic layer discovery are excluded.

**Remaining work / carry-forward:** Extend the same control/registry to each separately qualified asset family and grouped style/legend workflow; complete source-specific rights/frame metadata and named accessibility/memory acceptance.

**Original acceptance target:** every layer has exactly one ID, visibility/order state and provenance/rights explanation. Reordering or removing a layer cannot delete source evidence. Layer errors are isolated, unavailable layers stay understandable, and style reload/persistence preserves state without duplicate source insertion or orphaned custom layers.

**Evidence:** [evidence](../../docs/qualification/layer-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M14 — Integrate availability-safe time controls

**Recorded status:** partial — open.

**Work performed:** Explicit whole-second/millisecond availability events, saved-view v4, exact same-hour record selector, anchored bounded hourly playback, coalesced/cancelled requests and committed-versus-requested labels pass CPU contract and actual Chromium checks. Rights revocation removes time metadata and the slider. Access loss now clears former view/status/time counts and fences late callbacks; a fresh authorized projection restores exactly one working slider. Actual fail-first/corrected CPU browser observations cover delayed saved-view replies and restored navigation.

**Remaining work / carry-forward:** Role-qualified independent effective interval and current-retained UI; complete revision catalog/unknown-precision matrix, linked native panels and named accessibility/hardware acceptance.

**Original acceptance target:** keyboard entry can perform every time selection without dragging. A later amendment/model/calibration cannot leak into an earlier cutoff; paused playback remains stable. Unknown time is not sorted as epoch zero. Scrubbing cancels/deprioritizes superseded requests and never creates new analytical execution merely to render a saved result.

**Evidence:** [evidence](../../docs/qualification/access-loss-status/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M15 — Integrate explicit two-state comparison

**Recorded status:** partial — open.

**Work performed:** Two pinned source projections have exact-support difference and swipe views.

**Remaining work / carry-forward:** Independent state/camera locks, imagery comparability/masks and complete resource teardown.

**Original acceptance target:** visual alignment never asserts scientific comparability. Changed sensor, CRS, resolution, masks or availability generates a warning/refusal as appropriate. Swipe is not the only way to inspect differences. Closing comparison releases duplicate resources and leaves the original saved view unchanged.

**Evidence:** [evidence](../../apps/map-workbench/investigation.ts). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M16 — Integrate revisioned geometry annotations

**Recorded status:** partial — open.

**Work performed:** Bounded v2 Point/LineString/single-ring Polygon drafts, explicit Save/Cancel/revert and exact history; legacy v1 hashes retained. Host-bound evidence/view, current access and staged commit guards, cross-process conflict lock and corruption/fork refusal. Pinned GeoEditor/Geoman integration with frozen-source CPU browser/lifecycle, all nine local stages and offline reconstruction; exact evidence in geometry-continuation/verification.json.

**Remaining work / carry-forward:** Complete remaining linked-native workflows, production actor/role qualification, genuine product decisions and named physical-host/assistive-technology observations with M15/M06/M07 dependencies.

**Original acceptance target:** unsaved edits are visibly drafts; cancel does not mutate prior revisions. Concurrent edits surface a conflict. No geometry edit changes source observations, inventory, official route restrictions or Ledger admission. A measurement tool reports its method/units/limitations and cannot claim surveyed accuracy merely because the line is drawn on imagery.

**Evidence:** [evidence](../../docs/qualification/geometry-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M17 — Bind NCP jobs and retained results

**Recorded status:** partial — open.

**Work performed:** Owner-only bounded Point jobs now retain original non-successful native outcomes and separately typed replay outcome lineage, preserving native identities, clocks and bytes with an explicit null result. Actual native Ledger/NCP cancellation tests cover partial retry, restart and revocation; successful-retention vectors remain unchanged. No browser submission is enabled. A separate owner-only Point diagnostics profile now retains actual failed WorkerHost receipts and original binary/empty stdout/stderr through original native refusal bindings. Eight maximum attempts, shared process ownership, complete stream verification, native Ledger partial retry, restart and revocation pass; no browser submission is enabled. Explicit owner-only diagnostic replay now verifies a completed canonical original and retains separately typed successful/non-successful lineage. Actual native/Ledger partial admission, read-only restart, cancellation, revocation and maximum replay bounds pass.

**Remaining work / carry-forward:** Qualify broader scientific/worker failure and replay profiles, production roles/quotas and genuine/native/physical/named AT acceptance. Unbound or unavailable capture remains explicit.

**Original acceptance target:** a view reopen never executes; explicit replay creates a new occurrence. Duplicate transport retries do not create duplicate jobs; cancellation races preserve the actual final outcome and partial artifacts. A cancelled worker cannot later publish an apparently current successful map layer. UI selection tokens cannot authorize job submission.

**Evidence:** [evidence](../../docs/qualification/native-diagnostic-replay/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M18 — Reuse the bounded RustGIS/GeoLibre worker route

**Recorded status:** partial — open.

**Work performed:** Reused the existing bounded RustGIS route for retained Point and Gray8 TIFF preparation/inspection, with original NCP/Ledger identities, cancellation and separately retained outcomes. Selected geometry/intersection profiles and source-byte/range delivery exist. This is not general raster, lidar, datum-transform or genuine-source qualification.

**Remaining work / carry-forward:** Complete full failed-worker diagnostics, broader scientific/replay profiles, production roles/quotas and genuine/native/physical/named AT acceptance.

**Original acceptance target:** decompression, point-cloud preparation, raster reads and expensive geometry stay off browser main/render-critical and Bevy render threads. Enforced limits prove no accidental whole-dataset `load_all`; queued work is cancellable and backpressured. No RustGIS assistant/session/plugins/tool-install authority or duplicate canonical storage is imported.

**Evidence:** [evidence](../../docs/qualification/native-outcomes/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M19 — Build bounded asset delivery and retention boundaries

**Recorded status:** partial — open.

**Work performed:** Original Point/Gray8 transport now has exact owner-configured opaque choices and bounded internal source metadata/text inspection. Current source/view status, fixed expiry, post-hash authorization, cancellation and session/access clearing pass actual Ledger/NCP HTTP and CPU Chromium checks. TIFF is metadata-only; original identities and clocks persist.

**Remaining work / carry-forward:** Qualify rendered asset layers, broader media/decompression and genuine-source/production/hardware/AT criteria. Native accepted-attempt, asynchronous lifecycle and outcome retention are implemented at their bounded scope in docs/qualification/native-outcomes/report.md. Internal inspection grants no export permission; five-second status polling is not instantaneous revocation delivery.

**Original acceptance target:** oversized/decompression-bomb inputs, unsupported ranges, MIME mismatch and hostile redirects fail safely; cross-session handle access is denied. Revocation/expiry removes access without erasing prior lawful evidence records. Cache eviction does not destroy authoritative retained assets, and cache hits never refresh original observation/availability time.

**Evidence:** [evidence](../../docs/qualification/retained-source-ui/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M20 — Add Planetary Computer/STAC discovery and preview

**Recorded status:** partial — open.

**Work performed:** Retained STAC metadata inspector exists; provider plugin disabled.

**Remaining work / carry-forward:** Qualified bounded provider discovery/preview and asset resolver; source rights required.

**Original acceptance target:** discovery, preview, capture, retention and admission are distinct states. A successfully rendered tile is not a Ledger-admitted observation. Search bounds/rate/cancellation apply; expired links return a meaningful refresh/unavailable outcome without silently changing saved evidence. Catalog timestamps do not become WLS availability clocks by assertion.

**Evidence:** [evidence](../../docs/framemapper-runtime.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M21 — Join discovery to the existing evidence chain

**Recorded status:** partial — open.

**Work performed:** Generic actual Intake/Ledger/NCP projection path exists.

**Remaining work / carry-forward:** Complete selected genuine STAC discovery-to-capture/admission/derivation flow.

**Original acceptance target:** only Ledger readback with actual retained references permits an admitted label. Missing authority service, inaccessible source or incomplete retention blocks that claim, not merely a test step. No browser upload or plugin callback bypasses intake/admission. Genuine fixture provenance is recorded; synthetic fixtures cannot satisfy this integration gate.

**Evidence:** [evidence](../../tests/persistent-pipeline.test.mjs). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M22 — Qualify the base lidar path

**Recorded status:** not enabled — no enabled-feature acceptance.

**Work performed:** Lidar plugin excluded from activated runtime.

**Remaining work / carry-forward:** Bounded format/decoder/LOD/metadata pipeline, genuine usable asset and resource/frame tests.

**Original acceptance target:** incomplete metadata blocks unsupported measurement/overlay claims. Unknown vertical datum is conspicuous; metres and feet cannot silently mix. Test real bounded fixtures, malformed headers, excessive declared counts, precision at large coordinates and unsupported formats. If the plugin cannot stream within limits, preprocess through a qualified worker or refuse; do not claim out-of-core behavior from visual thinning.

**Evidence:** [evidence](../../docs/map-workbench/runtime-selection.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M23 — Add NOAA discovery as an adapter

**Recorded status:** not enabled — no enabled-feature acceptance.

**Work performed:** NOAA plugin excluded; missing original industrial captures remain explicit.

**Remaining work / carry-forward:** NOAA normalization and representative source-qualified lidar fixture using shared loader.

**Original acceptance target:** one representative genuine, legally usable NOAA fixture opens with exact metadata and visible source lineage; unavailable coverage and source errors remain explicit. Existing missing industrial captures are not fabricated or substituted by an unrelated NOAA sample. No second point-cloud rendering/state/credential system is created.

**Evidence:** [evidence](../../docs/map-workbench/status.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M24 — Add USGS discovery as an adapter

**Recorded status:** not enabled — no enabled-feature acceptance.

**Work performed:** USGS plugin excluded.

**Remaining work / carry-forward:** USGS points versus elevation normalization, qualified genuine fixture and datum comparison.

**Original acceptance target:** one genuine bounded USGS fixture proves the adapter while retaining source identity; holes and unsupported downloads remain visible. Cross-source elevation differences are not labeled physical change without comparability evidence. Reuse the same loading, cancellation, attribution and memory budget rather than stacking independent caches.

**Evidence:** [evidence](../../docs/map-workbench/status.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M25 — Specify and optionally qualify Earth Engine access

**Recorded status:** not enabled — no enabled-feature acceptance.

**Work performed:** Earth Engine disabled; no account, project or token access activated.

**Remaining work / carry-forward:** Full exclusion tests and documented service profile; enabled qualification needs explicit project/access scope.

**Original acceptance target:** no automatic account/project creation, credential discovery, pasted secrets, persistent grant or surprise billing. If access is absent, exclusion tests pass and the feature remains not enabled. Enabled tests prove expired/revoked auth, wrong project, quota exhaustion, cancellation and actual result retention; frontend tokens cannot authorize broader work. Numerical/spectral output does not become physical corroboration without T28–T35/F applicability checks.

**Evidence:** [evidence](../../docs/map-workbench/runtime-selection.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M26 — Gate splat and street-view context

**Recorded status:** not enabled — no enabled-feature acceptance.

**Work performed:** Splat and street-view imports/providers disabled.

**Remaining work / carry-forward:** Separate explicit feature/exclusion profiles, qualified assets and hardware if enabling.

**Original acceptance target:** disabled modules do not load code, start network requests or allocate GPU resources. Enabled modules pass source/frame/resource/teardown tests. A splat is not a measured solid model; street imagery does not prove current facility activity, ownership or inventory. No imagery scraping, unsolicited third-party contact or external publication is enabled by this task.

**Evidence:** [evidence](../../docs/map-workbench/runtime-selection.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M27 — Build private narrative and saved investigations

**Recorded status:** partial — open.

**Work performed:** Implemented private ordered narratives, notes, exact saved projections/comparisons, geometry revision history and explicit step updates. Saved scientific receipts, original domain graph selections and exact review time are also supported by later frozen checkpoints. Storymaps import and external publishing remain disabled.

**Remaining work / carry-forward:** Complete rights-aware media, native interactions and all optional narrative/reference qualification. Storymaps and external publication remain disabled.

**Original acceptance target:** narrative transitions do not backdate information or rerun jobs. Missing/expired assets show limitations rather than replacing the story with fresh tiles. Save/load migrates semantic state, not transient feature/ECS handles. Storytelling never upgrades candidate geometry, imagery context or uncertain claims into admitted facts.

**Evidence:** [evidence](../../docs/qualification/layer-continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M28 — Complete three hands-on investigation flows

**Recorded status:** partial — open.

**Work performed:** CPU browser walkthroughs cover three synthetic products, reads/packets and private save/restore.

**Remaining work / carry-forward:** Three genuine source-to-product acceptance walkthroughs plus all selected discovery/job flows.

**Original acceptance target:** each core product reaches its retained evidence/dossier and explains missingness, rights and provenance. Public-data workflows remain useful when physical calibration, lidar, Earth Engine, splat or street view is unavailable. Missing genuine inputs prevent genuine-source acceptance; offline contract success is recorded separately. No flow sends a bid, contacts a carrier or shares a report.

**Evidence:** [evidence](../../docs/qualification/continuation/browser-retrieval.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M29 — Qualify accessibility and host interaction

**Recorded status:** partial — open.

**Work performed:** Structured tables, keyboard disclosure/input and reduced-motion CPU browser tested.

**Remaining work / carry-forward:** Named assistive technology, native focus/shortcut/touch matrix and every non-drag alternative.

**Original acceptance target:** no task requires hover, dragging, color, animation or WebGL alone. Time input, layer order, comparisons and geometry values have non-drag alternatives. A web overlay cannot steal native shortcuts or leak a click into Bevy. Document actual assistive-technology limitations and an operable alternative; library accessibility claims do not count as observed passes.

**Evidence:** [evidence](../../docs/qualification/closeout/browser-walkthrough.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M30 — Run contract, security and integration qualification

**Recorded status:** partial — open.

**Work performed:** Local contract/security/native/read integration checks exist; source-bound reports retained.

**Remaining work / carry-forward:** Complete underlying full matrix including genuine inputs, lifecycle and supported hosts.

**Original acceptance target:** missing files, fixtures, authority services, tokens or tests yield blocked/not-run, never vacuous success. Both positive and adversarial genuine-source cases have meaningful assertions. Snapshot screenshots, when actually generated, record renderer/configuration and cannot substitute for semantic evidence; this planning document supplies none. No external CI upload or report is automatic.

**Evidence:** [evidence](../../docs/qualification/current/checks.json). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M31 — Measure bounded performance and recovery

**Recorded status:** partial — open.

**Work performed:** Bounded kernel/resource and local recovery tests retained.

**Remaining work / carry-forward:** Measured end-to-end UI/asset load, crash/restart and approved physical-host matrix.

**Original acceptance target:** never report proposed targets as measured performance. On the diagnostic laptop, GPU qualification is blocked at **80°C or above, including equality**, or when telemetry is missing/unreliable; fail closed and do not change thermal/driver policy. Endurance/heavy work needs separate approval. Out-of-budget enabled features are tuned, reduced or disabled with an explicit product impact, not hidden by smaller undocumented fixtures.

**Evidence:** [evidence](../../docs/qualification/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

### M32 — Deliver private release and rollback handover

**Recorded status:** partial — open.

**Work performed:** Private checkpoints, source package and rollback/NO-GO handovers retained.

**Remaining work / carry-forward:** Close prerequisite acceptance and approved portable/private release matrix.

**Original acceptance target:** rollback disables the web workbench/individual plugin and restores the prior private build without deleting Ledger history or rewriting native hashes. Saved older investigations still reopen read-only under their declared schema policy. No public repository, deployment, external recipient or new credential is implied by private handover. C++/Julia remain disabled and R absent. Another operator can reproduce the evidence and understand limitations without assuming unfinished base tasks have passed.

**Evidence:** [evidence](../../docs/qualification/continuation/report.md). **Order:** [M requirements](../../docs/map-workbench/work-order.md).

## 9. All D1 design review sections — 32 open units

D1 IDs below are document-local review-unit labels, not original T/F/M task IDs. Every section remains open at whole-section acceptance despite bounded implemented subsets. The section link points to the exact source heading/line; current implementation details are also in the bounded implementation-status history. The eleven implemented AST tags are ResolveEntity, Filter, Lexical, Semantic, Expand, TemporalJoin, SpatialFilter, Aggregate, Fuse, SelectEvidence and AssemblePacket. Their existence does not close every operator profile or the full design.

### D1-01 — A. Python call layer, Rust engine, language-independent data

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Python workflow/call adapters and a Rust retrieval core exist with versioned envelopes.

**Remaining acceptance:** Complete all applicable transport/binary-artifact/resource profiles and prove ownership separation on the selected production target.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#a-python-call-layer-rust-engine-language-independent-data) (source line 9); [implementation history](../../docs/data-system/implementation-status.md).

### D1-02 — B. Normative retrieval wire contract

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Strict bounded retrieval request/result profiles and cross-language vectors exist.

**Remaining acceptance:** Reconcile the entire normative wire contract, negotiated profiles, conditional fields and every unsupported-mode disposition.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#b-normative-retrieval-wire-contract) (source line 26); [implementation history](../../docs/data-system/implementation-status.md).

### D1-03 — B1. Request: `wls.retrieval-request.v1`

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Text and bounded typed-plan requests, exact scopes and server budgets are implemented in selected profiles.

**Remaining acceptance:** Qualify all required temporal/spatial/model/branch/page combinations and server-resolved production principal/entitlements.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#b1-request-wlsretrieval-requestv1) (source line 30); [implementation history](../../docs/data-system/implementation-status.md).

### D1-04 — B2. Result: `wls.retrieval-result.v1`

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Typed status/disposition, manifests, artifacts, omissions and guarded page delivery exist.

**Remaining acceptance:** Complete branch-status/exposure/budget/coverage semantics for every required output and refusal, including independently measured budgets.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#b2-result-wlsretrieval-resultv1) (source line 53); [implementation history](../../docs/data-system/implementation-status.md).

### D1-05 — B3. Three identities that must not collapse

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Semantic projection, build/audit and fresh delivery/access identities are separated and tested in bounded paths.

**Remaining acceptance:** Qualify those identity and disclosure rules across production entitlement changes, all caches, models, pages and restart paths.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#b3-three-identities-that-must-not-collapse) (source line 78); [implementation history](../../docs/data-system/implementation-status.md).

### D1-06 — B4. Existing evidence-packet adapter

**Part:** Integration contract. **Status:** open.

**Implemented subset:** The terminal native packet adapter preserves native schema/bytes with exact source-locator mapping and sidecars.

**Remaining acceptance:** Complete every required mapping/omission/token-budget case and genuine rights-qualified packet/frontend workflows.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#b4-existing-evidence-packet-adapter) (source line 88); [implementation history](../../docs/data-system/implementation-status.md).

### D1-07 — C. End-to-end ownership and acceptance

**Part:** Integration contract. **Status:** open.

**Implemented subset:** Selected Intake/Ledger/NCP-to-query/browser/native integration paths run on CPU fixtures and some captured inputs.

**Remaining acceptance:** Demonstrate the complete genuine collection-to-decision chain and qualified release, without replacement authorities.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#c-end-to-end-ownership-and-acceptance) (source line 94); [implementation history](../../docs/data-system/implementation-status.md).

### D1-08 — 1. Architecture decisions

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** The modular Ledger/Intake/NCP/Rust/Python/Bevy topology and optional numerical boundary are implemented in bounded form.

**Remaining acceptance:** Close production, dependency, permission and backend decisions with actual target evidence.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#1-architecture-decisions) (source line 106); [implementation history](../../docs/data-system/implementation-status.md).

### D1-09 — 2. Runtime topology

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Local adapters, projection/query services, bounded workers and linked native/browser clients exist.

**Remaining acceptance:** Qualify production service lifetimes, scheduling/IPC, authentication, resources and deployment operations.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#2-runtime-topology) (source line 123); [implementation history](../../docs/data-system/implementation-status.md).

### D1-10 — 3. Three independent planes

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Evidence, disposable projections and interaction/execution state remain separately identified.

**Remaining acceptance:** Verify separation for every new model/index/caching/annotation/publication path and complete the production audit.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#3-three-independent-planes) (source line 136); [implementation history](../../docs/data-system/implementation-status.md).

### D1-11 — 4. End-to-end ingestion and index publication

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Immutable admitted input bindings, exact-scan index generations and atomic publication/restart checks exist.

**Remaining acceptance:** Complete genuine source ingestion, selected optimized/model indexes, revision/rights invalidation and production publication concurrency.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#4-end-to-end-ingestion-and-index-publication) (source line 146); [implementation history](../../docs/data-system/implementation-status.md).

### D1-12 — 5. Query execution contract

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Bounded typed reads, eligibility checks, retained outcomes, page delivery and packet assembly exist.

**Remaining acceptance:** Qualify the complete request lifecycle, required branch policies, model exposure and every temporal/spatial/output profile.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#5-query-execution-contract) (source line 158); [implementation history](../../docs/data-system/implementation-status.md).

### D1-13 — 6. Example investigation

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Authored materials, corridor and procurement investigations exercise the APIs and clients.

**Remaining acceptance:** Complete an authorized genuine example for each product and record human decision/evidence review.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#6-example-investigation) (source line 178); [implementation history](../../docs/data-system/implementation-status.md).

### D1-14 — 7. Failure and recovery behavior

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Local owner-loss, cancellation, interrupted-publication, immutable retry and revocation recovery have retained tests.

**Remaining acceptance:** Finish every governing failure disposition and actual storage/service backup, crash, restart and recovery scenario.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#7-failure-and-recovery-behavior) (source line 186); [implementation history](../../docs/data-system/implementation-status.md).

### D1-15 — 8. Qualification and phased activation

**Part:** Part I. Architecture and lifecycle. **Status:** open.

**Implemented subset:** Local qualification stages, offline source reconstruction and bounded evaluation tooling exist.

**Remaining acceptance:** Run independent CI, genuine benchmark/product tests and explicit staged activation/rollback decisions.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#8-qualification-and-phased-activation) (source line 203); [implementation history](../../docs/data-system/implementation-status.md).

### D1-16 — 1. Authority and storage decision

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Ledger remains canonical; retained originals and disposable retrieval/index data have distinct ownership.

**Remaining acceptance:** Qualify production PostgreSQL/PostGIS, object/artifact retention, migrations, backup and recovery guarantees.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#1-authority-and-storage-decision) (source line 223); [implementation history](../../docs/data-system/implementation-status.md).

### D1-17 — 2. Identity and native compatibility

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Native provider IDs, serializer bytes/digests and envelope/occurrence/result identities are retained.

**Remaining acceptance:** Close complete migration compatibility for all required families and approved package distributions.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#2-identity-and-native-compatibility) (source line 231); [implementation history](../../docs/data-system/implementation-status.md).

### D1-18 — 3. Concrete logical schema

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Versioned evidence/measurement/relationship/query schemas and local persistence mappings exist.

**Remaining acceptance:** Complete the required logical schema and production constraints, exact support spans, relationships and genuine review workflows.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#3-concrete-logical-schema) (source line 248); [implementation history](../../docs/data-system/implementation-status.md).

### D1-19 — 4. Time: two axes, multiple evidence clocks

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Availability is distinct from event/publication/effective time; selected world-validity and review-time profiles exist.

**Remaining acceptance:** Complete uncertain/possible interval and current-retained semantics, precision/unknown cases and all linked client workflows.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#4-time-two-axes-multiple-evidence-clocks) (source line 287); [implementation history](../../docs/data-system/implementation-status.md).

### D1-20 — 5. Rights, ACL and purpose are separate gates

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Independent action, source, purpose, historical/current and delivery-horizon checks exist in bounded adapters.

**Remaining acceptance:** Qualify actual source terms/reviewer decisions and production principal/entitlement, model-use and redistribution matrices.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#5-rights-acl-and-purpose-are-separate-gates) (source line 302); [implementation history](../../docs/data-system/implementation-status.md).

### D1-21 — 6. Reproducible snapshots and indexing

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Manifest-bound snapshots, exact-scan index identity and guarded cache/page reopening are implemented.

**Remaining acceptance:** Qualify production/large-scale and selected model/index lifecycle, full reproducibility and publication/invalidation guarantees.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#6-reproducible-snapshots-and-indexing) (source line 310); [implementation history](../../docs/data-system/implementation-status.md).

### D1-22 — Deterministic bounded manifest profile

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Deterministic bounded input/source/runtime manifests and private source archive verification exist.

**Remaining acceptance:** Complete every required manifest chunk/exposure/omission and binary-artifact profile against real input scale and production controls.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#deterministic-bounded-manifest-profile) (source line 316); [implementation history](../../docs/data-system/implementation-status.md).

### D1-23 — 7. Corrections, invalidation and retention

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** Corrections, explicit predecessors, reverse-dependent permission fences and scoped versioned history exist.

**Remaining acceptance:** Complete all correction, retraction, expiry, retention/deletion, model/index invalidation and rights-change propagation cases.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#7-corrections-invalidation-and-retention) (source line 355); [implementation history](../../docs/data-system/implementation-status.md).

### D1-24 — 8. Contract acceptance tests

**Part:** Part II. Data structures, contracts and persistence. **Status:** open.

**Implemented subset:** TS/Python/Rust strict wire, numerical and adversarial contract tests exist.

**Remaining acceptance:** Map and execute every normative acceptance case, including full native migrations and supported-target behavior.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#8-contract-acceptance-tests) (source line 365); [implementation history](../../docs/data-system/implementation-status.md).

### D1-25 — 1. Graph representations and identity

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** Rust typed graph/adjacency snapshots preserve canonical references and selected parallel evidence.

**Remaining acceptance:** Qualify all required domain relationships, graph projections/identity mappings and genuine review provenance at accepted scale.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#1-graph-representations-and-identity) (source line 379); [implementation history](../../docs/data-system/implementation-status.md).

### D1-26 — 2. Eligibility is before every learned or graph feature

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** Eligibility runs before bounded lexical/graph/retained-science features; time/purpose/rights fences are tested.

**Remaining acceptance:** Qualify every learned/spatial/temporal branch and prevent exposure, cache, error or coverage leakage under the full policy matrix.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#2-eligibility-is-before-every-learned-or-graph-feature) (source line 389); [implementation history](../../docs/data-system/implementation-status.md).

### D1-27 — 3. Typed bounded query plans

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** All eleven named AST tags have bounded backend implementations; clients use host-authored templates.

**Remaining acceptance:** Complete all specified operator profiles, argument families, full client workflows and cross-operator production acceptance.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#3-typed-bounded-query-plans) (source line 397); [implementation history](../../docs/data-system/implementation-status.md).

### D1-28 — 4. Traversal and nested structures

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** Bounded graph expansion/path inspection, depth/cycle checks, exact evidence references and partial-coverage markers exist.

**Remaining acceptance:** Qualify required nested/temporal traversal families, full inference provenance and genuine/large-graph resource behavior.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#4-traversal-and-nested-structures) (source line 405); [implementation history](../../docs/data-system/implementation-status.md).

### D1-29 — 5. Exact hybrid ranking baseline

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** Exact lexical/graph fusion and retained-vector semantic profiles exist, with a strict offline evaluation harness.

**Remaining acceptance:** Qualify model generation/use, independent source treatment and the genuine matched-baseline 120-question ranking benchmark.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#5-exact-hybrid-ranking-baseline) (source line 417); [implementation history](../../docs/data-system/implementation-status.md).

### D1-30 — 6. Optional sparse spectral branch

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** An optional bounded SciPy CPU reference and retained numerical/refusal tests exist; spectral retrieval remains disabled.

**Remaining acceptance:** Require independent residual/applicability, resource and actual retrieval-benefit evidence before selecting/enabling a backend; otherwise document exclusion.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#6-optional-sparse-spectral-branch) (source line 433); [implementation history](../../docs/data-system/implementation-status.md).

### D1-31 — 7. Invalidation, concurrency and complexity

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** Bounded queues/caches, immutable publication and selected invalidation/concurrency checks exist.

**Remaining acceptance:** Complete production/large-data complexity, cancellation/deadline/backpressure, current-policy and model/index invalidation measurements.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#7-invalidation-concurrency-and-complexity) (source line 445); [implementation history](../../docs/data-system/implementation-status.md).

### D1-32 — 8. Qualification plan and stopping gates

**Part:** Part III. Graph, retrieval and numerical algorithms. **Status:** open.

**Implemented subset:** The evaluator enforces grouped splits, matched inputs/budgets and explicit unknown judgments.

**Remaining acceptance:** Supply independent genuine judgments/baselines; execute benefit, resource, product and release stopping gates with actual receipts.

**Source:** [D1 requirement](../../docs/data-system/design-inputs/WLS-Data-System-Design-D1.md#8-qualification-plan-and-stopping-gates) (source line 455); [implementation history](../../docs/data-system/implementation-status.md).

## 10. Required inputs, responsible roles and what can continue

| Input / decision | Affected work | Responsible role | Work that can proceed before it arrives |
|---|---|---|---|
| Approved TRADEWIND material/grade/classification and decision question | R01; T03/T14/T20/T22; F04 | Product owner and material/domain reviewer; implementation owns the configurable profile and tests. | Build the explicit polyethylene profile and candidate mappings without fabricating approval or rewriting polypropylene history. |
| Source-specific terms/action/ACL/purpose decisions and authorized 511 access | R03/R08; T09/T10/T19–T24; M19–M21/M28 | Source rights/reviewer authority and authorized operator. | Research public terms, implement candidate normalization, retain failed access, complete synthetic/adversarial tests and exact evidence links. |
| Ledger/SCOUT permission clarification, selected upstream notices and owner WLS licence | R02; T02/T43; M03/M32 | Rights holder/licensing owner; implementer supplies exact inventory. | Correct inventory and packaging exclusions; keep unknown distribution permission blocked. |
| Original Globe industrial retained captures and qualified datum/geometry evidence | T08/T25–T27; M23/M24 where applicable | Source/capture owner and geospatial reviewer. | Complete independent frame/geometry refusal tests; do not fabricate the missing capture or infer NAVD88-to-ellipsoidal transforms. |
| Licensed comparable imagery, preparation/masks, selected offline model/weights/environment and independent grouped labels | T28–T31/T35; relevant M asset flows | Data/model rights owner and independent evaluator. | Complete contracts, non-learned-baseline regressions, bounded hosting, no-download exclusions and preparation lineage. The baseline does not satisfy GeoAI. |
| Genuine independent 120-question judgments, held-out groups and matched baseline runs | R09; T34/T45; D1 | Independent domain adjudicators/evaluator. | Complete evaluator tooling, query profiles, budgets and benchmark packaging without inventing judgments. |
| Approved runner, production storage/auth target, backup/restore and operator ownership | R04/R10/R12; T11/T39/T42/T43/T48 | Repository/operations owner; implementer supplies reviewable configuration and checks. | Prepare configuration and run available private local/offline checks. Do not claim a runner or production pass without actual execution. |
| Named supported hardware and assistive-technology observations | R11; T38/T41/T45; M29–M31 | Authorized tester and independent accessibility reviewer where required. | Finish structured/keyboard alternatives and software-rendered regressions; preserve physical-host and AT gates. |

Missing inputs block only the corresponding acceptance, not unrelated engineering. Do not use “owner input missing” to explain unfinished code, CI preparation, product configuration, evidence reconciliation or documentation that can already be completed.

## 11. Completion sequence and definition of done

1. **Preserve and reconcile:** retain the current uncommitted draft, identify exact remote heads, correct the pilot profile and licensing/source/CI/governance records. Keep routine locks out of the delivery signal. Do not reset the repository or silently merge unfinished source.
2. **Close product prerequisites:** qualify the selected source/action/entity/classification/route mappings. Finish source/attachment adapters and the common native/browser workflow needed for all three dossiers. Complete or explicitly exclude the shared-time draft with actual failure correction and tests.
3. **Deliver genuine product slices:** material-to-region/entity/corridor dossier, full direction-aware corridor investigation, and original-language procurement amendment chain. Record complete, partial, refused and unavailable cases honestly, with exact source clocks, support and changed versions.
4. **Complete D1 and applicable science:** close the remaining temporal/spatial/model/index/packet and cross-instrument profiles. Run independent grouped retrieval and product decision evaluation. Keep optional numerical/provider branches disabled when benefit, rights or applicability is unqualified.
5. **Qualify the release target:** execute independent CI, selected production authentication/storage/recovery/security, supported-host performance and named accessibility matrices. Complete installable packaging and rollback with correct notices and source-data permissions.
6. **Hand over and decide:** reconcile all 104 tasks and all 32 D1 review units against their original criteria; retain any approved not-applicable/not-enabled decision separately. Deliver exact code/package identities, run receipts, remaining limitations, operation/ownership instructions and a justified release decision.

For each closure, record the task ID, scoped requirement, exact commit and frozen input/runtime identities, commands actually executed, environment, observed result, evidence location, reviewer where applicable, residual limitations and next action. Failed development attempts remain failed; an earlier passing source cannot qualify newer code. Do not rerun the entire qualification matrix after a documentation-only edit unless a concrete dependency requires it.

The project is complete only when the three genuine investigations and all required shared contracts, native/browser interactions, source permissions, scientific boundaries, security/recovery, CI/packaging, evaluation and handover criteria have actual evidence. Optional disabled features need explicit accepted exclusions, not fabricated enabled passes. A working fixture harness, a clean Git merge, a source archive or a large test count alone cannot satisfy that definition.

## 12. Traceability and use of this document

This document was compiled from the pushed merge baseline and the owning ledgers; the unfinished-draft section is a separate observation of the original local checkout. Original task titles and acceptance/delivery boundaries are retained. Concise performed-work summaries replace repetitive historical continuation prose without changing the owning statuses. The remediation packages add explicit audit-derived completion work without claiming it has run or changing the task denominator.

No implementation, CI execution, production deployment, source-rights decision, licensing grant, author-history rewrite or branch-protection change is performed merely by creating this work order. The document and CSV are the deliverables of this request. Coverage validation accounts for every T/F/M ID exactly once and all 32 D1 units, reconciles the 136 CSV rows with those entries, and verifies the linked local reference files. This document-only validation does not rerun or qualify application code.
