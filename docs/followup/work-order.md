# World Logistics Systems: Measurement, Time and Scientific-Contract Follow-up Work Order

The [commercial R01–R12 execution ledger](../commercial-execution-packages.md) refits every package’s scope, dependencies, deliverables and acceptance tests. Execute in that order; retain every unresolved obligation and original task. Independent preparation is not ordered acceptance.

## Current refit direction — 21 October 2026

Read [the owner decision](../adr/20261021-canonical-data-vendor.md), [full-system mapping](../vendor-refit.md) and [startup guidance](../../AGENTS.md). All F01–F24 remain in force with their original history and acceptance. Preserve every selected ClockSync, Calibration, Metrology, Surface, Bench/Recompiler and shared contract capability. Refit them as applicable verification/modeling methods for maintained industrial data releases, including explicit units, covariance, time domains, provenance, applicability and limitations. Source numbers do not automatically become calibrated physical measurements. Keep unavailable inputs visible while continuing independently buildable engineering. Original drafting statements below are historical; this later local implementation direction does not grant external distribution or broaden access.

**Prepared:** 18 October 2026  
**Target:** https://github.com/notationsystems/World-Logistics-Systems  
**Status:** Planning deliverable only. No implementation, installation, uploaded-code execution, repository change or publication is authorized or represented as completed.  
**Relationship:** Supplements `World-Logistics-Systems-Consolidated-Work-Order.md` and its T01–T48 plan. It does not replace that order or its six archived references. The companion `World-Logistics-Systems-Measurement-Time-Reference-Manifest.json` inventories only the four additional archives.

## 1. Purpose and governing decisions

Strengthen World Logistics Systems through four reviewed implementations: ClockSync, Surface RunTime, Calibration Runtime and Metrology Adapter. Adopt their useful contract patterns broadly: explicit time domains, applicability, uncertainty knowledge states, immutable observations, dependency accounting, bounded execution and replayable evidence. Invoke their numerical kernels only when the requested operation has declared scientific inputs and applicable conditions. Numeric data alone is not a reason to calibrate it.

The existing three products remain core: materials supply exposure, Ontario–Great Lakes corridor evidence, and procurement revision intelligence. Public-data-only delivery must remain fully usable without physical-metrology workers, sensor calibration evidence or a Surface simulation. The follow-up improves the common evidence system; it does not turn WLS into an industrial control, freight-routing, accredited laboratory or trusted-time service.

Keep the initial Bevy + Rust + Python + JavaScript stack, including existing TypeScript services. C++ and Julia remain disabled later gates under T46/T47. Ledger retains canonical evidence and admission authority. NCP owns registered execution occurrences. Projection services and Bevy consume derived read models, never become alternate authorities. Preserve upstream provider IDs, imports, operation IDs, schema names and native hashes; product branding does not rename them.

The base identified repository ID 1424870323 as private and empty. Recheck identity, access and current contents before any future write; this document makes no fresh remote-state claim. Source, documentation and test code were inspected read-only. No tests were run, and no package was installed. Existing test assertions below are evidence for implementation planning, not observed qualification passes.

User approval of both recipient and final content is required before external communication or sharing. No automated outbound reports, repository publication, credentials, paid acquisition or deployment are authorized. Source registry entries document permissions and renewal responsibility; they do not grant permission to renew subscriptions, redistribute sources or publish results. Heavy/GPU testing remains gated. On the existing diagnostic laptop, GPU qualification fails closed at or above 80°C, including equality or unavailable telemetry; do not alter thermal or driver policy.

## 2. Immutable supplemental reference inventory

Archive hashes identify received bytes, not publisher authenticity, independently authenticated Git history, execution or scientific validity. Embedded commit-looking values are ZIP-comment metadata only. All source paths below are relative to their named archive root. Freeze these bytes and later record reviewed-file hashes; never substitute moving branches silently.

### FREF-01: ClockSync

