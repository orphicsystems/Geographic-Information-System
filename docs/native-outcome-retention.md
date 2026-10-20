# Original non-successful native outcome retention

Both trusted native owners expose `retainOutcome`, separate from successful
`retain`. The synchronous owner takes `{attempt, intent}` and reopens original
native bytes. The asynchronous controller takes `{job, intent}` and consumes its
verified readback; after cache loss, explicitly reopen the attempt first. Neither
retention method executes work. Authority, conditions and immutable explicit
retention time follow the existing owner contracts.

This profile requires a finished native attempt with original session/execution
identities, an incomplete native response, a refused/cancelled/time-limited/failed
disposition, all three native output artifacts, and no result. Unknown interrupted
claims and early host failures without execution identity refuse. A successful
result cannot be relabeled as a failure because cancellation was requested.

The owner admits the original source, input/output experiment, graph, workspace
and native response bytes, followed by a typed outcome-retention receipt. Native
identifiers, clocks, seals and artifact hashes remain literal. Record identities
use `wls:ncp-attempt-outcome:<original-execution-id>`; no native result or execution
identity is invented. The receipt schema is
`wls.native-attempt-outcome-retention.v1`; the owner return schema is
`wls.native-attempt-outcome-retained.v1`. Both mark source inspection as
`not-completed`. Successful retention preserves its existing byte/identity format,
checked against a recorded migration baseline.

The current native refusal contract discards the failed WorkerHost receipt and
does not retain original worker diagnostic bytes. The outcome receipt explicitly
sets worker receipt, raw stdout/stderr, exit code and elapsed time to unavailable.
It does not infer whether a worker was invoked from a refusal label, nor present
declared resource policy as an observed worker receipt. Native refusal details
remain in the original graph/workspace artifacts. This adds retention of observed
native outcomes; complete failed-worker diagnostic capture remains open.

For a non-successful replay, read-only recovery verifies the original completed
attempt and its canonical replay intent/guard. `retainOutcome` then admits a
separately typed `wls.native-replay-outcome-lineage.v1` document linking original
and replay native identities, the null replay result, control intent and outcome
retention. Its return schema is `wls.native-replay-outcome-retained.v1`.
Seven artifact/receipt admissions remain distinct from the additional lineage
admission. A non-successful original still cannot authorize a new replay in the
current completed-original replay profile.

Fresh source rights and finite owner permits precede each admission and final
delivery. `retainOutcome` has its own owner-authorization action. Retry a partial
admission using the identical intent; timestamps and artifacts are not restamped.
Already-started Ledger transactions settle before shutdown releases the owner.
There is no cross-system rights/admission transaction or claim that delivered
bytes can be recalled.

Technical fixtures create actual sealed native cancellation records by setting
the owned cancellation Event at the original durable claim. They qualify the
refusal/retention path and make no claim about observed worker execution or
physical cancellation latency. Actual native Ledger tests separately cover
byte-preserving admission, partial retry, restart, current revocation and replay
outcome lineage. Broader failure families, raw diagnostics, production roles,
genuine source/model and physical/named assistive-technology acceptance remain open.
