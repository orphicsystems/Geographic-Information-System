# Selected FrameMapper economy runtime

This is a bounded inspection of an explicitly proposed economy state. Durable
inputs, evidence bindings and results remain native Ledger records; execution and
result identities remain native NCP identities. The worker does not admit entities,
choose a provider, write to canonical storage or import any freight command route.

`adapters/framemapper/upstream/types.ts` is an unchanged, source-hashed migration
from REF-03. The selected pure exports are `validateState`, `measurementClassOf`
and `toKtPerYear`. Seven vectors were evaluated against the original module and
are retained in `fixtures/framemapper/economy-rule-vectors.json`. They check native
schema/referential sanity, not physical truth or authenticated provenance.

`wls.framemapper.inspect-state.v1` is a fixed NCP registry entry. A trusted local
build bundles only ten pinned source files with esbuild 0.28.2. The receipt binds
Node 24.19.0, its executable hash, the exact import closure and bundle bytes. The
host verifies those pins before each invocation. It runs fixed JavaScript with
JIT disabled, bounded V8 heaps and the existing CPU/memory/wall/I/O process limits.
No request can choose a module, URL, path, command or higher resource allowance.
The existing JSON numeric policy, including signed zero, applies at both edges.

The retained snapshot schema is `wls.retained-framemapper-economy-input.v1` with
`state` and `bindings`. Each distinct proposed record ID must bind to at least one
retained dependency. Shared bindings remain shared evidence; they do not add
independent sources. The input's admitted qualification must explicitly scope its
record ID and product. Availability is bounded at the requested cutoff and current
access is checked before execution and after retention. A fixed local owner command
is available as `tools/inspect_framemapper.mjs`; it is absent from UI/MCP read tools.

Outputs preserve upstream issues, proposed IDs, unresolved records and source
declarations. Price and stock observations are separate from physical rates. Unit
scaling to kt/year retains the declared mass basis; missing basis stays unspecified,
gross/metal conflicts and unknown units stay unusable, and overflow refuses a
magnitude. No contained-metal conversion, confidence promotion, source truth,
capability, shipment or decision acceptance follows from these outputs.

The original Globe replay captures and full genuine product composition remain open.
Selected industrial/scene metadata and persistent scientific verification extensions
are scoped below; they do not qualify all upstream workflows.

## Industrial representation and retained scene metadata

Two additional fixed operations extend the same compiled worker:
`wls.framemapper.inspect-industrial.v1` and
`wls.framemapper.inspect-scenes.v1`. The ten-file import closure is pinned in
`framemapper-build.json`; no collector, upstream source-registry owner, carrier,
web API, script loader or remote asset client is bundled.

Industrial context is assembled by `services/pipeline/industrial.mjs`, never
accepted as trusted context from UI/MCP callers. Each admitted
`wls.industrial-evidence.v1` document names its original artifact, a versioned
Ledger source profile and exact dependency references. All three have scoped
retained rights, including access and `industrial-representation-inspection`
purpose, at both the historical cutoff and current use. The receipt clock is
bound to the original artifact capture. A derived record cannot omit a classified
dependency, substitute an unqualified source profile or launder a person leaf.
The upstream validator still returns fixed REPRESENTED/REJECTED outcomes; rejected
representations can be retained within completed native NCP executions. That does
not turn them into accepted industrial assertions. Fifty-eight unchanged upstream
cases are bundled only for tests; they are excluded from the runtime closure.

The scene adapter changes only three module imports in the original
`stacScenes.ts` body. The original-body digest and nine original-module synthetic
vectors are retained and compared. A transient source view comes from an admitted
source-profile record and is cleared after each synchronous invocation. It creates
no persistent source registry. The Ledger bridge limits a retained page to 32 KiB;
this is a qualified narrower profile than the upstream 4 MiB parser. Strict UTF-8,
duplicate-key, finite-number and depth checks run before the native parser.
Qualified source, artifact and query records require `scene-metadata-inspection`
purpose. No URI in STAC links/assets is followed or projected into a fetch command.

Native `knownAt` fields in the upstream scene report mean receipt time only.
They are preserved as upstream semantics, separately labeled, and never substitute
for WLS availability/admission. The service requires the entire retained record
closure before the requested cutoff. Scene bounding boxes remain envelope candidates,
cloud percentages remain scene-level metadata, and pixels read remains zero. A
report's upstream invocation reference is distinct from the surrounding native NCP
execution/result IDs. Genuine STAC access/rights, pixel preparation, imagery models,
qualified overlays and complete original Globe industrial replay remain open.

Local owner entry points are `tools/inspect_industrial.mjs` and the exported
`inspectScenesRetained` function. They require exact retained inputs, an explicit
execution author and conditions; no frontend or read MCP route can invoke them.
