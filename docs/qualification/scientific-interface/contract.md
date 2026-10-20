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
same configured reader.

The browser's **Retained scientific results** panel reads server-bound history at
`/api/scientific-results` and selected detail at `/api/scientific-result?ref=…`.
Requests cannot override product, cutoff, projection or purpose. The capability
is advertised only when occurrence pins exist. The BFF retains the original
history authorization object, covering every displayed member; ordinary state
polling rechecks scientific-source access independently of product-source access.
The browser polls without overlapping requests. Source loss, a failed freshness
check, cutoff/product changes and newer selections clear or fence old content.

The native dashboard has a separate retained-results panel alongside its existing
embedded scientific examples. Its worker performs one active bounded read with a
single coalesced pending selection. A selected receipt and full history are checked
before display, with history checked last. Scope, investigation generation and
selection generation must still match. Displayed values clear during the
five-second permission refresh and remain cleared after failure. This is periodic
access checking, not instantaneous revocation. Each HTTP request has a shared
eight-second server deadline and ten-second client timeout; selected detail plus
history therefore uses at most two sequential requests. The UI thread performs
no network work.

The native reader uses loopback port 8173 by default. Trusted process configuration
may set `WLS_QUERY_PORT` to an integer from 1024 through 65535, for an independently
launched local reader. It cannot change the host or route, grant access, or supply
pins. Projection reads accept exact UTC seconds or milliseconds.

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
request option. HTTP cancellation reaches inspection and final authorization;
one monotonic deadline covers context resolution, final authorization and
serialization. Browser inspection uses the same shared deadline from its first
projection authorization through delivery.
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
independent benchmark judgments or physical acceptance.

`tools/browser_scientific_walkthrough.mjs` and
`tools/native_scientific_walkthrough.mjs` exercise eight actual retained fixture
outcomes and independent scientific-source revocation. The native example uses
the production HTTP bridge, state machine and renderer widget. Both tools check
that reading introduces no analysis or canonical admission; the deliberately
authored revocation is the only later write. They require explicitly configured
CPU browser/software-renderer paths and do not download or install dependencies.

The shared corpus in `contracts/golden-vectors/scientific-display-corpus.json`
was captured from the authored fixture builder, not production observations.
Browser and Rust validators consume the same mutation cases. Numerical receipts,
missing values, native microsecond clocks, full covariance and original digests
are preserved. Parsed JSON disclosure is distinct from original byte identity.
Local CPU observations do not establish named assistive-technology acceptance
or physical hardware performance.
