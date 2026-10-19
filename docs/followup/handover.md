# Measurement/time/scientific follow-up handover

The F01–F24 **bounded CPU implementation is delivered** with versioned common contracts, eight registered optional native calculation/verification paths, actual isolated Ledger conflict/admission/readback, four retained walkthrough packets and linked native/read-only inspectors. The full T01–T48 programme and the subsequently supplied M01–M32 MapLibre order remain incomplete. Public release remains **NO-GO**.

The supplemental archive and vendored source manifests, license/dependency and SET compatibility decisions are in this directory. `acceptance.json` records each F task, affected T IDs, observed evidence and remaining claim gates. Existing T statuses remain unchanged; supplemental evidence is additive. Old dossier bytes and native hashes are not migrated in place.

## Use and reproduce

Run `.venv/bin/python tools/check_runtime_pins.py`, then `PATH=/root/.cargo/bin:$PATH .venv/bin/python tools/qualify.py` for local CPU tests, TS checks and locked offline Rust builds. `tools/clean_checkout_check.py` reproduces a source-only copy using the preprovisioned hashed wheelhouse/npm/Cargo caches. It does not fetch sources, contact accounts or upload evidence. Selected upstream source tests were separately run and retained in `qualification/upstream-unit.log`: 558 observed passes, not a claim about every upstream test or platform.

Start `node services/query-api/server.mjs` on loopback and `target/debug/wls-dashboard` to open the three synthetic products. The Measurement fixtures checkbox opens public, supplier, GeoAI and geometry walkthroughs. These views read retained artifacts and do not execute a worker. HTTP `/v2/measurement-context` and MCP `wls_measurement_context` expose the same scoped read contexts. The original 8173 Origin/Host/fetch-metadata guard remains intact. No browser BFF, embedded webview, account or source provider is activated.

The exact fixture pipeline is:

1. `node tools/build_ledger_harness.mjs` builds unchanged selected native Ledger modules.
2. `node tools/followup_ledger_fixture.mjs` admits documented author-owned fixture declarations in isolated PGlite, retains original native bytes and reads them back; it also retains a same-ID/different-bytes conflict separately.
3. `.venv/bin/python tools/build_followup_packets.py` resolves that retained snapshot into actual NCP occurrences and pinned CPU subprocesses. It retains eight completed and three refused occurrences, original dependency bytes, native and WLS identities, availability and scoped findings.
4. `node tools/link_followup_preview.mjs` separately admits the documented NCP result in an isolated Ledger fixture and resolves the preview result ID to original bytes. This proves the adapter boundary; it is not a configured production Ledger or physical-observation admission.

The four packets are `fixtures/followup/public.json`, `supplier.json`, `geoai.json` and `geometry.json`. `declarations.json`, `ledger-snapshot.json`, `surface-result.json`, `preview-link.json` and `inspector.json` provide the exact retained inputs/read projections. Reopening or verifying integrity does not rerun a numerical provider. A deliberate rerun creates new execution/result/verification identities and later availability; it does not alter an old packet's clocks.

## Claims that remain blocked or not applicable

- Genuine materials/corridor/procurement source normalizers, authorized source packs and the operational Data Intake→Ledger→NCP→projection chain retain their base acceptance gates. The existing three dossiers are synthetic and remain readable.
- The supplier walkthrough is an author-owned measurement fixture. No real supplier, installation, laboratory, synchronization certificate or calibration adequacy is established. Domain reviewers own physical assumptions and uncertainty coverage.
- GeoAI's supplied score remains a score; actual inference is blocked by missing qualified model/imagery/rights/labels. Geometry is a local analytic preview, not a freight route or continuous clearance certificate.
- The exact optional SET bd261 dependency is not installed or enabled. Both native exporters passed a local result-artifact contract probe against the retained base Bench; source/version identity is not attested by that probe.
- Screen-reader/platform accessibility, hosted CI, hardware/performance budgets, full real-source recovery and measured decision usefulness remain open. The short software-Vulkan smoke is rendering evidence only; it does not meet or qualify the 16.7ms hardware target. GPU/heavy/endurance work remains gated at ≥80°C or missing telemetry. No thermal/driver policy changed.
- The new MapLibre order is retained under `docs/map-workbench/`. All 18 GitHub review snapshots and 35 package/license files have explicit dispositions. Common view-event/reducer/draft/frame preparation is tested in Rust/TS/Python; no plugin is imported or mounted. The NET/four-Link scheduling record and complete immutable plugin source/API qualification remain prerequisites. M tasks are not closed by this preparation.

## Rollback and operational limits

The last private main checkpoint before this slice is 602b3ea912b298a6e2216b7c1592d4c1ff5755ea. An isolated checkout of that revision restores the prior build without deleting retained Ledger history or modifying native hashes. In the current build, leave Measurement fixtures closed and omit `scientific.register` to disable optional numerical providers; the three public-data views and old packets keep working. The MapLibre registry is entirely not enabled and makes no requests. No external publish/send/deploy command is present. C++/Julia remain disabled and R is absent.

## Persistent-document continuation

The eight existing optional operations now also execute from the persistent native
Ledger document profile described in `../scientific-retention.md`. All eight have
retained NCP occurrences and no-rerun reopen checks; the Surface verifier separately
resolves expected request/report, preserves its native UUID and rejects a rehashed
false report. A pre-cancelled execution yields a sealed native refusal. Current
access, purpose, historical eligibility and redistribution remain distinct gates.
Legacy assertion resolution is unchanged; missing explicit availability remains
unavailable. These are synthetic author-owned technical cases, not additional
real-measurement, genuine product, browser or release acceptance.