- File: `Notations-ClockSync-main.zip`; 67,668 bytes.
- SHA-256: `48ef22fa3830a2401519fb51e416ba1e6316c77df370af6333ec8e05b72bbce9`.
- Embedded commit metadata: `e0c69d3b4b756ad1597e1cd7921caa05066e4871`.
- MPL-2.0; retain LICENSE/NOTICE. Python ≥3.11, NumPy ≥1.24. Retain `notations-clocksync`, `tbrt`, provider `org.notationsystems.clocksync`, operation `tbrt.affine-clock-reconcile.v1`.
- Reuse `src/tbrt/clock.py` typed frames, affine reconciliation, covariance and replay; `cli.py` strict ingress; `exchange.py` explicit packaging. It neither estimates calibration nor synchronizes clocks, handles leap seconds, establishes causality or issues trusted timestamps.

### FREF-02: Surface RunTime

- File: `Notations-Surface-RunTime-main.zip`; 1,762,130 bytes.
- SHA-256: `36141c1a2cd11b0002d3d3ce946f70d496a05ae59833d20a7e7ec771fdd4c782`.
- Embedded commit metadata: `22aec8665cf6c183d1e3722fef4c4d7f68750dfe`.
- MPL-2.0; Python ≥3.11, NumPy ≥2.0. Distribution `curved-surface-geodesic-sensitivity`; numerical package `geodesic_testbed`.
- This is a Python/NumPy geodesic and Jacobi sensitivity engine, not a Rust freight router. Reuse `src/geodesic_testbed/engine/` numerical contracts, `src/geodesic_testbed/inspection.py` strict exchange, and bounded visualization patterns. `examples/engines/bevy_polyline.rs` is an unqualified template, not a production WLS component.

### FREF-03: Calibration Runtime

- File: `Notations-Calibration-Runtime-main.zip`; 45,223 bytes.
- SHA-256: `bb24b6232b84a0f429b8e8038166869d186509e135136d1ac698980e4feddc42`.
- Embedded commit metadata: `8e2d8364a930eec8236a3e1699d1b9a9e8cb868e`.
- MPL-2.0; retain LICENSE/NOTICE. Python ≥3.11, NumPy ≥1.24. Retain `mcur`, provider `org.notationsystems.calibration`, operation `mcur.affine-first-order.v1`.
- Reuse `src/mcur/core.py` applicability and joint-covariance contracts and `exchange.py` explicit result packaging. Its scalar affine calculation is not survey estimation, arbitrary nonlinear inference or classifier probability calibration.

### FREF-04: Metrology Adapter

- File: `Notations-Metrology-Adapter-main.zip`; 75,163 bytes.
- SHA-256: `e780eef9ceb1b0d819fea4cfa303062415a3e8d85e7d1e5b29890e10bd8d9855`.
- Embedded commit metadata: `7dab919776acdd2ceb54bf490469d3f6617d7a02`.
- MIT; retain copyright/license. Python ≥3.12, NumPy ≥2.0. Preserve `instrument_chain` and source contract identities.
- Reuse `src/instrument_chain/observation.py`, `ciw_adapter.py`, `ciw_adapter_v2.py` and `uncertainty_budget.py` semantics. Do not reuse `receiver.py` as canonical Ledger storage: its duplicate-identity handling needs a conflict gate.

ClockSync and Calibration Runtime optional SET exports pin `bd261a765281a95312f7c91a3857233476294c5b`. This differs from the base Estimator Bench archive metadata `a50f5eabd808f9672dd411cca4f3d7f1218d63d9`. Require a contract/version compatibility decision, not a blind upgrade. A common Python ≥3.12/NumPy ≥2 environment is merely a candidate; lock and qualify actual workers separately. A subprocess boundary does not remove license obligations.

## 3. Merge schedule into the base order

Execute F01–F24 in sequence, inserting them at the following gates. Base work may proceed between gates; these are not 24 tasks deferred until after T48. Each F-task also names the base acceptance criteria it changes.

1. After T01–T03, complete F01–F08 with the T04/T05 contract work, before freezing those schemas and conformance fixtures. Preserve the early T06–T08 visible Bevy slice.
2. After T09–T15 foundations are available, complete F09–F12 before closing T17/T18. Their contracts must exist before qualifying T19–T24 source/product slices.
3. Complete F13–F16 alongside T20–T24 and before T35 composition approval. Public products continue when optional physical workers are unavailable; explicit applicability/refusal evidence satisfies the boundary, not a fabricated run.
4. Complete F17–F20 alongside T25–T34, before T35. Surface execution is optional, but its exclusion and preview boundaries are mandatory.
5. Complete F21–F22 with T35–T38; complete F23 with T42–T45 and F24 before T48. T39–T43 permissions, performance and CI gates continue unchanged.

