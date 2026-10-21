# WLS MapLibre Workbench: Middle-Out Integration Work Order

The [commercial R01–R12 execution ledger](../commercial-execution-packages.md) refits every package’s scope, dependencies, deliverables and acceptance tests. Execute in that order; retain every unresolved obligation and original task. Independent preparation is not ordered acceptance.

## Current refit direction — 21 October 2026

Read [the owner decision](../adr/20261021-canonical-data-vendor.md), [full-system mapping](../vendor-refit.md) and [startup guidance](../../AGENTS.md). All M01–M32, all shared/partage references and both clients remain in scope. Refit the map, graph, chart, timeline, table, evidence, model, accessibility, annotation, narrative and saved-replay functions as consumption and review surfaces for the maintained canonical data product. The workbench is not the commercial scope boundary. Keep the selected mounted controls and excluded/disabled reference decisions distinct; omission is not authorized. The original planning/attachment statements below remain historical checkpoints and do not erase subsequent implemented functions or open obligations.

Prepared 18 October 2026. **Status: draft planning deliverable; no implementation authorized or performed by this order.**

Target: https://github.com/notationsystems/World-Logistics-System — private repository ID **1424870323**. Planning baseline supplied by the current read-only repository review: implementation commit `04f0a13339a64ae52ea167f6266eb704c94218b4`, pushed 18 October 2026 at 7:11 p.m. EDT. A subsequent read-only check found main at `16ab2b3865331a2181c861f90a531a770bba0522`, a README-title-only change at 7:42 p.m. EDT; the source anchors below intentionally remain pinned to the implementation revision. Verify identity, privacy, revision and working-tree state again before any future write. The older plural repository links in prior planning artifacts are historical; identity, rather than spelling alone, determines the destination.

## 1. Mandate and governing scope

Create an evidence-oriented MapLibre web workbench around the existing WLS contract boundary, then connect it outward to the Bevy dashboard and existing authority services. Build the middle out as useful vertical slices become available. Here, **partage** means selective reuse, portage and shared integration of reference components, not a verified package or an instruction to install a library of that name.

This is a comprehensive follow-up, not an alternative minimal map product. It supplements the governing `World-Logistics-Systems-Consolidated-Work-Order.md` (T01–T48) and `World-Logistics-Systems-Measurement-Time-Followup.md` (F01–F24). Neither is superseded. Retain their three core products: materials supply exposure, Ontario–Great Lakes corridor evidence and procurement revision intelligence. Optional map plugins must improve those workflows without replacing the evidence chain, scientific applicability gates or unfinished base work.

Initial stack remains **Bevy + Rust + Python + JavaScript/TypeScript**. Bevy remains the native application runtime. MapLibre plugins run in a separately qualified web surface; they are not native Bevy plugins and do not become compatible merely by sharing JSON. C++ and Julia remain disabled future extensions; R is not added. Retain the existing NET-then-four-Link-repositories priority unless the user changes it. This request does not change that priority; this order neither reorders the queue nor asserts those prerequisites are complete. Confirm the applicable queue/status at implementation scheduling without inventing the four repository names or their order.

The user will attach the 18 reference code packages. **None of those 18 attachments has been received or source-qualified for this order.** Repository names below establish intended scope, not API compatibility, licenses, current versions or observed functionality. Do not invent archive names, commit pins, hashes, test results, screenshots or an already-working integration. Reading an attachment does not authorize executing its scripts.

“Mount it” is interpreted here as planning the local integration and host route, not authorization to deploy. No repository mutation, install, uploaded-code execution, credential creation, account connection, source acquisition requiring permission, deployment, external communication or publication is authorized by drafting. Any sharing outside the user requires explicit approval of recipient and final content. Keep all resulting planning and future approved work private unless separately authorized. No automated reports, third-party telemetry, issue filing or CI notifications are implied.

## 2. Existing baseline versus proposed additions

The repository is **not empty**. The supplied current review establishes an offline, synthetic Bevy foundation, not completion of the whole T/F programme or production authority integration. Historical empty-repository statements and the old no-branches paragraph in `docs/architecture.md` are stale and must not be copied into the new baseline.

Current source anchors at the reviewed revision:

