# Retained scientific result reads

`recordedReader` accepts optional trusted constructor configuration:

```js
scientificPins: [{
  product: 'materials',
  projectionRef: 'owner:admitted-projection',
  purpose: 'owner:declared-read-purpose',
  inputCutoff: '2026-10-19T00:00:00Z',
  occurrenceRefs: ['wls:ncp:execution-<32 lowercase hexadecimal characters>'],
}]
```

Each pin must match the reader's product projection and explicit purpose. The
scientific request and projection must have exactly the same input cutoff. Pins
are copied at construction and cannot be added through request arguments.
They express an owner-configured association. They do not prove that the
scientific result was mathematically derived from the product's observations,
or make its units, frames, covariance or physical claims compatible.

The existing `tools/run_recorded.mjs` launcher accepts a local
`wls.recorded-reader-bindings.v4` manifest with exactly `schema`, `projectionRefs`,
`purpose`, `domainRefs`, `spatialAssetPins` and `scientificPins`. Empty arrays keep
unused capabilities unconfigured. Version four has a 128 KiB manifest bound;
the legacy unversioned and v1–v3 profiles keep their 16 KiB bound and closed
field sets. The launcher's native HTTP service and optional MCP service use the
same configured reader. The map workbench has no new scientific panel yet.

`scientificContext({product, projectionRef, cutoff, ref?}, {signal?, deadline?})`
returns a `wls.scientific-result-history.v1` response, or a
`wls.scientific-result-detail.v1` response when `ref` selects one configured
occurrence. The view cutoff must be nonfuture. Projection and occurrence
availability and admission must precede it. Every scientific dependency must
precede the original input cutoff. Unknown and missing results remain explicit.
An unavailable member refuses the history response; the reader does not silently
omit it or advertise its native status without permission.

The read-only HTTP route is `GET /v2/scientific-context`; the MCP tool is
`wls_scientific_context`. Both accept only the four scope/selection fields above.
The default fixture service has no scientific pins. An execution-author name,
operation, command, resource policy, input path, callback or new pin is not a
request option. HTTP cancellation reaches inspection and final authorization.
MCP authorization fences the server handler's return; its SDK owns later writes.

The fixed Bench and exact-affine inspectors verify original retained NCP bytes
and their native identities. Their read adapter receives an explicit read
permission callback, without a fabricated execution-author identity. The
existing owner execution and reopen contracts keep their separate requirements.
The read invokes neither scientific solver nor NCP analysis/admission. The
existing product projection resolver still validates normalization against
original captured bytes.

History separates NCP status and disposition from the Recompiler's scientific
accepted/held/refused status. A completed held or scientifically refused result
is preserved; a malformed or cancelled computation can have no scientific
receipt. Detail retains parsed native parameters, outputs, unavailable metrics,
worker/refusal data and original execution/result/receipt IDs and digests.
Parsed JavaScript JSON does not replace the original native byte serialization.
Bench replay remains indeterminate and non-independent. Recompiler input
binding remains `caller_assertion_only`, and its physical-validity,
fault-isolation, evidence-admission and stability claims remain false.

Current source and product permissions are checked before inspection and at
delivery. The delivery handle is the original frozen response object, recognized
by a private WeakMap. A serialized copy is not a permit. Each later delivery
rereads the original dependency, occurrence, projection and qualification
identities, checks all source guards and closes the shared policy epoch.
Permission horizons include expiries and already recorded scheduled revocations.
Their minimum is checked after the last awaited read, including when a scheduled
revocation activates without an epoch change. No retained bytes or policy
decisions are rewritten.

One reader permits two concurrent operations, with no queue, an eight-second
budget, 2,048 Ledger calls, 256 distinct records, 128 KiB metadata per record,
16 MiB cumulative input including row metadata and inventory replies, a
10,000-row policy inventory and 1 MiB response. Budgets are checked around awaited
Ledger/callback work; native inspection also receives the deadline abort signal.
The owner pin budget is sixteen scopes, eight occurrences per scope, sixty-four
total occurrences and 32 KiB configuration. The existing instrument-specific
closure, transport, worker and concurrency limits still apply. Large histories
may fail the aggregate read budget; selecting one pinned occurrence narrows work.

Actual Ledger/NCP fixtures exercise original-byte restart, HTTP and MCP delivery,
accepted/held/refused/malformed/cancelled distinctions, exact cutoff and purpose,
wrong pins, post-construction mutation, corrupt bytes or metadata, source and
product permission loss, simulated expiry during delivery, and unchanged
admissions/execution counts. These are authored technical qualifications. They
do not establish production source rights, scientific reference adequacy,
independent benchmark judgments, physical acceptance or a completed dashboard
walkthrough.