If implementation has already passed an insertion point, reopen the affected contract and migration acceptance rather than silently changing saved investigations. Every task delivers versioned artifacts and a retained acceptance record with pass, refused, blocked or not-applicable status. A planned assertion is never recorded as a passing test.

## 4. Sequential implementation tasks

### F01 — Freeze four additional references

**Integrates:** T01/T02. **Dependencies:** T01–T03; future implementation authorization.

**Deliver:** Verify the four archive hashes and metadata above, immutable extraction inventory, licenses/notices, source-file fingerprints and dependency lock proposals. Retain the original base manifest unchanged. `pyproject.toml`, LICENSE, NOTICE where present, and ClockSync/MCUR `instrument.json` provide concrete runtime and identity inputs.

**Reject:** Changed bytes under the same pin, archive comments presented as authenticated commits, renamed providers, or optional SET imports assumed compatible with the base Bench. Neither missing remote access nor a blocked install prevents offline contract design.

### F02 — Separate common contracts from optional kernels

**Integrates:** T03–T05/T15. **Dependencies:** F01.

**Deliver:** Applicability ADR dividing core time/quality/lineage records from optional `clock.py::reconcile_time`, `core.py::calibrate`, `ciw_adapter.py::calibrate`, and `TransferMap.propagate`. Specify input domain, dimensional basis, required evidence and refusal for each. Retain all three product charters and unchanged authority boundaries.

**Reject:** Mandatory calibration of public statistics, detector scores treated as measurements with known errors, or Surface output treated as a route recommendation. A disabled optional provider must not prevent retained public-data dossiers from opening.

### F03 — Extend temporal envelopes

**Integrates:** T04/T10/T13/T37. **Dependencies:** F02.

**Deliver:** Extend `ClockFrame`, `TimePoint`, `TimestampObservation` from `src/tbrt/clock.py` with WLS-specific publication, receipt, usable `availableAt`, effective interval and correction-learned fields. Preserve raw timestamp text/ticks, timezone, precision and provenance. `known_at` is metadata, not proof of availability.

**Reject:** Event 07:00, publication 08:00, receipt 08:04 and usable 09:10 appearing in a system-as-of 09:00 query. Late retrieval cannot fabricate historical collection; changing event time cannot move availability backward. Unknown times remain unknown.

### F04 — Specify quantity and normalization basis

**Integrates:** T04/T14/T20/T22. **Dependencies:** F03.

**Deliver:** A versioned quantity-basis contract extending the exact unit/measurand checks in `src/mcur/core.py::calibrate` and assembly binding in `ciw_adapter.py::calibrate`. Include commodity classification/version, reporter/partner, period, flow, net/gross or wet/dry basis, currency/valuation, boundary version and transformation evidence. Supplier records additionally bind method, equipment/installation, material and batch.

**Reject:** Same unit string being sufficient to merge wet and dry mass, current and constant-price values, or incompatible trade directions. Missing dimensions produce an explicit non-comparable result, not automatic harmonization.

### F05 — Preserve uncertainty knowledge states

**Integrates:** T04/T05/T31/T36. **Dependencies:** F04.

**Deliver:** Typed uncertainty records informed by `JointCovariance`/`CrossCovariancePolicy` in `src/mcur/core.py` and `TypeA`/`TypeB` in `uncertainty_budget.py`. Preserve standard deviation, standard error, expanded uncertainty, confidence/credible interval, deterministic bound, model score and unknown error as different types; retain variable order, units, method and evidence.

**Reject:** Unknown covariance becoming zero, a 0.91 classifier score becoming sigma 0.09, or an unsupported 95% interval conversion. Missing sampling design remains visible; intervals cannot all share an unlabeled error-bar presentation.

### F06 — Record dependence and coverage once

**Integrates:** T04/T05/T17/T22. **Dependencies:** F05.

**Deliver:** Dependency and uncertainty-basis records adapted from `ciw_adapter_v2.py::validate_covariance_basis`: included, excluded and `represented_by`, plus fitting, reference-standard and shared-systematic coverage. Keep generic provenance dependencies separate from justified numeric covariance. Bind basis evidence even when the resulting number is unchanged.

