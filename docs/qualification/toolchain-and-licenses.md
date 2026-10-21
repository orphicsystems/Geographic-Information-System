# Qualified development matrix and licensing inventory

**Authoritative inventory:** [license-inventory.json](license-inventory.json), byte-checked against the vendored LICENSE files. This section supersedes the contradictory cells below. No root LICENSE is chosen here. That decision remains the owner's.

FrameMapper `adapters/framemapper/LICENSE` is GNU GPL-3.0. It is not AGPL-3.0. A later note called that vendored text AGPL. The heading was re-read: GNU GENERAL PUBLIC LICENSE, Version 3, 29 June 2007. The only Affero wording is GPL section 13, which is not the grant. NCP `adapters/vendor/ncp/LICENSE` and Recompiler `adapters/vendor/recompiler/LICENSE` are AGPL-3.0. `docs/reference-inventory/planned-manifest.json` records those three under `github.com/notationsystems` repositories. That is the documented origin. Ownership confirmation remains an owner decision. Ledger `adapters/vendor/ledger` and the nested SCOUT tree `adapters/vendor/data-intake/vendor/scout-retrieval-agent` have no LICENSE, COPYING, or NOTICE file. Their permission is unlicensed/unknown, and redistribution stays blocked. Selected code from all five is vendored. An earlier table said that code had not been copied. Those sentences are withdrawn.

`requirements.hashed.lock` pins 14 distributions, each with one sha256. `docs/qualification/current/wheelhouse.json` lists 13 wheels. pypdf is the fourteenth lock pin and is not a wheelhouse.json entry. The earlier "all 12 wheel files", "wheelhouse contains 14 distributions", and "pins versions, not hashes" sentences are withdrawn.



Observed environment: Linux x86_64, Python 3.12.14, Node 24.19.0,
Rust/Cargo 1.90.0. Native Bevy 0.17.2 resolves Bevy subcrates 0.17.3 through
the committed Cargo.lock; bevy_egui is 0.38.0 and egui is 0.33.3. This is a
tested selected matrix, not a claim that these are the latest versions.

The registry support table confirms Bevy 0.17 with bevy_egui 0.37–0.38:
https://docs.rs/crate/bevy_egui/0.38.0 . The packaged Bevy 0.17.2 screenshot
example guided the native capture harness. Both native Bevy UI node/text
construction and an egui evidence grid were executed on the CPU. Egui was
selected for the initial dense evidence table, selectable rows and text panels.
That comparison did not establish assistive-technology support.

Cargo check, native build, CPU semantic/UI-input tests and a short 1440×900
software Vulkan walkthrough were executed. No physical GPU, endurance run,
performance target, Windows/macOS or browser/WASM qualification is asserted.
The software-rendering package metadata/hashes are in software-renderer.json.
Xvfb uses a transient authenticated display and is stopped by the harness.

| Reference | Boundary in this checkpoint |
|---|---|
| Estimator Bench / Apache-2.0 | `adapters/vendor/bench/LICENSE` is Apache-2.0. Code is vendored. The earlier claim that no code was vendored is withdrawn. |
| Globe / GPL-3.0 | Source-reviewed; original view/recheck/scene tests executed; WLS semantic tests separately implemented. No Globe tree is vendored under `adapters/`. |
| FrameMapper / GPL-3.0 | `adapters/framemapper/LICENSE` is GNU GPL-3.0, not AGPL. The industrial quality validator is vendored. The earlier claim that no code was copied is withdrawn. |
| Recompiler / AGPL-3.0 | `adapters/vendor/recompiler/LICENSE` is AGPL-3.0. Code is vendored. The earlier claim that no code was vendored is withdrawn. |
| RustGIS / Apache-2.0 | `adapters/rustgis-geom/LICENSE` and `adapters/vendor/rustgis-cog/LICENSE` are Apache-2.0. Geometry code is vendored. The renderer stays excluded. |
| GeoAI / MIT plus model/data terms | No GeoAI LICENSE is vendored under `adapters/`. No model, Torch/GDAL environment or imagery is activated. |
| Data Intake / Apache-2.0 | `adapters/vendor/data-intake/LICENSE` is Apache-2.0 and selected runtime code is vendored. The nested SCOUT tree has no LICENSE. |
| NCP / AGPL-3.0 | `adapters/vendor/ncp/LICENSE` is AGPL-3.0 and code is vendored. |
| Ledger | `adapters/vendor/ledger` has no LICENSE. Selected source is vendored. Permission is unlicensed/unknown. Distribution remains blocked. |
| SCOUT | `adapters/vendor/data-intake/vendor/scout-retrieval-agent` has no LICENSE. Permission is unlicensed/unknown. Redistribution remains blocked. |

Original WLS source remains private development content. No new public license
or combined distribution permission is granted here. Upstream numerical code
and assets remain in their own references. Process separation is not treated
as an automatic GPL/AGPL exemption.

`rust-dependencies.json`, Cargo.lock, package-lock.json and requirements.lock
record the selected dependency versions. Built-in egui fonts follow their
packaged notices. No external map tiles, imagery, icons, models or fonts are used.
The synthetic text and schematic geometry were authored for this fixture.

`requirements.hashed.lock` pins a sha256 for each listed distribution. A reproducible offline distribution remains T43 work. No CI
workflow was activated and no install-time scripts were enabled for npm.

## Current continuation (supersedes earlier integration inventory)

Selected native DAF/SCOUT/NCP/Bench/Recompiler/Ledger modules now have private local
integration evidence. Exact unchanged source selections, notices and hashes are under
adapters/vendor and docs/reference-inventory/vendored-runtime.json. RustGIS geometry
and FrameMapper's industrial quality validator are also retained unchanged with notices.
No full upstream desktop/web application was imported. Ledger and the pinned SCOUT
tree have no reviewed root licence; distribution/deployment clearance remains open.

Node dependencies now pin MCP SDK 1.32.1 and esbuild 0.28.2 after the audit fixes,
plus PGlite 0.5.8, drizzle-orm 0.45.2 and zod 4.4.3. Python adds numpy 2.4.3 for the
actual NCP contract runtime. requirements.hashed.lock and current/wheelhouse.json bind
the 14 lock pins and the 13 wheelhouse.json entries named above. These bytes were installed offline in a source-only
copy. This is one-platform reproduction with provisioned caches, not universal portability.
Private manual CI is configured but no runner execution is claimed.

## PDF and environment continuation

The additive static PDF operation pins pypdf 6.21.1 (BSD-3-Clause), exact wheel
SHA-256 and all 59 installed Python source files. Its notice is retained in
`pypdf-LICENSE.txt`; no PDF renderer, OCR or implicit model dependency is enabled.
The wheelhouse file lists 13 wheels. The hashed lock lists 14 pins, including pypdf. Current
qualification receipts distinguish this checkpoint from older counts above.

The current cloud machine builds and tests the full Rust workspace, including
Bevy, without requiring a new X11 development package installation. Browser
observations use explicit Chromium 154.0.8037.57 and CPU SwiftShader. External
Playwright 1.64.1 is a development observation tool, not an application dependency.
Physical GPU, supported-hardware performance and named accessibility observations
remain unqualified. Reusable environment configuration is saved separately from
runtime validation and requires publication through the environment UI.
