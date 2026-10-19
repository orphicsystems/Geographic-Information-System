# Retrieval scope and historical rights corrections

This continuation extends the existing recorded reader, native Ledger/NCP path and
Rust kernel. It adds no admission owner, execution journal or model service.
It does not close the full D1 or release gates.

Four failures were reproduced before correction:

| Failure | Corrected behavior | Regression |
|---|---|---|
| JavaScript serialized `-0` as `0`, invalidating an otherwise valid frozen snapshot | Kernel IPC uses the existing lossless WLS JSON transport; the native digest policy is unchanged | Actual Rust kernel accepts the original signed-zero snapshot and distinguishes its positive-zero counterpart |
| Retrieval accepted a purpose absent from the source qualification | Source purpose grants are checked before lexical statistics or kernel execution, and are retained in delivery guards | Independent source-scope fixture refuses forbidden purpose with zero kernel calls; the persistent Ledger test covers the same boundary |
| A currently valid permission could authorize an earlier cutoff before its effective start | Each required source action must satisfy both the historical input cutoff and current permission time | Persistent source rows refuse at 01:08 for a 02:00 rights start, and become eligible after that start |
| The three-hop cap could return complete with no witness for a four-hop plan | A live automaton frontier cut by the cap reports partial | Four-hop chain is partial; the corresponding exact three-hop query remains complete |

Purpose is not supplied by a frontend as an authorization assertion. The source's
retained qualification must explicitly allow it. A fixed owner-configured reader
purpose additionally limits every request to that scope. An occurrence and its
projection retain the execution purpose separately from native result seals.
Unknown purpose grants refuse. Legacy product-only qualifications continue to
support their existing product-scoped reads; they confer no explicit D1 purpose
grant. Restricted qualifications cannot be read through an unscoped legacy route.

The local read launcher accepts its retained plain projection-ID map, or this
additive owner-authored binding manifest:

```json
{
  "schema": "wls.recorded-reader-bindings.v1",
  "projectionRefs": {"corridor": "an-already-admitted-projection-id"},
  "purpose": "an-explicitly-qualified-purpose"
}
```

The launcher only opens already admitted records. This manifest does not grant
rights, change qualifications, execute a worker or create credentials.

Access-bound registry dependencies join the frozen prerequisite closure. Their
record scope, historical permissions and current purpose/access gates must pass
before retrieval features are produced. Empty normalized documents also retain
source bindings, so permission expiry blocks a cached zero-row delivery. Revocation
blocks existing results and candidate artifacts without rerunning the kernel.

The graph fix is conservative: a frontier at the hop cap with further automaton
transitions reports partial even if an unexamined continuation would later prove
empty. It cannot support an exact negative outside the bounded search.

Targeted checks cover the actual Rust IPC, persistent Ledger/NCP reads and isolated
scope/expiry fixtures. Production authentication and entitlements, full typed AST,
domain relations, model qualification, durable index/result publication, adjudicated
retrieval benefit, genuine product dossiers and complete release acceptance remain
open. A protocol or fixture pass does not establish those results.