**Reject:** Reference error counted both inside fitting and as an independent addition, overlapping additive source IDs, or distinct IDs treated as independence evidence. Two republishers of one statistical-office series cannot become two independent confirmations. Exclusions cannot yield a completeness badge.

### F07 — Retain native numerical policies

**Integrates:** T05/T35/T42. **Dependencies:** F06.

**Deliver:** Cross-worker policy matrix and fixtures using `src/mcur/core.py::_covariance`, `src/tbrt/clock.py::_covariance` and Surface `engine/transfer.py::_validated_covariance`. MCUR uses exact-rational principal-minor checks on supplied binary64 values; ClockSync and other adapters have their own tolerance policies. Preserve symmetry, ordering, scaling, underflow and overflow behavior.

**Reject:** Clipping, jitter, diagonalization or tolerance substitution to force acceptance. Include singular-valid, tiny-asymmetry, zero-diagonal/nonzero-covariance and mixed-scale indefinite cases. Empirical adequacy is not proved by a PSD check; cross-build byte identity is not promised.

### F08 — Separate identities and serializations

**Integrates:** T05/T11/T18. **Dependencies:** F07.

**Deliver:** Native payload, WLS envelope, content-input digest, execution/result identity and independent verification identity as separate fields. Use ClockSync/MCUR `exchange.py::export_result` snapshot patterns. Distinguish Surface `engine/canonical.py` rounded 12-significant-digit diagnostic serialization, including nonfinite-to-null handling, from `inspection.py::canonical` strict full-precision UTF-8 evidence serialization.

**Reject:** Rounded diagnostics replacing raw evidence, a changed execution sharing result identity, caller-supplied revision becoming attested provenance, or rehashing a forged report being accepted as scientific verification. Preserve canonicalization version and comparison policy in every fixture.

### F09 — Bind observations without silent conflicts

**Integrates:** T10–T12/T17. **Dependencies:** F08; T09–T15 foundations.

**Deliver:** Ledger-resolved capture/admission wrappers informed by `observation.py::Quality`, `acquire_or_unavailable`, and `receiver.py::receive`. Preserve acquisition, timing, calibration and inference dimensions; separate observation identity from retransmission metadata. Add a canonical conflict gate before duplicate suppression: same identity/different payload retains a conflict and never silently updates authority.

**Reject:** Disconnection manufacturing zero, freshening last-known readings, repeated delivery increasing sample count, or copying the legacy file-rewrite receiver into Ledger. Calibration changes create new derivations without rewriting raw history.

### F10 — Enforce bounded execution ingress

**Integrates:** T12/T15/T17. **Dependencies:** F09.

**Deliver:** NCP wrappers around ClockSync `cli.py::_unique_object`/`reconcile_payload`, Surface `inspection.py::decode`/`validate_request`, and Metrology `ciw_adapter.py::handle_request`. Enforce duplicate-key, finite-number, non-coercive numeric and schema validation before execution. Retain Surface's 4 MiB/16-candidate/4096-sample limits and Metrology's 8 MiB/512-observation limits or stricter declared limits.

**Reject:** Booleans/numeric strings, malformed UTF-8, unknown fields, oversized/deep payloads, partial successful batches or a rejection emitting success JSON. Add independent byte/decompression, timeout, memory and cancellation controls; CLI checks are not a sandbox.

### F11 — Implement availability-safe model selection

**Integrates:** T13/T17/T34. **Dependencies:** F10.

**Deliver:** Dependency-cutoff selection covering observations, rules, clock models, calibration profiles and successful execution. Extend `core.py::calibrate` acquisition checks and ClockSync `AffineClockModel` applicability without conflating their boundaries: MCUR intervals are half-open; ClockSync endpoints inclusive. Record interval conventions and current serving status explicitly.

**Reject:** A later revision or calibration improving an earlier saved view, an active profile rescuing expired acquisition, or a withdrawn historical profile receiving present operational approval. Derived availability cannot precede any usable dependency. Boundary-crossing uncertainty needs a declared policy, not an invented guarantee.

### F12 — Qualify optional clock reconciliation

**Integrates:** T15/T17/T34/T37. **Dependencies:** F11.

