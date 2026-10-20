# Retained declared-reference Bench

`services/pipeline/bench.mjs` exposes `executeBenchRetained` and
`reopenBenchRetained` to an explicitly configured local owner. Both use the
existing Ledger and NCP worker. No browser write route, automatic execution,
producer graph or separate canonical journal is introduced.

## Inputs and evidence

The immutable `wls:scientific-input` document has the closed shape
`{schema: "wls.retained-bench-request.v1", operation, purpose, cutoff, bindings}`.
Its candidate metadata carries the same purpose, an existing source
`accessBinding`, and exact direct `inputRefs`. Every dependency is independently
resolved from Ledger at the explicit availability/admission cutoff. Every source
needs an applicable retained qualification, source terms, product and purpose
permission. Historical and current access, retention, transformation and internal
display checks apply; reopening retains the same conservative current policy.
Native observation clocks remain distinct from Ledger availability and admission.
This bridge does not infer a clock mapping or physical provenance.

For `bench.evaluate.v1`, bindings are `{model, samples}` with one to sixteen
unique sample record references. The model is a
`wls.bench-model-declaration.v1` document with matching `modelRef` and a nonempty
`declaration`. A `wls.bench-sample.v1` document contains `resultRef`,
`referenceRef` and `innovationRef`; the latter two are explicitly null when absent.
The result is the original native instrument result exchange artifact. Its
ordered components, full covariance, frame, input, model and calibration references
are preserved. The declared evaluation model must occur in its native model refs.
Known native exchange dependencies must retain their own declared references.

A reference has schema `wls.bench-reference.v1`, `components`, complete `frame`
and `basis: "declared-reference"`. An innovation has schema
`wls.bench-innovation.v1`, `values` and complete `covariance`. Their evidence and
calibration dependencies stay separately retained. Native field names
`truth_components` and `truth_frame` describe caller-declared references; they do
not establish independent truth. Missing or unsupported metrics stay absent or
unavailable according to the unchanged native evaluator. There is no automatic
pass threshold, calibration claim or generic image-confidence score.

For `bench.verify-replay.v1`, bindings are `{bundle}`. The original native bundle
is a retained scientific artifact. Its embedded source evidence must exactly match
separately retained source bytes and hashes; a telemetry batch is checked against
its separate retained document. Declared model/calibration references also need
their own retained evidence and rights. Native producer/runtime declarations are
validated as bundle content, not trusted installation or execution evidence.

The bridge carries the original bundle JSON text into Python. JavaScript parsing
is used for reference checks but does not reserialize the native bundle before
verification: Python native digests distinguish `2` from `2.0`. Original NCP output
bytes, including those numeric representations, are retained and used on reopen.
The native Unicode/JSON digest profile is not replaced by WLS canonical JSON.

## Results and current access

The native verification function checks content bindings. This retained profile
accepts neither `replay_results` nor a caller-selected verifier. Bundle-supplied
verification or replay receipts are untrusted content. Numerical replay remains
`indeterminate` and `independent` remains false. The native verification identity
is deterministic; repeating the same bundle may preserve that identity while NCP
creates new execution/result identities. Read inspection applies the original
pinned CIW exchange schema and identity validator and checks the retained profile.
A separate, independently configured producer graph would require its own scope
and qualification before supplying fresh numerical replay results.

An occurrence is retained as the existing `wls:ncp-occurrence` family under
`wls:ncp:<native execution id>`, with profile `wls.retained-bench.v1` and its input,
product, purpose, cutoff and native identities. Completed and sealed non-successful
outcomes preserve their native status, disposition and null-result distinctions.
An actual dispatched cancellation may be retained after the transport abort;
current owner/source permission is still required before admission and delivery.

Every call requires a fresh `authorizeOwner(context)` callback returning a finite
`{validUntil}` permit. Permission is checked before preparation, dispatch, admission
and delivery; reads check it before native inspection and delivery. Source policy
changes and permission expiry withhold output. A result already admitted when
delivery permission expires remains retained. Losing admission permission does
not create a canonical result. This profile has no durable unadmitted-attempt
recovery or execute idempotency key: another explicit execute call creates another
occurrence. Reopening an existing occurrence performs validation only, without
worker execution, admission or source mutation.

## Bounds and review scope

At most two Bench calls are active in one Node process; excess calls refuse without
queuing. Each document is at most 128 KiB, the resolved closure at most 64 records
and 256 KiB, and the full dispatch transport at most 128 KiB. Owner callbacks have
a five-second deadline; Ledger reads are checked before/after each await against
a five-second preparation/fence budget. Those checks do not cancel a storage call
already in progress. Existing native process, CPU, memory and output caps apply.
No request can choose an import path, executable, resource limit or external URL.

Original Bench contract/evaluation/replay tests and the pinned CIW exchange
manifest are retained unchanged under their existing license notices. The 158
original checks include the optional native CIW inspector. Actual Ledger/NCP tests
cover source substitution, transitive dependencies, cutoff/purpose, native replay
bytes, no independent replay, cancellation, capacity, revoked rights, admission and
delivery expiry, and read-only restart. Authored references and permissions in those
tests are technical fixtures. Whole T32 prerequisite acceptance and full work-order
release remain tracked separately in the task ledger.
