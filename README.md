# World Logistics Systems

Private implementation checkpoint for the **Materials and Logistics Data Intelligence System**.
Repository identity: **1424870323**, currently `notationsystems/World-Logistics-System`.

**The full T01–T48 work order is not complete.** This checkpoint provides a built
and tested offline Bevy investigation application, a bounded JavaScript fixture
service, versioned contracts, cross-language conformance checks, source-reference
verification and independent source-rights gates. All displayed data is explicitly
synthetic. There is no production release, genuine-source integration or deployment.

The application links a schematic map, result table, cutoff control and exact
fixture evidence inspector across materials, corridor and procurement views.
Late usability, amendment history, stale responses, missing evidence, restricted
display, unsupported knowledge queries and read/write separation have tests.

The existing Data Intake, State Ledger and NCP remain the owners of acquisition,
canonical admission and execution. Their runtime integration is unfinished;
this repository does not replace them with a local journal or execution engine.

- [Run and reproduce](docs/runbook.md)
- [Executed checks and limits](docs/qualification/report.md)
- [All 48 tasks and current dispositions](docs/task-ledger.md)
- [Governing consolidated work order](docs/work-order.md)
- [Architecture and authority boundaries](docs/architecture.md)
- [Three product charters](docs/product-charters.md)
- [Contract profile](docs/contracts.md)
- [Integration gates](docs/integration-gates.md)
- [Toolchains, dependencies and licenses](docs/qualification/toolchain-and-licenses.md)

Quick start after installing the pinned dependencies:

```sh
npm run serve
# In another terminal:
cargo run --locked --offline -p wls-dashboard
```

No custom C++ provider, Julia runtime, GeoAI model, source credential, paid feed,
outbound notification, public CI workflow or external delivery is enabled.