**Deliver:** Register the existing `tbrt.affine-clock-reconcile.v1` contract through `clock.py::reconcile_time` and `replay_reconciliation`. Pin source/reference frame, expected destination, positive skew, origin-plus-delta representation, ordered joint covariance [device time, skew, offset], model version and Ledger-resolved synchronization evidence. The first-order Jacobian is [skew, elapsed, 1].

**Reject:** Missing evidence, wrong timescale/reference, extrapolation, reused reboot domain or loss of subsecond delta at a large epoch. Include delta 6.5/variance 21.75. No NTP/PTP, UTC/TAI conversion, confidence guarantee, causal ordering or trusted timestamp certification is implied.

### F13 — Qualify scalar calibration applicability

**Integrates:** T15/T20/T34/T35. **Dependencies:** F12.

**Deliver:** Optional MCUR worker retaining sensor, quantity, exact units, half-open acquisition validity, input range, environmental conditions and serving-policy result. `src/mcur/core.py::calibrate` propagates the declared [x,g,b] covariance for y=g*x+b and reports six budget terms. Require independent profile/binding resolution and preserve first-order approximation status.

**Reject:** Unknown cross covariance, changed coefficient block, mislabeled variable order, expired/environment-incompatible readings or absent calibration evidence. Public statistics bypass this kernel unless a specifically justified measurement operation exists. Successful numerical propagation never qualifies a supplier or laboratory.

### F14 — Preserve batch calibration and shared error

**Integrates:** T15/T20/T22/T35. **Dependencies:** F13.

**Deliver:** Optional Metrology batch worker using `ciw_adapter.py::calibrate` and `ciw_adapter_v2.py::calibrate_v2`. Retain raw bytes/hashes, installation/version binding and the full batch covariance: J*Ctheta*Jᵀ + scale²*Craw + I*sigma², with J rows [raw−zero, −scale]. Preserve declared raw-parameter and residual independence and the v2 basis digest.

**Reject:** One invalid item yielding a complete accepted batch, duplicate observation IDs, or 100 repeated readings shrinking shared zero error by 1/n. Differencing may cancel genuinely shared offset, not independent residual noise. `completeness_claimed=False` remains visible.

### F15 — Prevent double calibration explicitly

**Integrates:** T04/T05/T15/T35. **Dependencies:** F14.

**Deliver:** Transform-lineage gate and qualified representation conversion. RCI uses y=s*(r−z); MCUR uses y=g*x+b. For the same raw-input correction, x=r, g=s, b=−s*z, with coefficient covariance transformed by H=[[1,0],[−z,−s]] and corresponding raw-parameter cross terms. These are alternatives, not consecutive applications; preserve approximation and original binding.

**Reject:** Reusing the same correction under a new name. Fixture s=2,z=3,r=10 gives 14; reapplying the correction gives 22 and must fail. Outputs 26 or 23 also fail; 23 results from misusing z as b. With Var(s)=0.04, Var(z)=0.25, require Cov(g,b)=−0.12, Var(b)=1.36 and parameter variance 2.96. RCI residual sigma² and inter-record covariance cannot losslessly collapse into MCUR's scalar contract; retain them explicitly or refuse conversion.

### F16 — Gate aggregation and uncertainty budgets

**Integrates:** T20/T22/T34/T35. **Dependencies:** F15.

**Deliver:** Operation-specific composition decisions from `core.py::assess_feature_compatibility` and `uncertainty_budget.py::Budget.u_c`, `dof_eff`, `monte_carlo`, `from_record`. Shared affine/window-mean value commutation is not uncertainty equivalence. Wrap `Budget._r` so absent off-diagonal declarations cannot silently become zero. Reconstruct derived totals from declarations.

**Reject:** Mixed profiles commuting, averaging rates without denominators, correlated budgets receiving supported expanded uncertainty, or diagonal contributions rendered as a guaranteed 100% decomposition. Empty budgets mean unavailable. Optional TypeA Monte Carlo distribution/scale semantics require separate qualification, especially at low degrees of freedom.

### F17 — Bound Surface scientific applicability

**Integrates:** T25/T26/T34/T35. **Dependencies:** F16.