- [Bevy manifest](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/apps/bevy-dashboard/Cargo.toml): Bevy 0.17.2, bevy_egui 0.38.0, Rust 1.90/edition 2024. These are reviewed baseline pins, not a recommendation to upgrade or a plugin compatibility claim.
- [Query transport](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/services/query-api/server.mjs): existing GET-only loopback service at `127.0.0.1:8173`, including `/v1/projection` and `/v1/evidence?id=…`. It rejects any Origin header and cross-site fetch metadata. Do not weaken that boundary to make a browser demo work.
- [Query semantics](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/services/query-api/query.mjs): current-retained, system-available-as-of and valid-at-system-as-of modes; source-publication-as-of and WHAT_THE_SOURCE_KNEW remain refused.
- [Contract documentation](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/docs/contracts.md), `contracts/json-schema/` (11 reviewed schema files), [TypeScript codec](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/contracts/codec.ts), [Rust codec](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/apps/bevy-dashboard/src/codec.rs), and [Python codec](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/python/wls/codec.py): extend the existing versioned contracts and `wls-canonical-v1` policy. It is not JCS; preserve negative-zero and reserved NUL-prefix behavior and all existing identity/digest rules.
- [Globe compatibility adapter](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/adapters/globe-compat/view.ts) and [task ledger](https://github.com/notationsystems/World-Logistics-System/blob/04f0a13339a64ae52ea167f6266eb704c94218b4/docs/task-ledger.md): reuse semantic selection/view patterns and reconcile actual task evidence before assigning completion states.

All new paths and ports below are **proposals**, not claims about existing files or running services:

| Proposed addition | Responsibility and boundary |
|---|---|
| `apps/map-workbench/` | MapLibre web shell, plugin adapters, accessible table alternatives and UI-only state |
| `services/map-browser-bff/` | Same-origin browser backend-for-frontend (BFF), bounded projection/asset transport, explicit session and command authorization |
| `contracts/map-workbench/` | Additive schema/version definitions and Rust/TS conformance vectors; use existing codec rather than inventing canonicalization |
| `adapters/maplibre/` | Narrow, individually enableable wrappers for approved reference APIs |
| `adapters/geolibre/` | Optional worker-oriented bridge if inspection confirms a useful GeoLibre-compatible path; not a second geospatial engine or authority |
| `tests/map-workbench/`, `fixtures/map-workbench/` | Contract, browser, IPC, lifecycle and retained-source evidence tests, clearly separated by fixture type |
| `docs/map-workbench/` | ADRs, reference manifest, rights/license register, host selection, runbooks and qualification evidence |

Candidate development address: BFF and static web UI on one loopback origin, `http://127.0.0.1:8174`; existing `8173` remains unchanged. Check availability and reserve/configure explicitly during implementation. This is not a request to bind a port or expose a server now. Prefer OS-assigned/validated configuration where collisions arise; do not silently bind all interfaces. Remote deployment requires a separate transport/authentication decision and authorization.

Companion intake file: `WLS-MapLibre-Reference-Intake-Manifest.json`, with matching MREF IDs and explicitly unfilled archive/revision fields.

## 3. Reference inventory: all 18 inputs

Every row has status **ATTACHMENT NOT YET PROVIDED; version, archive SHA-256, license and source API pending inspection**. The intended roles are planning hypotheses to qualify, not statements that the source supports every named WLS requirement. No floating branch becomes a release pin.

| ID | Exact repository | Intended role and reuse boundary | Sequence |
|---|---|---|---|
| MREF-01 | https://github.com/opengeos/maplibre-gl-components | Select reusable controls/components that fit one WLS shell; reject competing state stores and duplicate toolbar ownership | M12 |
| MREF-02 | https://github.com/opengeos/maplibre-gl-earth-engine | Optional Earth Engine discovery/preview/job UI behind approved project/authentication and allowlisted operations; unrestricted script execution off | M25 |
| MREF-03 | https://github.com/opengeos/maplibre-gl-extend | Inspect extension/helpers for narrow API reuse; avoid duplicating components or HTML-widget behavior | M12 |
| MREF-04 | https://github.com/opengeos/maplibre-gl-geo-editor | Draft geometry and revisioned user annotations; never direct canonical source edits or evidence admission | M16 |
| MREF-05 | https://github.com/opengeos/maplibre-gl-html-widget | Optional constrained UI composition; untrusted HTML/scripts cannot become a plugin or privileged bridge | M12 |
| MREF-06 | https://github.com/opengeos/maplibre-gl-layer-control | Candidate primary simple layer controller; compare against manager and select a single authority | M13 |
| MREF-07 | https://github.com/opengeos/maplibre-gl-layer-manager | Candidate richer layer controller; do not mount independently beside another canonical layer UI | M13 |
| MREF-08 | https://github.com/opengeos/maplibre-gl-lidar | Base point-cloud display integration with bounded loading, precision, CRS and resource policy | M22 |
| MREF-09 | https://github.com/opengeos/maplibre-gl-noaa-lidar | NOAA-specific discovery/metadata adapter over the base lidar path, not a separate loader/state system | M23 |
| MREF-10 | https://github.com/opengeos/maplibre-gl-planetary-computer | Planetary Computer/STAC discovery and scoped preview, separate from retained/admitted Ledger evidence | M20 |
| MREF-11 | https://github.com/opengeos/maplibre-gl-plugin-template | Development scaffolding and lifecycle-test reference only; exclude template app from production runtime | M03/M11 |
| MREF-12 | https://github.com/opengeos/maplibre-gl-splat | Later, disabled-by-default splat/scene preview; explicit frame, asset license and GPU/memory qualification | M26 |
| MREF-13 | https://github.com/opengeos/maplibre-gl-storymaps | Later, disabled-by-default saved investigative narrative over pinned evidence; no external publishing | M27 |
| MREF-14 | https://github.com/opengeos/maplibre-gl-streetview | Later, disabled-by-default street imagery context; source rights/date/coverage and privacy limits | M26 |
| MREF-15 | https://github.com/opengeos/maplibre-gl-swipe | Before/after comparison with separately pinned temporal states, source vintages and comparability warnings | M15 |
| MREF-16 | https://github.com/opengeos/maplibre-gl-time-slider | Shared temporal interaction adapter with distinct observed/effective/available clocks, no invented time semantics | M14 |
| MREF-17 | https://github.com/opengeos/maplibre-gl-typescript-examples | Development examples and narrow test ideas only; never inherit demo tokens, remote loaders or publication defaults | M03/M11 |
| MREF-18 | https://github.com/opengeos/maplibre-gl-usgs-lidar | USGS-specific discovery/metadata adapter over the same bounded lidar contract | M24 |

The later input manifest must record for every row: received filename and bytes, archive hash, embedded metadata separately from verified Git revision, reviewed file paths and hashes, license/NOTICE and dependencies/assets/data rights, install/build hooks, supported MapLibre/Node/browser APIs, network/auth behavior, selected exports, excluded exports, target adapter, test mapping and unresolved gates. Missing source blocks that reference's implementation qualification, not drafting the common contract.

## 4. Middle-out architecture and contracts

### Authority and execution chain

`Bevy ↔ versioned semantic view protocol ↔ web workbench/BFF → existing query projections`

`explicit authorized operation → existing NCP → bounded Rust/Python/TS worker → retained result/asset handles → existing Ledger/admission → query projection`

Ledger remains canonical evidence/admission authority. Data Intake remains acquisition authority; NCP owns registered job occurrences. Browser caches, MapLibre sources, STAC result lists, layer registries and annotations are not a parallel canonical database. Local storage may contain disposable UI preferences and appropriately scoped cached projections, never the only copy of an admitted fact or a hidden credential store. A preview can be useful while unadmitted, but must remain visibly unadmitted and cannot enter an evidence dossier as a proven assertion.

Build one semantic slice first: retained projection → map selection → Bevy/table/inspector agreement → exact evidence. Extend that boundary before adding more sources or plugins. Do not build 18 independent mini-apps and attempt to reconcile their IDs, clocks and state afterward.

### Shared Rust/TypeScript boundary

Additive schemas must carry:

- Envelope/schema version; request/correlation ID; generation; session scope; projection/release revision; source mode; error taxonomy; explicit read versus command capability. Preserve current Python interoperability too.
- Canonical domain IDs, entity/map revisions, source assertion and retained artifact references. Separate domain IDs, map feature IDs, layer IDs, NCP occurrence IDs, asset handles and ephemeral ECS entities. Never use geometry array position as durable identity.
- Semantic selection and filter state; selection origin to suppress echo loops; camera/view state separately from analytical state. A missing selected object remains a visible stale/unavailable selection, not a different object at the same index.
- Layer descriptor/revision, data/rights references, source mode, visibility, order, opacity, style version, temporal eligibility, loading/error status and bounded legend metadata. Plugins send intents; the host validates and commits one registry state.
- Observation/acquisition time, source publication time where known, effective/valid interval and system-available time as different fields with precision/unknown states. Saved views pin both selected effective interval and knowledge cutoff. Do not infer WHAT_THE_SOURCE_KNEW from publication time.
- Annotation ID/revision, author attribution as available, parent revision, geometry and frame, edit reason, evidence links, draft/submitted status and conflict state. A user assertion is not a source observation; submitting an annotation does not admit a fact.
- Horizontal CRS identifier/axis order, vertical datum/reference, units, coordinate precision, transforms and grid/model provenance. Preserve original coordinates; display transforms do not rewrite evidence. Unknown vertical datum is not zero elevation or WGS84 ellipsoidal height.
- Provenance, rights, native hashes, WLS envelope identity, derived/result identity, limitations and scoped verification. A preview thumbnail, signed URL or source catalog ID is not a retained artifact identity.

### Browser hosting and IPC security

Prefer an independently testable local external-browser workbench first. Evaluate an optional embedded web panel only after verifying a supported Bevy/platform integration; do not promise a webview API or native plugin bridge that has not been inspected. Both host modes must use the same semantic protocol and pass their own focus, lifecycle, security and accessibility tests. External-browser fallback remains a first-class supported route, not a second backend.

The BFF serves its UI and narrowly allowlisted browser endpoints from one origin and accesses existing query methods server-side under an explicit adapter. Preserve the `8173` Origin/fetch-metadata guard; never solve compatibility by wildcard CORS, disabling origin checks, copying session secrets into browser JS or proxying arbitrary URLs. A loopback address alone is not authentication. Define exact Host/Origin checks, allowed fetch metadata, short-lived session binding, replay protection where needed, CSRF protection for state-changing commands, restrictive CSP, navigation/download policy, secret redaction and explicit bridge capabilities. Do not put secrets in URL query strings or logs. No generic shell, filesystem, SQL, fetch or eval IPC method.

Embedded content cannot invoke privileged native commands simply because it is visible. Validate message sender/window, session, schema, size, capability and request lifecycle; reject forged, stale, oversized, duplicate or out-of-order writes. On restart, invalidate old sessions and establish a new handshake. Only the user-authorized command path may submit an annotation or NCP job; a map hover, selection or replayed view event cannot do so.

## 5. Execution order and milestone gates

Use M01–M32 as the recommended implementation sequence after appropriate authorization; the explicit dependencies define the actual directed acyclic graph, not a blanket requirement that every earlier optional task must finish first. A missing optional provider may be recorded blocked/not-enabled with negative exclusion tests while unaffected work continues. Enabled-provider claims still require all of that provider’s genuine-source and rights tests. Gate A is assessed per selected dependency: common contract work can proceed before reference archives arrive, but importing or enabling a plugin cannot. Contract/reference preparation may proceed while a source is missing, but do not label that source qualified. An optional disabled feature can satisfy its exclusion gate with an explicit not-enabled decision and negative tests; it cannot satisfy an enabled-feature acceptance test without execution evidence.

- **Gate A, M01–M08:** reconciled baseline, immutable references, license/toolchain decisions and shared contracts. Integrates T01–T06, T09, T12–T15, F01–F12. Preserve T06–T08's early visible native slice.
- **Gate B, M09–M16:** secure host, linked selection and one coherent map workbench. Integrates T07/T08/T27/T36–T40 and F20/F21. No native-plugin compatibility shortcut.
- **Gate C, M17–M25:** bounded execution, asset delivery and qualified discovery/point-cloud paths. Integrates T10–T18/T25–T31 and relevant F scientific boundaries. Genuine admission remains gated separately from preview.
- **Gate D, M26–M29:** advanced feature exclusions or qualification, saved workflows, three end-to-end products and accessibility. Integrates T22–T24/T35–T38 and F21/F22.
- **Gate E, M30–M32:** full test evidence, measured performance within authorized hardware limits, rollback and private handover. Integrates T41–T48 and F23/F24. No independent “map complete” claim while required underlying product evidence remains blocked.

Every task ledger entry records owner, baseline/revision, input IDs/hashes, commands actually run, outputs, exact evidence locations, pass/fail/blocked/not-run/not-enabled status and next action. A green unit test is not proof of real-source access, accessibility, scientific truth or production integration.

### M01 — Reconcile the nonempty baseline and programme schedule

**Dependencies:** approved implementation scope; T01; current task ledger; NET/four-Links scheduling constraint.

**Deliver:** verify repository ID/privacy/current branch, record local changes without overwriting them, inventory existing contracts, Bevy shell, query server and RustGIS adapter. Map each new M task to the still-open T/F obligations. Identify stale architecture prose for an approved documentation correction. Keep the reviewed commit as a reproducible comparison point even if main advances.

**Acceptance:** no empty-repository reset, duplicate project, blanket “T01–T48 complete” claim or forced toolchain upgrade. Existing synthetic fixture capability is labeled honestly. Existing RustGIS adapter is reused and audited before proposing another geospatial worker. Implementation starts only in the authorized environment and at the approved queue position.

### M02 — Receive and freeze all reference inputs

**Dependencies:** M01; user-supplied attachments or separately authorized source acquisition.

**Deliver:** 18-row immutable manifest using Section 3, archive-safe inspection with path/symlink/decompression limits, source-file inventory and missing-input register. Inspect manifests and hooks as data; do not execute uploaded code during intake. Match each package to its intended repository and distinguish archive metadata from verified provenance.

**Acceptance:** all 18 have explicit received or missing status; received hashes are computed, never guessed. Mismatched packages and suspicious executable hooks are held. No source-qualified badge for a README or repository name alone. If attachments arrive in batches, preserve each batch and continue unaffected contract work without silently substituting moving GitHub heads.

### M03 — Qualify licenses and lock compatibility

**Dependencies:** M02; T02/T05/T09.

**Deliver:** per-plugin code/dependency/asset/data license decisions, selected-export migration register, MapLibre version candidate and browser/Node/TypeScript matrix, package lock strategy and offline build policy. Review template/examples only as development references. Compile-test the chosen web subset separately from pinned Bevy 0.17.2/bevy_egui 0.38.0; document any proposed upgrade rather than performing it by accident.

**Acceptance:** license unknown means copying/distribution blocked; process/browser separation is not a license exemption. No floating CDN imports, hidden postinstall downloads, sample API keys, default analytics or unreviewed production demo assets. Initial build needs neither C++/Julia nor R. A dependency conflict produces a justified smaller compatible set or isolated adapter, not blanket inclusion of all packages.

### M04 — Extend shared envelopes and identity contracts

**Dependencies:** M01; T04/T05; F03–F08. M02/M03 are required before any reference-code reuse, not before independent shared-contract design.

**Deliver:** versioned Rust/TS schemas and vectors for Section 4, with additive migration rules and Python parity. Reuse existing codecs and preserve provider/schema/native identities. Define exact limits, enum behavior, unsafe-integer handling and unknown-version errors before frontend stores are built.

**Acceptance:** legacy fixtures reopen without digest reinterpretation; negative zero, Unicode, NUL-prefix rules, null/omitted and numeric bounds retain declared behavior. Cross-language property and golden tests distinguish domain, feature, ECS, job and asset IDs. Neither JSON.stringify nor an assumed JCS canonicalizer replaces `wls-canonical-v1`.

### M05 — Define temporal selection and atomic view state

**Dependencies:** M04; T08/T13/T36; F09/F11/F21.

**Deliver:** reducer/state-machine specification for selection, filters, layer eligibility, generation, effective interval and system-availability cutoff. Define committed versus hover/preview state, event origin/echo suppression and atomic revision swaps across browser and Bevy panels. Reuse the existing Globe compatibility semantics where qualified.

**Acceptance:** delayed responses cannot restore old selection/cutoff; a late-discovered old observation stays excluded from earlier availability views. Unsupported source-publication knowledge modes remain structured refusals. Unknown observation time remains unknown. Fast brush/playback cannot silently mix map, table and evidence revisions, and display cadence cannot change recorded availability.

### M06 — Define layer and annotation ownership

**Dependencies:** M05; T14/T17/T37/T40.

**Deliver:** one authoritative UI-layer registry with validated intents, stable IDs, grouped ordering, visibility/opacity/style and source/rights state. Define a separate versioned annotation model, optimistic-concurrency policy, immutable revision history and draft lifecycle. Specify what is UI-only, what can be saved as investigation state and what needs an authorized backend write.

**Acceptance:** a plugin cannot create a competing canonical entity store; layer order survives style reload without changing identity. Concurrent geometry edits produce a conflict rather than last-writer-wins evidence replacement. User notes and geometric hypotheses remain separate from admitted source facts and from scenario outputs.

### M07 — Specify spatial and asset contracts

**Dependencies:** M06; T25/T26/T28; F04/F17–F20 where applicable.

**Deliver:** feature/raster/point-cloud/splat asset descriptors, bounded extents/windows, MIME/format validation, byte/point/pixel limits, horizontal/vertical frames, axis and unit conventions, transform provenance and precision policies. Define tokenless opaque asset handles resolved server-side under rights, with expiry and unavailable outcomes.

**Acceptance:** WGS84 ellipsoidal height and NAVD88 cannot silently combine. Unsupported datum/grid transforms refuse. Render float conversion does not alter canonical coordinates; Web Mercator distance is not survey evidence. A remote URL or signed token cannot stand in for retained asset identity, and user-provided URLs cannot bypass fetch policy.

### M08 — Design and threat-model the browser boundary

**Dependencies:** M07; T12/T15/T39/T40.

**Deliver:** hosting ADR comparing external browser and optional embedded panel; BFF/session/IPC protocol, permission separation, exact-origin/Host checks, CSP, authentication bootstrapping and restart/revocation behavior. Specify allowed query routes and a distinct disabled-by-default command channel. Record the proposed `8174` address and unchanged `8173` guard.

**Acceptance:** a malicious website, plugin HTML or localhost neighbour cannot read protected evidence or trigger jobs through ambient loopback access. No wildcard CORS, arbitrary proxy or native eval bridge. A token issuance/persistent-access requirement is separately authorized; the design itself does not create credentials. Unavailable embedded hosting does not block the qualified external-browser option.

### M09 — Build the same-origin browser adapter

**Dependencies:** Gate A; M08; authorized code changes.

**Deliver:** minimal same-origin shell/BFF with bounded projection/evidence reads, explicit source-mode banners, typed errors and session lifecycle. Route server-side calls to existing read contracts without relaxing the existing Origin/fetch metadata checks. Bind loopback only and enforce body/query/pagination limits before data reaches the renderer.

**Acceptance:** positive same-origin session tests and negative hostile Origin/Host/fetch-metadata tests pass independently. BFF routes cannot reach arbitrary files/URLs or mutation endpoints. Offline/disconnected states remain visible; no fallback synthetic record is presented as genuine evidence. Inspect logs for tokens, signed query parameters and sensitive evidence leakage.

### M10 — Mount the first linked map slice

**Dependencies:** M09; T06–T08; M04/M05.

**Deliver:** one bounded recorded/synthetic projection shown in MapLibre, with linked selection to the existing Bevy inspector/table and an exact evidence drilldown. Keep camera navigation local presentation state unless explicitly synchronized. Use the external browser first; preserve native map/table fallback if the web host fails.

**Acceptance:** selecting the same domain ID in either host yields the same snapshot, clocks and evidence; reselect loops terminate. No synchronous network, parsing or asset decoding on Bevy's render schedule. Source mode is visible in every path. A working synthetic slice is reported as a synthetic slice, not live authority integration.

### M11 — Implement lifecycle and plugin adapter harness

**Dependencies:** M10; qualified portions of MREF-11/MREF-17.

**Deliver:** narrow mount/update/unmount contract, capability declaration, event/listener cleanup, abort signal, style-reload handling, error isolation and worker/resource disposal. Build development-only examples exercising the WLS adapter, not copied standalone demo authority. Inventory every external request a plugin can make.

**Acceptance:** repeated mount/unmount and map/style replacement leave no duplicate controls, orphan workers, retained event listeners or active requests. Plugin failure does not crash Bevy or rewrite saved investigation state. Dev examples and templates are excluded from production entry points, bundles and permissions.

### M12 — Select shared controls without overlapping shells

**Dependencies:** M11; MREF-01/MREF-03/MREF-05 source/license qualification.

**Deliver:** reuse decision table for components, extend and HTML widget. Select individual controls/helpers against WLS needs, with one command palette, one status surface and one layout owner. Treat rich content as sanitized display with restrictive link/navigation policy; avoid HTML injection entirely where structured rendering suffices.

**Acceptance:** no duplicate toolbars, competing selection models or hidden global stores. Untrusted labels, popup content, attribution and annotation text cannot execute scripts or reach IPC. Keyboard focus, escape behavior and control labels work in the chosen host. Excluded overlap is documented rather than importing three stacks and hiding their visual duplicates.

### M13 — Choose one primary layer user interface

**Dependencies:** M12; MREF-06/MREF-07.

**Deliver:** compare layer-control and layer-manager against grouping, order, opacity, legends, accessible keyboard use and dynamic update needs. Select one primary mounted layer UI; if a utility from the other is retained, wrap it without independent state/controls. Connect all operations to the M06 registry.

**Acceptance:** every layer has exactly one ID, visibility/order state and provenance/rights explanation. Reordering or removing a layer cannot delete source evidence. Layer errors are isolated, unavailable layers stay understandable, and style reload/persistence preserves state without duplicate source insertion or orphaned custom layers.

### M14 — Integrate availability-safe time controls

**Dependencies:** M13; MREF-16; M05.

**Deliver:** time-slider adapter with separate labels/inputs for observed/effective interval and knowledge cutoff, discrete revision stepping, bounded playback, debounce/cancellation and generation-aware responses. Display missing clock precision, coverage gaps and current-retained versus historical mode explicitly.

**Acceptance:** keyboard entry can perform every time selection without dragging. A later amendment/model/calibration cannot leak into an earlier cutoff; paused playback remains stable. Unknown time is not sorted as epoch zero. Scrubbing cancels/deprioritizes superseded requests and never creates new analytical execution merely to render a saved result.

### M15 — Integrate explicit two-state comparison

**Dependencies:** M14; MREF-15; T31/T37.

**Deliver:** swipe/split comparison of two independently pinned projection or imagery states, each with source vintage, cutoff, transform/resolution, masks and coverage. Provide an accessible table/detail difference alternative and separate camera-lock versus data-state-lock choices.

**Acceptance:** visual alignment never asserts scientific comparability. Changed sensor, CRS, resolution, masks or availability generates a warning/refusal as appropriate. Swipe is not the only way to inspect differences. Closing comparison releases duplicate resources and leaves the original saved view unchanged.

### M16 — Integrate revisioned geometry annotations

**Dependencies:** M15; MREF-04; M06/M07.

**Deliver:** bounded geometry drawing/editing, explicit draft/save/cancel/revert controls, revision and parent references, evidence links, CRS/units and edit history. Coordinate validation, self-intersection/degeneracy policy and capability checks precede an authorized annotation submission.

**Acceptance:** unsaved edits are visibly drafts; cancel does not mutate prior revisions. Concurrent edits surface a conflict. No geometry edit changes source observations, inventory, official route restrictions or Ledger admission. A measurement tool reports its method/units/limitations and cannot claim surveyed accuracy merely because the line is drawn on imagery.

### M17 — Bind NCP jobs and retained results

**Dependencies:** Gate B; M16; T15/T17/T18; F10.

**Deliver:** job contract with registered operation/version, exact retained inputs, parameters, resource policy, occurrence ID, typed status, progress, cancellation and result/receipt references. Bind queued/running/complete/failed/refused/held/cancelled/timeout outcomes to existing NCP rather than a browser job database. Progress is honest and may be indeterminate.

**Acceptance:** a view reopen never executes; explicit replay creates a new occurrence. Duplicate transport retries do not create duplicate jobs; cancellation races preserve the actual final outcome and partial artifacts. A cancelled worker cannot later publish an apparently current successful map layer. UI selection tokens cannot authorize job submission.

### M18 — Reuse the bounded RustGIS/GeoLibre worker route

**Dependencies:** M17; existing RustGIS adapter inspection; T25/T26.

**Deliver:** inspect and qualify the existing candidate RustGIS adapter path, then extend it for selected spatial/window/metadata operations. If GeoLibre integration is useful, specify it as an adapter to worker jobs and asset handles, not native renderer coupling or a mandatory new framework. Inventory any actual API/worker requirements before naming them implemented. Add Python/TS wrappers only where justified.

**Acceptance:** decompression, point-cloud preparation, raster reads and expensive geometry stay off browser main/render-critical and Bevy render threads. Enforced limits prove no accidental whole-dataset `load_all`; queued work is cancellable and backpressured. No RustGIS assistant/session/plugins/tool-install authority or duplicate canonical storage is imported.

### M19 — Build bounded asset delivery and retention boundaries

**Dependencies:** M18; T09–T12/T18; M07.

**Deliver:** asset-handle resolver, rights-aware chunk/range delivery, safe content types, validated byte ranges, cache quotas/eviction, request concurrency and expiration. Separate preview caches from retained evidence. Record actual downsample/overview resolution and transformations in layer metadata.

**Acceptance:** oversized/decompression-bomb inputs, unsupported ranges, MIME mismatch and hostile redirects fail safely; cross-session handle access is denied. Revocation/expiry removes access without erasing prior lawful evidence records. Cache eviction does not destroy authoritative retained assets, and cache hits never refresh original observation/availability time.

### M20 — Add Planetary Computer/STAC discovery and preview

**Dependencies:** M19; MREF-10; source rights/access qualification.

**Deliver:** bounded catalog/collection/item search with bbox/time/collection filters, pagination limits, item IDs and metadata provenance; explicit preview mode and qualified asset selection. Resolve any temporary signed asset URL on the protected service side, preserving original catalog/asset identifiers without logging credentials.

**Acceptance:** discovery, preview, capture, retention and admission are distinct states. A successfully rendered tile is not a Ledger-admitted observation. Search bounds/rate/cancellation apply; expired links return a meaningful refresh/unavailable outcome without silently changing saved evidence. Catalog timestamps do not become WLS availability clocks by assertion.

### M21 — Join discovery to the existing evidence chain

**Dependencies:** M20; actual T10/T11/T15 integration and authorization.

**Deliver:** explicit selection → authorized Data Intake capture → retained original metadata/bytes → Ledger admission decision → NCP derivation → projection layer flow. Maintain rejected/partial/cancelled capture states and rights limits. Provide a clear “preview only” path when admission is not available.

**Acceptance:** only Ledger readback with actual retained references permits an admitted label. Missing authority service, inaccessible source or incomplete retention blocks that claim, not merely a test step. No browser upload or plugin callback bypasses intake/admission. Genuine fixture provenance is recorded; synthetic fixtures cannot satisfy this integration gate.

### M22 — Qualify the base lidar path

**Dependencies:** MREF-08; M07/M18/M19; M21 when source admission is exercised. Isolated bounded display tests may precede admission but cannot claim admitted evidence.

**Deliver:** one bounded point-cloud display pipeline, format qualification, metadata inspection before fetch, tiled/windowed loading where supported, level-of-detail, point count and memory ceilings, intensity/classification legend and selection/evidence links. Preserve original precision, horizontal CRS, vertical datum, units and transform lineage.

**Acceptance:** incomplete metadata blocks unsupported measurement/overlay claims. Unknown vertical datum is conspicuous; metres and feet cannot silently mix. Test real bounded fixtures, malformed headers, excessive declared counts, precision at large coordinates and unsupported formats. If the plugin cannot stream within limits, preprocess through a qualified worker or refuse; do not claim out-of-core behavior from visual thinning.

### M23 — Add NOAA discovery as an adapter

**Dependencies:** M22; MREF-09; NOAA source qualification.

**Deliver:** NOAA-specific discovery/metadata normalization into the shared lidar asset contract. Record dataset/acquisition/publication identifiers and actual vertical frame/units per dataset rather than assuming a universal NOAA convention. Reuse the base loader, layer registry and worker/resource limits.

**Acceptance:** one representative genuine, legally usable NOAA fixture opens with exact metadata and visible source lineage; unavailable coverage and source errors remain explicit. Existing missing industrial captures are not fabricated or substituted by an unrelated NOAA sample. No second point-cloud rendering/state/credential system is created.

### M24 — Add USGS discovery as an adapter

**Dependencies:** M22; MREF-18; USGS source qualification. NOAA M23 is not a prerequisite for independent USGS qualification.

**Deliver:** equivalent USGS-specific discovery/metadata mapping, distinguishing lidar points from derived elevation products. Provide a documented comparison path across NOAA/USGS only when location, acquisition time, resolution and qualified datum transforms permit it.

**Acceptance:** one genuine bounded USGS fixture proves the adapter while retaining source identity; holes and unsupported downloads remain visible. Cross-source elevation differences are not labeled physical change without comparability evidence. Reuse the same loading, cancellation, attribution and memory budget rather than stacking independent caches.

### M25 — Specify and optionally qualify Earth Engine access

**Dependencies:** M17/M19; MREF-02; explicit service/project/authentication authorization if enabling. NOAA/USGS success is not a prerequisite.

**Deliver:** disabled-by-default integration with project/account prerequisites, approved OAuth scopes, token handling, quota/cost awareness and allowlisted operations over retained parameter manifests. Separate an interactive preview from reproducible retained output, pinning image/collection/model identifiers as applicable. Unrestricted arbitrary scripts remain disabled by default.

**Acceptance:** no automatic account/project creation, credential discovery, pasted secrets, persistent grant or surprise billing. If access is absent, exclusion tests pass and the feature remains not enabled. Enabled tests prove expired/revoked auth, wrong project, quota exhaustion, cancellation and actual result retention; frontend tokens cannot authorize broader work. Numerical/spectral output does not become physical corroboration without T28–T35/F applicability checks.

### M26 — Gate splat and street-view context

**Dependencies:** M11/M19; MREF-12/MREF-14; approved assets/rights and hardware scope for enabling. Earth Engine success is not a prerequisite.

**Deliver:** two independent later feature flags with explicit defaults off. For splats, define frame/scale/precision, asset decoding, memory/GPU lifecycle and provenance. For street view, define provider/date/location/coverage labels, approved access terms, privacy handling and links to source evidence. Neither becomes a core-product dependency.

**Acceptance:** disabled modules do not load code, start network requests or allocate GPU resources. Enabled modules pass source/frame/resource/teardown tests. A splat is not a measured solid model; street imagery does not prove current facility activity, ownership or inventory. No imagery scraping, unsolicited third-party contact or external publication is enabled by this task.

### M27 — Build private narrative and saved investigations

**Dependencies:** M16/M19; MREF-13 for the optional Storymaps adapter; T18/T37; M05/M06. Splat/street-view activation is not a prerequisite for saved investigations.

**Deliver:** later feature-flagged storymaps adapter over saved investigation state: ordered steps, canonical selections, pinned release/cutoff/results, annotations, rights-aware media and exact evidence links. Reopening is read-only; an explicit update creates a new narrative revision. Keep any external publish/export action disabled pending recipient/content approval.

**Acceptance:** narrative transitions do not backdate information or rerun jobs. Missing/expired assets show limitations rather than replacing the story with fresh tiles. Save/load migrates semantic state, not transient feature/ECS handles. Storytelling never upgrades candidate geometry, imagery context or uncertain claims into admitted facts.

### M28 — Complete three hands-on investigation flows

**Dependencies:** M27; T22–T24/T31/T35–T37; F21/F22; enabled-feature gates. M22–M26 may remain explicitly blocked/not-enabled when a core product does not depend on them; this cannot close their outstanding enablement tasks.

**Deliver:** the walkthrough packets in Section 6, using the same contracts in native and browser views, retained request/result evidence and the actual source mode. Include selection/time/layer/annotation/compare and applicable discovery/job paths rather than disconnected plugin demos.

**Acceptance:** each core product reaches its retained evidence/dossier and explains missingness, rights and provenance. Public-data workflows remain useful when physical calibration, lidar, Earth Engine, splat or street view is unavailable. Missing genuine inputs prevent genuine-source acceptance; offline contract success is recorded separately. No flow sends a bid, contacts a carrier or shares a report.

### M29 — Qualify accessibility and host interaction

**Dependencies:** M28; T38; actual chosen host mode(s).

**Deliver:** keyboard-only walkthroughs, focus transfer/return between Bevy and web, escape/modal/shortcut behavior, text and icon status, reduced motion, high contrast, accessible table/evidence alternatives and screen-reader findings on named supported configurations. Include touch/pointer capture and embedded navigation policy if enabled.

**Acceptance:** no task requires hover, dragging, color, animation or WebGL alone. Time input, layer order, comparisons and geometry values have non-drag alternatives. A web overlay cannot steal native shortcuts or leak a click into Bevy. Document actual assistive-technology limitations and an operable alternative; library accessibility claims do not count as observed passes.

### M30 — Run contract, security and integration qualification

**Dependencies:** M29; T42–T44; F23; enabled feature/reference gates.

**Deliver:** complete Section 7 matrix with unit/property/cross-language/browser/Bevy/IPC/security/lifecycle and real-source integration tests. Retain requests, native and WLS identities, receipts, environment locks, failure logs and source rights. Run approved CPU-first offline suites before optional heavy browser/GPU work.

**Acceptance:** missing files, fixtures, authority services, tokens or tests yield blocked/not-run, never vacuous success. Both positive and adversarial genuine-source cases have meaningful assertions. Snapshot screenshots, when actually generated, record renderer/configuration and cannot substitute for semantic evidence; this planning document supplies none. No external CI upload or report is automatic.

### M31 — Measure bounded performance and recovery

**Dependencies:** M30; T41/T45; authorized hardware/testing scope.

**Deliver:** benchmark the candidate budgets in Section 8 on named hardware/browser/build/data profiles; measure main-thread and Bevy frame costs, selection latency, request cancellation, cache/worker/GPU memory and repeated lifecycle behavior. Prove degraded-mode response and restart/reconnect restoration without canonical mutation.

**Acceptance:** never report proposed targets as measured performance. On the diagnostic laptop, GPU qualification is blocked at **80°C or above, including equality**, or when telemetry is missing/unreliable; fail closed and do not change thermal/driver policy. Endurance/heavy work needs separate approval. Out-of-budget enabled features are tuned, reduced or disabled with an explicit product impact, not hidden by smaller undocumented fixtures.

### M32 — Deliver private release and rollback handover

**Dependencies:** M31; T43/T45–T48; F24; unresolved-gate register.

**Deliver:** updated T/F/M acceptance matrix, 18-reference manifest, selected/excluded reuse register, architecture/security ADRs, SBOM/licenses, locks, three walkthrough dossiers, measured host support, feature flags, migration/backup/rollback procedures and bounded go/no-go decision. State every blocked source, scientific claim and host/feature qualification.

**Acceptance:** rollback disables the web workbench/individual plugin and restores the prior private build without deleting Ledger history or rewriting native hashes. Saved older investigations still reopen read-only under their declared schema policy. No public repository, deployment, external recipient or new credential is implied by private handover. C++/Julia remain disabled and R absent. Another operator can reproduce the evidence and understand limitations without assuming unfinished base tasks have passed.

## 6. Hands-on acceptance narratives

These are required workflows for later execution, not descriptions of screenshots or tests already produced.

1. **Corridor evidence:** open an Ontario–Great Lakes investigation at a named dispatch cutoff; choose direction/mode; select a restriction in Bevy or MapLibre and inspect the same canonical ID and exact notice in both; move effective time separately from availability; compare a correction with swipe/table; annotate a hypothesis as a draft; save a new annotation revision without changing the notice; reopen the original investigation unchanged. Exercise missing-source, stale projection, cancellation and disconnected host paths.
2. **Materials supply exposure:** select a material/classification edition and reported period; move between region map, concentration chart, candidate facility and evidence table; inspect unresolved entity mappings and denominator/units; preview licensed imagery through STAC; explicitly distinguish preview from admission and derived analysis. Lidar, if qualified, supplies contextual geometry only; imagery/splat/street view cannot prove supplier capacity or inventory. Finish at the retained dossier, not an unlabeled demo layer.
3. **Procurement revisions:** select capability profile/geographic extent; inspect a procedure and lot; compare original-language amendment passages and changed deadline/timezone; move the knowledge cutoff before and after availability; show withdrawn/cancelled status; link a map annotation as a user hypothesis, not an official requirement. Save the private investigation without contacting a buyer or submitting anything.
4. **Optional spatial-source investigation:** search a bounded STAC region/time, open preview, submit only an authorized capture/analysis, observe NCP progress and cancel one attempt, inspect receipt and retained results, load a bounded NOAA or USGS cloud with explicit frame/units, then compare only qualified states. Demonstrate that denied rights, expired assets and missing vertical transforms remain legible failures.
5. **Host failure and recovery:** change selection/time, disconnect or crash the web host, continue via native table/inspector, restart with a new session, restore semantic view state and reject all stale IPC responses. No duplicated job, silent source refresh or rewritten historical result may appear.

Each packet includes initial state, exact actions, expected domain/clock/rights state, observed outcome, input/source/result references and actual evidence. Each uses keyboard and pointer where supported. Synthetic packets are explicitly labeled and cannot replace genuine-source product qualification.

## 7. Required test matrix

| Test family | Minimum positive and negative coverage | Evidence/claim boundary |
|---|---|---|
| Unit and reducers | Selection/layer/time/annotation transitions; errors, conflicts, empty and stale state | UI correctness only |
| Contract/golden | Rust/TS/Python codec parity, migration, IDs, NUL-prefix/negative zero/Unicode, unknown versions and bounds | No new canonicalizer or historical rehash |
| Property/state-machine | Random event ordering, duplicate delivery, cancellation races, pagination generations, selection echo loops | Invariants over generated cases; not proof of source truth |
| Browser integration | Actual MapLibre mounting, controls, style reload, time/swipe/editor, CORS/Origin and asset loading | Each supported browser/host independently qualified |
| Bevy state/IPC | Native-to-web and web-to-native state, focus capture, stale sessions, restarts, read/command segregation | No DOM-to-native arbitrary mutation |
| Security | XSS/popups/HTML, hostile URLs, SSRF/redirects, CSRF, Host/DNS rebinding, origin spoofing, message size/replay, capability escalation, token leakage | Reject unauthorized access without disabling existing guards |
| Worker/resource | Bounded reads/parsing/decompression, timeout, memory cap, cancel/kill/restart, truthful progress and partial receipts | Configuration alone is not enforcement evidence |
| Spatial/scientific | CRS axes, units, antimeridian/poles, large-coordinate precision, unknown/mixed vertical datum, resolution/masks | Unsupported transforms/physical claims refused |
| Lifecycle | Repeated mount/unmount, style reload, panel close, worker disposal, context loss, cache eviction | No resource leaks or canonical evidence deletion |
| Genuine-source integration | Representative licensed STAC/NOAA/USGS inputs; actual capture/admission/readback; optional Earth Engine only if enabled | Missing source is blocked, not an empty-test pass |
| Product/accessibility | All three dossiers, keyboard, screen-reader findings, fallback table/details, errors/rights/gaps | No inference from a polished landing screen |
| Performance/recovery | Named fixture load, p95 timings, memory plateau, concurrency, backend loss/restart, rollback | Measured results separate from candidate budgets |

For every enabled integration include at least one valid retained fixture, malformed input, denied rights/access, missing evidence, stale generation, cancellation and offline reopen. Keep source authentication, content integrity, numerical replay, physical applicability and decision usefulness as distinct findings. Do not count “feature is disabled” as enabled numerical or source qualification.

## 8. Candidate performance and resource budgets

These are proposed acceptance budgets to approve/refine after baseline profiling, **not measured results**. Preserve the governing base fixture: 10,000 facilities, 25,000 route segments, 100,000 retained assertions, 5,000 procurement versions and a bounded visible graph of 2,000 nodes/5,000 edges; retained records stay paginated rather than all being rendered.

- Native Bevy ordinary navigation target: p95 frame time ≤16.7 ms. Local semantic selection to linked panel target: p95 ≤100 ms. Measure network evidence-fetch and cold-load latency separately.
- Browser target on declared desktop hardware: p95 ordinary navigation frame ≤33.3 ms for the declared visible map workload; report long tasks and p95 input-to-feedback ≤100 ms separately from completed remote data arrival. Browser and embedded-webview results are not interchangeable.
- Candidate standard-map cap: 100 MiB in decoded visible feature payloads, 256 MiB combined browser asset cache and 512 MiB worker memory per approved job. Candidate lidar cap: 1 million resident rendered points and 256 MiB combined point buffers; use the stricter byte/point limit. These starting caps require format-specific profiling and explicit accounting for GPU copies, indexes and decompression overhead before enablement.
- Candidate default transport caps: 8 MiB JSON message, 64 MiB single decoded non-point asset, four concurrent asset fetches and one active expensive spatial job per investigation. Stricter existing limits always win; large data travels in qualified chunks/handles, not oversized IPC JSON.
- Candidate cancellation: user-visible acknowledgement ≤250 ms; queued work removed promptly; running worker cooperates within two seconds or reaches an enforced termination deadline defined by operation. Retain actual final state on a completion/cancellation race rather than asserting successful cancellation.
- Cold first-load and source-refresh targets must be set from measured, named local/remote fixture conditions, not a blanket network promise. Report p50/p95, failures, bytes, cache state and warm/cold distinction.
- A separately approved 30-minute representative run should plateau within its declared memory envelope. Ordinary profiling is not permission for endurance/GPU stress. Record telemetry and apply the ≥80°C/missing-telemetry fail-closed gate before and throughout any authorized GPU qualification.

Overload must reduce visual density, pause prefetch, apply backpressure or refuse an operation with explanation. It must not silently truncate analytical scope, drop evidence from a dossier, fabricate coverage or convert unknown values to zero. Always keep a lower-resource table/2D route and the last valid evidence state available when possible.

## 9. Release gates and final definition of done

A useful middle-out outcome is one coherent, secure analytical workbench whose web/native views agree on canonical IDs, clocks, evidence and execution state, not an installation count of 18 packages. All 18 references require a documented reuse, exclusion or later-gated decision. Later feature flags are explicit scope, not omission; enablement still requires their full qualification.

Release readiness requires: validated shared boundaries; one primary layer UI; retained provenance and source rights; no hidden alternate authority; actual NCP cancellation/receipt behavior; bounded spatial operations; three complete product walkthroughs; honest accessibility/host limitations; measured performance within approved hardware limits; and a tested private rollback. Existing synthetic functionality stays useful while genuine-source integration remains visibly blocked where evidence is absent.

The handover must distinguish technical correctness, source qualification, scientific applicability and measured decision usefulness. No map overlay proves an operating facility, no render proves a measurement, no receipt proves physical truth, and no passing fixture implies a source was acquired or admitted. Release, credentials, external sharing and deployment remain separate authorized decisions.
