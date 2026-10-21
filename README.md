# World Logistics System

## Required product scope

WLS covers maritime/international trade (AIS and port calls, terminal twins, routing/resilience, chokepoints and port hydrography), agriculture, infrastructure/asset twins, coastal/inland hydrography, GNSS, land valuation and Earth/Atmospheric Science, meteorology, climate and advanced geomatics, alongside the original materials, inland corridor and procurement investigations. Maritime is the first implementation priority; these are required capabilities, not optional opportunity ideas.

See the [current scope/work orders](docs/work-orders/README.md), [required expansion](docs/work-orders/WLS-Product-Scope-Expansion-2026-10-21.md) and [195-row combined register](docs/work-orders/WLS-Expanded-Task-Register-2026-10-21.csv). Scope inclusion does not claim implementation or acceptance; X01/X03/X06 are partially engineered and the other X jobs are planned. See the [multidomain architecture](docs/architecture-multidomain.md).


Private Materials and Logistics Data Intelligence System, repository ID **1424870323**
(`notationsystems/World-Logistics-System`).

The implementation now includes native Data Intake capture/checkpoint bindings,
Ledger retain/admit/readback integration tests, registered NCP process workers,
materials/corridor/procurement analyses, retained offline dossiers, read-only API/MCP,
a bounded RustGIS geometry worker and a native Bevy investigation application.

**The complete T01–T48 acceptance chain remains open. Operational release is NO-GO.**
Actual source acquisition and canonical service qualification, genuine-source dossiers,
full raster/geometry operations, GeoAI inference and evaluation, complete native
product workflows, hosted CI and decision usefulness are not established. Implemented
parts and remaining engineering are separated in the task ledger; tests do not promote
synthetic records into genuine evidence.

The Bevy application provides a schematic map/globe projection, record search, linked
selection, clock/evidence inspection, availability counts and lineage detail. Its HTTP
projection remains explicitly synthetic. The three offline dossiers execute real NCP
operations over author-owned test inputs and reopen without executing again. They are
not canonical Ledger admissions or source-backed product qualification.

Data Intake (`daf`/SCOUT), Ledger and NCP (`ciw`) retain acquisition, admission and
execution ownership. Selected unchanged upstream runtimes preserve their namespaces,
source hashes and notices. No replacement canonical journal is introduced.

- [Current status index](docs/status/current.md)
- [Qualification report checkpoint, not the current index](docs/qualification/report.md)
- [All 48 task dispositions](docs/task-ledger.md)
- [Private operator and reproduction runbook](docs/operations.md)
- [Governing work order](docs/work-order.md)
- [Architecture](docs/architecture.md) · [Contracts](docs/contracts.md)
- [Remaining integration gates](docs/integration-gates.md)

```
npm run serve
cargo run --locked --offline -p wls-dashboard
# Or connect a local client to the read-only stdio server:
npm run mcp
```

The MCP reads expose projection, evidence, retained dossier, analysis and scoped
findings. They cannot collect sources, admit records, execute workers, bid or send.

No public deployment, paid feed, new credential, outbound notification, physical GPU
work, custom C++ provider or Julia runtime is enabled. GeoAI activation fails closed
without qualified local imagery, model/weights, masks and grouped evaluation labels.

Measurement/time/scientific follow-up: [bounded implementation handover](docs/followup/handover.md), [F acceptance](docs/followup/acceptance.md), and [MapLibre reference/contract preparation](docs/map-workbench/status.md). The full T/F/M release remains NO-GO; retained synthetic views do not establish genuine-source or operational authority qualification.

The current product/search extension adds atomic retained retrieval publications,
read-only browser/native D1 text search, exact-support revision comparisons and a
separately named non-learned CPU imagery baseline. The actual Chromium walkthrough
is now exercised, in addition to native software rendering. [Closeout engineering
and remaining acceptance](docs/qualification/closeout/report.md) distinguishes these
checks from genuine products, trained GeoAI and complete D1/release qualification.