**Deliver:** Optional local-surface operation specification using `src/geodesic_testbed/engine/surfaces.py::built_in`, `ParametricSurface.require_valid_chart` and `integrators.py::integrate_guarded`. Supported built-ins are plane, sphere, cylinder, pseudosphere, hyperbolic paraboloid and torus. Bind chart, model coordinates, units, initial state, step grid and convergence policy.

**Reject:** Arbitrary terrain/freight graphs entering this model, invalid chart states or sampled guards being described as continuous-domain proof. Guarded integration checks stepped states; it is neither a security sandbox nor proof of all between-step behavior. No physical actuation follows.

### F18 — Distinguish sensitivity from safety claims

**Integrates:** T05/T26/T35. **Dependencies:** F17.

**Deliver:** Surface result semantics using `TransferMap.propagate`, `worst_case_offset`, `propagate_covariance`, `wronskian_drift`, and `engine/routing.py::assess_route`/`required_inputs`. Separate deterministic input-box bounds from covariance propagation Phi*C*Phiᵀ. Document local first-order assumptions and numerical refinement evidence.

**Reject:** Missing clearance/covariance being fabricated, a sampled route assessment certifying continuous clearance, or det(Phi)/Wronskian preservation generalized beyond the normalized Jacobi system to logistics graphs. RSS or standard uncertainty is not a worst-case guarantee. Review `tests/test_covariance_validation.py` and `tests/test_safety.py` before designing execution evidence.

### F19 — Verify Surface exchange at its actual scope

**Integrates:** T15/T17/T18/T35. **Dependencies:** F18.

**Deliver:** Retained `path-transfer-record-v2`, `surface-inspection-request-v1` and `surface-inspection-study-v1` exchange through `inspection.py::evaluate` and `verify(report, expected_request)`. Independently resolve the expected request and compare complete canonical recomputed content. Keep verification UUID separate from result identity and evidence authenticity findings.

**Reject:** Rehashed fake metrics, changed grids/candidates, substituted expected requests or unknown evidence references. This verifier recomputes inspection postprocessing, not original numerical integration. Use `tests/test_inspection_exchange.py` as source evidence; original trajectory correctness needs separate retained integration/convergence qualification.

### F20 — Build visual-only geometry preview

**Integrates:** T07/T27/T36/T38. **Dependencies:** F19.

**Deliver:** A separately labeled optional Bevy preview adapted from `src/csr_polyline_view.py` and `examples/engines/bevy_polyline.rs`. Respect ≤100,000 points/16 MiB, finite geometry and explicit local-model frame. Resolve caller-text `source_result_id` through Ledger before presenting evidence links. Preserve authoritative source coordinates separately from render transforms.

**Reject:** Model coordinates labeled WGS84, drag/transform mutating scientific input, or a preview becoming an admitted measurement. `docs/MICROTOOLS_QUALIFICATION.md` marks the native example UNQUALIFIED; qualify the actual WLS port and accessibility rather than inheriting template status.

### F21 — Integrate evidence and uncertainty interaction

**Integrates:** T35–T38. **Dependencies:** F20; relevant base slices.

**Deliver:** Linked clock, quality, quantity-basis and uncertainty inspector projections informed by `Quality`, `ReconciledTimestamp`, MCUR result budgets and Surface inspection findings. Show reported versus derived values, applicability, availability, exclusions, model versions and verification scope. Reopening is read-only; explicit replay creates a new NCP occurrence without rewriting old availability.

**Reject:** One universal “verified” badge, hidden unknowns, cross-panel cutoff mismatch or a projection action triggering scientific execution. Distinguish cryptographic integrity, attribution, numeric replay, physical plausibility and decision validity; none automatically grants the others.

### F22 — Complete four bounded walkthroughs

**Integrates:** T22–T24/T31/T35–T38. **Dependencies:** F21.

**Deliver:** Four retained acceptance narratives: (1) public-statistics normalization with source-clock/publication/availability distinctions, without sensor calibration; (2) an authorized supplier-measurement fixture with applicable calibration and shared uncertainty; (3) GeoAI corroboration whose score stays a score unless separately calibrated; (4) geometry preview with no logistics route or clearance certification. Exercise the specific functions and gates in F03–F20, not disconnected mock screens.

**Reject:** Synthetic supplier data labeled live, imagery scores converted into physical uncertainty, or optional physical workers blocking the three core public-data products. Include a procurement amendment learned after cutoff and a corridor notice with unknown event time.

