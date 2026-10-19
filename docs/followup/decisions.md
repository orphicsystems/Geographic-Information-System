# Supplemental implementation and applicability decisions

The F01–F24 implementation extends the original T01–T48 plan. The initial stack and three product charters remain unchanged. Core time, quantity, quality, dependency, uncertainty, migration and read contracts are mandatory. ClockSync, MCUR, Metrology and Surface kernels are optional. Public datasets do not acquire sensor calibration merely because they contain numbers. Disabled or unavailable providers leave all three original dossiers readable. C++ and Julia remain disabled. No public deployment, new credential, paid source or outbound report is included.

## Frozen references and runtime

The companion supplemental manifest and `reference-inventory/received-verification.json` bind the four received ZIPs, sizes, ZIP comments and extracted file fingerprints. ZIP comments are unauthenticated metadata. `reference-inventory/vendored-runtime.json` identifies 78 unchanged selected source/metadata/license files. The original six-reference manifest and 73-file runtime inventory are unchanged. Each supplemental distribution retains its own LICENSE; Calibration's NOTICE.md is retained. No ClockSync NOTICE was present. MPL source files remain verbatim with their notices. Metrology's file receiver is present as upstream source but is never a WLS storage or admission binding.

The actual shared environment is Python 3.12 with NumPy 2.4.3, pinned by the existing hashed requirements lock and executable/runtime fingerprints. This satisfies these four dependency floors; it does not qualify other environments. Workers pin all selected source bytes, WLS wrapper files and Python executable before each call. No new Python package or moving upstream branch is installed. RustGIS is the existing reference; the additional geolibre archive is inventoried outside the selected four-reference scope and has no enabled provider.

## Authority and optional registry

| Operation | Native implementation | Scientific input and permitted output |
| --- | --- | --- |
| tbrt.affine-clock-reconcile.v1 | tbrt.clock + strict cli.reconcile_payload | Explicit source/reference/reboot domains, positive supplied skew, Ledger-resolved synchronization declarations, ordered joint covariance; first-order time coordinate and replay, no trusted time or synchronization service |
| mcur.affine-first-order.v1 | mcur.core.calibrate | Independently resolved observation/profile/serving record, half-open acquisition applicability, exact quantities/units, range/environment and full [x,g,b] covariance; six signed first-order budget terms, no supplier/laboratory qualification |
| rci.calibrate.v1 / v2 | instrument_chain.ciw_adapter / ciw_adapter_v2 | Independently resolved raw batch, assembly, installation and profile; original raw bytes, shared parameter/raw/residual covariance; v2 declares included/excluded/represented coverage and never physical completeness |
| wls.uncertainty-budget.v1 | Budget, from_record | Explicit off-diagonal correlations including declared zeros; recomputed LPU totals. Type B CPU Monte Carlo is capped at 4096 draws. Type A Monte Carlo remains refused, including low degrees of freedom |
| wls.surface-integrate.v1 | built_in, integrate_path → integrate_guarded, TransferMap, assess_route | Six analytic built-ins (native `saddle` is hyperbolic paraboloid), finite local chart subset, RK4, explicit units/frame, two grids and tolerance. Sampled first-order model, not terrain, freight routing or continuous clearance |
| wls.surface-inspect.v1 / verify.v1 | inspection.evaluate / verify(report, independent expected_request) | Native request/record/report schemas; complete canonical recomputation. Verification UUID is separate; replay covers postprocessing, not trajectory integration or source authenticity |

`scientific.register` receives a trusted Ledger resolver and bounded host from setup. Request files cannot choose paths, code, devices or a resolver. All providers create actual native NCP execution/result occurrences. There is no second execution journal or canonical record store. Ledger retains admission and evidence authority. The shipped corpus is an isolated test database of documented, author-owned synthetic declarations; it is explicitly **not production admission of physical observations**. Production source bindings remain unconfigured and fail closed.

Observation identity excludes delivery metadata. Original bytes are compared before duplicate suppression. Retransmission adds no sample or fresh availability. Different bytes under the same observation ID produce a separately admitted conflict document containing the incoming bytes and both digests; neither candidate becomes an automatic winner. Native immutable transaction conflict handling settles concurrent admission races. Source byte retention is local, not independent WORM storage.

## Numerical policy matrix

