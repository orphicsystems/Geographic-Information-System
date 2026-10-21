# Full-system refit for the commercial canonical data product

The [commercial R01–R12 execution ledger](commercial-execution-packages.md) refits every package’s scope, dependencies, deliverables and acceptance tests. Execute in that order; retain every unresolved obligation and original task. Independent preparation is not ordered acceptance.

Read [the dated owner decision](adr/20261021-canonical-data-vendor.md) and
[agent startup guidance](../AGENTS.md). This maps the full existing implementation
to the commercial system; it does not delete tasks, capabilities or shared sources.
The generated [module and symbol inventory](vendor-refit-inventory.json) binds
actual source paths, fingerprints, owners, interface declarations, retained behavior,
migration requirements and regression suites. Python declarations use AST; other
language declarations are lexical, with complete selected-file coverage rather than
a claimed complete call graph. The original 18 MapLibre references and all selected
upstream runtime manifests remain separately authoritative and linked there.

| Capability and owner | Product responsibility and interfaces retained | Refit/migration work | Regression evidence |
| --- | --- | --- | --- |
| Data Intake / DAF / SCOUT | Source transports, attempts, extraction, attachment quarantine, normalizers, retries/checkpoints | Bind captures, source versions, missingness and permitted actions into releases; genuine-source qualification remains open | `tests/test_source_*.py`, attachment/intake tests |
| Ledger adapters | Immutable artifacts, assertions, rulings, ancestry, rights, correction records; `persistent-ledger.mjs` | Retain native authority; add release documents and cold verified recovery; production topology/identity/backup acceptance remains open | Ledger/persistent-pipeline/recovery tests |
| NCP / CIW | Registered domain/science analyses, durable attempts, cancellation, diagnostics, original result seals and replay | Product releases reference exact original occurrences; no read-triggered execution or second execution journal | Native attempt/replay/diagnostic and product-execution suites |
| Materials / TRADEWIND | Versioned PE profile, classifications, quantities, uncertainty, concentration/missingness | Deliver Canada-import HS3901 data with source lineage; preserve historical PP and reject grade/stock inference | Material-profile, premise and product-analysis tests |
| Corridor and procurement | Direction/mode/effective clocks, chronological changes, procedure/lot/version/amendment/cancellation identities | Release coherent conditions and requirement changes; preserve gaps and contradictory evidence | Corridor-track, procurement-revision and product suites |
| Identity / FrameMapper / review | Provider keys, stable canonical IDs, rival assertions, reviewed identity/classification/relationship decisions | Versioned releases bind reviewed projections separately from source assertions; test merge, split, reversal, conflict and historical reopening | Recorded-packet and industrial-data-release tests |
| Verification and provenance | Native lineage, exact source spans, named assessment dimensions/methods/evidence | Show precisely checked targets and unknowns; byte integrity is not semantic truth; independent labels remain required | Lineage/packet/source-support and verification tests |
| RustGIS / GeoAI / spatial | CRS/datum/resolution, bounded geometry/raster operations, source/model/mask/preparation lineage | Preserve all spatial/modeling functions; connect qualified relationships and comparability evidence to release revisions | Spatial, geometry, imagery and Rust suites; GPU/imagery gates retained |
| Bench / Recompiler / ClockSync / Calibration / Metrology / Surface | Native digests, distinct numeric policies, units/covariance, applicability, declared references and bounded models | Keep all scientific capabilities; attach applicable methods/results and explicit unavailable reasons to data verification | Scientific, retained Bench/Recompiler, uncertainty/time and native-worker suites |
| Retrieval / Petgraph / query API | All eleven bounded AST tags, lexical/exact/vector-profile operations, temporal/spatial reads, science, manifests, paging and packets | Retrieve exact product snapshots and reconcile evidence without hidden writes or unreviewed semantic links | Retrieval, paging, retained-science/packet and cross-language golden suites |
| MapLibre / Bevy / shared controls | Linked map/graph/chart/timeline/table/evidence, accessibility, saved views, annotations/narratives | Keep both clients as review, explanation and consumption surfaces for the maintained product; do not replace them or omit partage | Browser/native contracts, lifecycle, saved/review-time and client walkthrough suites |
| Product packets / release delivery | Existing native packets, rights/purpose/revocation fences, export previews | Versioned schema, changes, quality and exact recomposition; enforce customer redistribution/commercial-use gates; no sender is enabled | Recorded/retrieval packet and industrial-data-release tests |
| Operations / installation / recovery | Exact locks/runtime pins, private packaging, qualification, local ownership and restore | Independent CI config, clean installation, cold verified restore and failure tests; independent host/production acceptance still required | Full pinned CPU suite, installer and cold-backup tests |
| Evaluation / research | Retrieval/grouped benchmarks, baseline definitions, source/rights/license inventories | Measure freshness/coverage, consequential changes, false links, citation coverage, reproducibility and user value; test moat/demand hypotheses | Evaluation arithmetic/contracts; genuine independent human observations still missing |

## Implemented versus still to qualify

Existing native authority, three domain functions, bounded eleven-tag retrieval,
scientific/spatial paths and both clients are retained. The local continuation adds
cold backup/restore and a versioned industrial release projection over existing
native packets, review/FrameMapper records and scoped verification. Its focused
and complete-suite evidence is recorded separately; synthetic fixtures do not
establish genuine-source or customer readiness. The workbench is not the scope limit.

The cold restore verifies native rows before create-only publication, preserves
revocation and omits UI session capability. The release layer provides stable
content-addressed release identity, predecessor references, selection changes and
review transitions, source assertion references separate from reviewed projections,
quality/missingness/freshness and rights-controlled export preparation. Purpose is
propagated through the existing FrameMapper and packet paths rather than adding a
parallel permissions model. No external delivery occurs.

Still open: genuine source/admission evidence for the bounded PE/corridor/procurement
release; independently reviewed entity/relationship truth and semantic citation
judgments; broader ontology/concordance and customer-specific delivery/entitlement
requirements; independent CI/host/storage/identity/recovery qualification; source/code
rights decisions; measured customer value. These are work items with explicit
acceptance inputs, not reasons to remove existing engineering functions.

All T01–T48, F01–F24, M01–M32 and 32 D1 sections retain their original history and
uncompleted obligations. `tools/audit_orders.py` refreshes document fingerprints
without promoting acceptance. `tools/inventory_vendor_refit.py` refreshes the module
inventory; source changes require rechecking interfaces, migration work and tests.
Keep implementation evidence, proposed work, hosted execution and production
qualification distinct. No task is closed by this refit document.