### F23 — Run adversarial replay qualification

**Integrates:** T42–T45. **Dependencies:** F22; approved execution scope.

**Deliver:** CPU-first tests spanning `replay_reconciliation`, both `export_result` implementations, `calibrate_v2`, Surface `verify` and canonical Ledger conflict handling. Retain positive/refusal evidence, environment pins, cancellation/crash outcomes, native/WLS identity checks and three offline product dossiers. Include same-number/different-basis and new-execution/same-input cases.

**Reject:** Same-environment determinism represented as cross-platform byte identity, unrun tests counted as passes, or scientific test success treated as independent source authentication. Keep GPU/heavy work blocked until approved and thermally permitted. Missing genuine sources remain explicit product limitations.

### F24 — Deliver merged implementation handover

**Integrates:** T43/T45/T48. **Dependencies:** F23.

**Deliver:** Updated acceptance/migration register for affected T-IDs, the supplemental manifest, license/dependency decisions, optional-worker registry, four walkthrough packets and bounded go/no-go findings. Trace each completion to source function, pinned input, execution and retained outcome; identify owners for unresolved scientific assumptions and source qualifications.

**Reject:** A standalone follow-up claimed complete while base dossiers fail, mandatory physical infrastructure added to public delivery, or handover implying publication permission. Keep C++/Julia disabled. Separate technical correctness, source rights and measured decision usefulness; report blocked claims without substituting forecasts or invented business benefits.

## 5. Cross-cutting acceptance and delivery evidence

### Contract migration without historical reinterpretation

Changes introduced at F03–F08 require explicit schema migration rules before new writes. Keep old payloads and native hashes intact; attach new interpretations as versioned assertions. Do not reinterpret missing legacy correlation as declared independence or a legacy timestamp as system availability. Migration may identify a record as insufficient for a newer calculation while leaving its original evidence readable. Record which query version selected each result and which missing fields prevented a transformation. A migration test must reopen an older investigation unchanged, then offer a separately identified enriched view rather than silently replacing it.

### Scientific prerequisites are user-visible decisions

Each optional operation should expose a compact readiness record: requested purpose, input quantity/frame, eligible interval, evidence references, model and approximation policy, missing prerequisites, and allowed output claim. This is not an extra approval screen for every safe calculation; it is a semantic gate that prevents an inapplicable computation. A refusal should state whether it concerns transport, missing evidence, physical applicability, numerical validity or an unsupported inference. Retain the raw observation and a useful public-data view when the optional correction refuses. Do not manufacture a calibrated substitute simply to keep a chart populated.

### Replay has two distinct questions

First ask whether the retained request and pinned computational policy reproduce the claimed derived output. Then ask whether the underlying source, calibration, frame and scientific assumptions justify using that output for the proposed decision. Numerical replay can answer the first question without answering the second. Surface postprocessing replay is narrower still: it does not rerun trajectory integration. Keep these scopes explicit in acceptance artifacts and inspector labels. Empty independent-verification references remain empty, not an implicit pass. A successful replay cannot backdate when the original decision maker could access a model or result.

### Required evidence package for each enabled worker

Deliver the exact request bytes, native response, WLS envelope, operation/provider/version, environment lock, input and dependency hashes, numerical policy, limits, execution occurrence, result identity and scoped verification findings. Include one valid fixture, malformed ingress, scientifically inapplicable input, unavailable evidence, cancellation and deterministic replay cases. Where an operation is intentionally not enabled, deliver the registry entry, reason and exclusion tests instead of claiming numerical qualification. Private CI uploads, source redistribution and external reviews still require the applicable authorization; packaging is not permission to send.

## 6. Completion standard

The follow-up succeeds when broad evidence semantics improve all three products and eligible scientific calculations can be invoked transparently without exaggerating their scope. Every admitted derived assertion must explain its source, transformation, applicable model, dependency availability and uncertainty status. Optional means the operation can be unavailable without falsifying a result or disabling unrelated products, not that its enabled path may evade qualification.

Deliver the merged plan and retained evidence to the user privately. Implementation approval, source access, resource-intensive tests, external sharing and release remain distinct decisions. Neither this work order nor its manifest authorizes them.