| Worker | Native covariance rule | WLS treatment |
| --- | --- | --- |
| MCUR | Exact symmetry and exact rational principal minors of supplied binary64 numbers; representability guards | No clipping, jitter, rescaling repair or replacement tolerance |
| ClockSync | Exact symmetry, zero-diagonal row rule, normalized-correlation eigenvalue roundoff bound | Preserve native policy, ordered [device time, skew, offset]; inclusive clock interval |
| Surface | Native symmetry/normalized-correlation tolerances and representability rules | Tiny asymmetry can have a different native disposition from MCUR/ClockSync; input is not repaired by the wrapper |
| Metrology / Budget | Native covariance and full correlation validation | Full declared batch covariance retained; absent off-diagonal budget declarations refused by WLS rather than defaulted to zero |

Singular-valid, tiny-asymmetry, zero-diagonal/nonzero and mixed-scale indefinite fixtures execute each selected validator. A PSD pass says nothing about empirical adequacy. Repeated readings cannot average away a shared zero uncertainty. RCI→MCUR conversion uses H=[[1,0],[-z,-s]] with raw cross terms; residual/inter-record information cannot be silently dropped. Transform lineage rejects the same correction applied again.

## Identity and SET compatibility

Original source bytes, native payload mapping bytes/digests, upstream native digest fields, outer WLS digest, input digest, native NCP execution/result IDs and verification UUIDs are distinct. Worker output bytes are retained exactly; mapped native payload bytes have an explicit serialization policy. JavaScript must not parse/reserialize native source artifacts before retaining them: `1` and `1.0` can have different native hashes. WLS binary64 canonicalization is separate. Caller-supplied revisions remain unattested.

Both native `export_result` functions are tested against the existing base Bench validator. The tested result-artifact.v1 shape is compatible in this environment, including snapshot detachment and execution-specific result IDs. This is a **local contract compatibility probe**, not installation or attestation of optional SET revision bd261a765281a95312f7c91a3857233476294c5b. The original base archive metadata a50f5eabd808f9672dd411cca4f3d7f1218d63d9 remains unchanged. Production export activation against the separate optional pin remains disabled until that exact dependency is supplied and qualified. No blind SET upgrade occurs.

Surface engine diagnostics round to 12 significant digits and map nonfinite diagnostics to null. Strict inspection evidence uses full-precision UTF-8 and refuses nonfinite values. WLS uses explicit finite local chart subsets for exchange instead of silently replacing unbounded chart coordinates or scientific arrays with rounded diagnostics. Rehashed false metrics do not pass verification.

## Availability and migration

New v2 assertions never replace old bytes, native hashes, saved cutoffs or interpretations. The original three packet digests remain linked and readable. Missing legacy covariance is unknown, never independent. Missing legacy time is unknown, never system availability. `legacyContext` creates a separately identified read assertion bound to projection/cutoff/selection. An enriched assertion has a new identity and records what fields are missing. KnownAt alone is not an availability proof.

Dependency selection traverses resolved dependencies, rejects cycles and unknown/late availability, distinguishes current serving approval from historical numerical applicability and refuses uncertain interval boundaries. MCUR validity is [from,until); ClockSync device endpoints are inclusive. A derived result is available no earlier than every dependency and successful completion. Retained fixture inspectors show **input cutoff, result usable time and view cutoff separately**. New replay cannot backdate a saved result. Ledger's millisecond serving index rounds a finer completion forward, while original result bytes remain unchanged.

## Limits and exclusions

The host enforces a stricter 1 MiB input/output, depth 32, 1 GiB memory, 10 CPU seconds and 15 wall seconds by default. Metrology is additionally capped at 128 observations; Surface integration at 128 coarse / 256 fine steps, length 4 model metres, six built-ins and no arbitrary executable surface. Native inspection's 16 candidates/4096 samples remain enforced. No compressed archive is accepted by the execution ingress, so decompression is not implicit. The extraction gate has separate path, symlink and expanded-size limits. Cancellation, crash and invalid output are non-success outcomes. Subprocess limits are not an OS network sandbox; only pinned trusted code runs.

The Bevy port uses a separately labeled local-model preview, maximum 100,000 points with a stricter 1 MiB/depth-32 read limit (within native 16 MiB). f64 source coordinates remain unchanged; fitting them to the viewport is a render transform. Native template qualification is not inherited. A retained actual Ledger result-document readback binds the preview evidence link. Arbitrary caller text cannot gain that link. The accessible coordinate table and keyboard disclosures accompany the preview. No drag action writes scientific inputs.

Genuine sources, permissions, model/imagery/label bundles, hosted CI, hardware performance and measured decision usefulness retain their base gates. GPU/heavy tests are not run; the existing ≥80°C/missing-telemetry fail-closed policy is unchanged. No technical test grants source rights, authenticity, accredited metrology, logistics safety or publication permission.
