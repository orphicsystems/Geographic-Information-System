# Bounded native asynchronous control

`openNativeAttemptController` in `services/pipeline/native-async-attempts.mjs`
is a trusted owner capability for the retained 4 KiB Point inspection. It has no
HTTP, browser or MCP execution route. Use resource policy
`wls.point-native-attempt-4k.async.v1` and the same explicit source, authority,
conditions and operator-owned root required by the synchronous native owner.
Authority strings do not authenticate a principal. Production role provisioning
and release acceptance remain open.

`submit({attempt})` returns a disposable job handle. `status`, `wait`, `inspect`
and `cancel` take `{job}` and an optional AbortSignal. Aborting a wait stops
consumption; cancellation explicitly targets owned work. Native terminal outcome
wins over a late stop request. `close()` waits for actual owned process settlement
and any already-started canonical admission. Status reads never start a process.

One process per controller/root and two asynchronous processes across this module
may run concurrently. A controller has at most two waiting descriptors and eight
cached jobs; the module admits at most sixteen controllers. Waiting descriptors
expire after sixty seconds. Finished handles expire after five minutes, measured
against both wall and monotonic clocks. Cached serialized reply bytes are bounded
to 8 MiB. These are owner-process limits, not deployment-wide quotas or heap/GPU
memory guarantees. The privileged synchronous adapter has a separate lifetime.

Queued work is unaccepted. After process dispatch, absent acknowledgment means
acceptance is unknown. Only a validated original RecoveryStore claim proves
durable acceptance. A checkpoint observer calls the original NCP checkpoint first
and flushes its exact bytes before Session/provider execution. Failure to deliver
that observation stops work and leaves the original claim unknown. No upstream
source is modified; execute, replay, call and plan validation are inherited.
The selected upstream foundry queue is planning data and supplies no scheduler.

The optional provider-dispatch observation proves entry to the original worker
boundary. It does not establish current liveness or a completion fraction.
Original NCP artifact, attempt, session, execution and result identities remain
distinct from ephemeral job handles. The framed stream permits at most one claim,
one dispatch observation and one terminal reply. Native compact checkpoint bytes
are hashed directly; JavaScript reserialization does not define their seal.

Fresh authorization and full source-closure rights checks precede queueing,
dispatch, status/result delivery, cancellation and each retention admission.
Revocation clears protected cached data and requests cancellation of owned work.
It does not erase or relabel the native durable outcome. Finite permits remain
mandatory across awaited work. A transport, validation or checkpoint failure
retires dispatch and requires explicit reconstruction with `mode: 'resume'`.
The controller never resets a root to initialize or repairs checkpoints.

`reopen({attempt})` queues only native readback under `resume`; it cannot initialize
a root or execute missing work. A same-attempt handle cannot silently change
between execute and reopen. To recover a retired controller, close it and open a
new controller in resume mode, then explicitly reopen the original attempt.
Recovery may return an original unknown claim without an execution artifact.

`retain({job, intent: {at, authority, conditions}})` consumes only a cached,
validated finished readback. It shares the synchronous owner's canonical admission
and exact readback verifier. It has no process-dispatch capability. It admits six
original documents and a deterministic retention receipt. Retry a partial
admission using the identical intent; it neither restamps artifacts nor executes
work again. After cache loss, explicitly reopen native readback before retention.
Rights and canonical admission do not form a cross-system atomic transaction.

`retainOutcome({job, intent})` separately retains qualified original non-successful
native sessions. It preserves null result identities and explicit unavailable
worker diagnostics; see [native-outcome-retention.md](native-outcome-retention.md).

The fixed async bootstrap manifest is
`source-registry/native-async-attempt-owner-profile.json`; provision it explicitly
with `python tools/provision_native_attempt_profile.py --async-profile` (add
`--replace-existing` only for a reviewed code upgrade). Its distinct provider and
code profile prevent synchronous and asynchronous root recovery from being
silently interchanged. Runtime requests never supply or approve code hashes.

Authored controller doubles test control failures and capacity, not native seals
or genuine rights. Real CLI tests separately exercise original native completion,
reopen and admission retry. Explicit replay of a completed, canonically retained
original is described in [native-replay.md](native-replay.md). Broad operations,
recursive/unknown-original replay, full failed-worker
diagnostics, browser submission, production roles and physical hardware acceptance
remain open. Qualification receipts record the exact frozen source tested.
