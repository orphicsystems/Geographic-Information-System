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
build bundles only five pinned source files with esbuild 0.28.2. The receipt binds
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

The full industrial/scene migration, original Globe replay captures, genuine product
composition and independent scientific verification remain open.
