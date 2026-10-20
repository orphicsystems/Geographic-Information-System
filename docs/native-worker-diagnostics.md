# Bounded native worker diagnostics

The separate `wls.native-attempt-point-4k-diagnostics.v1` profile captures a
failed WorkerHost's original stdout and stderr after the existing owned process
cleanup. It preserves the observed status, exit code, elapsed time, code and input
digests, and resource policy. Completed WorkerHost receipts keep their original
shape. Supervisor failures do not fabricate a worker receipt.

The original NCP `AgentHost.execute`, Session, operation runner, `_retain` and
RecoveryStore remain authoritative. WLS does not write another execution journal.
The pinned upstream commit and its source files are unchanged.

## Native artifacts and recovery

Each stream is at most 1 MiB. A stream uses zero to two parts of at most 512 KiB;
each part carries canonical base64 blocks of at most 65,536 characters. Typed WLS
part and receipt metadata are retained inside the existing sealed
`ciw.artifact.v1` contract. This is necessary because the original native restart
reader rejects unknown top-level schemas.

A part's native artifact payload hash covers its literal raw segment. A receipt's
native artifact payload hash covers the WLS canonical encoding of its typed
metadata. The native artifact seal covers the wrapper and metadata. Every part
binds the original attempt, operation, owner scope, runtime, source, worker input,
stream, offset, segment digest and full-stream digest.

The original native refusal's `reason_code` binds the native receipt artifact ID.
The native graph, workspace and response then bind that refusal to its original
execution. A successfully retained part or receipt without that terminal link is
**unbound**. Interrupted claimed attempts remain **unknown**; reading or retrying
them never dispatches the worker again. Unbound raw diagnostics are not delivered.

Only the new profile permits at most 66 indexed artifacts and 32 MiB of indexed artifact bytes across eight
attempts. Individual native artifacts and artifact-read replies remain below
1 MiB; ordinary asynchronous terminal frames keep their existing limits. Existing
v1 profiles retain their 26-artifact, 8 MiB limits. Child CPU, RAM, wall-time and
stream limits remain unchanged.

## Owner API and canonical retention

`openNativeDiagnosticAttemptController` in
`services/pipeline/native-async-attempts.mjs` requires the fixed
`wls.point-native-attempt-4k.diagnostics.v1` resource policy and an explicit
`authorizeOwner` callback, in addition to the existing current source-rights
checks. It is an internal owner API; no browser submission or read-role endpoint
is added.

The controller supports submit, explicit replay, read-only reopen, inspect, wait,
cancel and close.
`readDiagnosticArtifact({job, artifactId, signal})` returns one original native
artifact transport only after fresh owner/source authorization. Reads share the
existing global two-process limit, per-root serialization, bounded queue and
process cleanup. A separate global limit of two raw reads covers queueing,
execution and final delivery authorization; close awaits those reads. Raw stream
bytes are not cached in the job-view cache.

`retainDiagnostics({job, intent, signal})` re-reads original diagnostic artifacts,
independently checks their bindings and complete stream assembly, then uses
actual native Ledger admission. At most two diagnostic retentions can hold
temporary capture bytes concurrently. Fresh permits are required before each
read, admission and delivery. The canonical family is separately named
`wls:ncp-diagnostic-attempt-*`; existing outcome receipts are not rewritten.

A deterministic create-only retention-intent record precedes artifact admission.
A partial admission is retried with the same intent and original bytes. Recovery
and retention have no execute/replay path. Revocation withholds further reads and
admission while preserving already retained records.

Explicit replay requires a completed original already retained by
`retainDiagnostics`. Its fixed replay profile is
`wls.native-replay-point-4k-diagnostics.v1`. All eight original canonical records
are verified before the immutable replay request guard and intent are admitted.
The existing original NCP replay creates new native identities. Unknown,
non-successful and recursive originals refuse.

Retaining a replay also admits a separate
`wls.native-diagnostic-replay-lineage.v1` document. It binds the immutable
request/intent, original and replay native identities and response digests, and
both diagnostic retention references. A cancelled or failed replay has an
explicit null result and `sourceInspection: "not-completed"`. A partial final
lineage admission retries the identical retention intent without execution.
Restart verifies original canonical controls and reopens both native attempts
read-only. See [the replay contract](native-replay.md).

Failures before WorkerHost dispatch, supervisor failures and errors after output
validation may have no diagnostic capture; unavailable or unbound metadata remains
explicit. None of these documents promote source truth or establish scientific
success, production roles, genuine rights, hardware or accessibility acceptance.

## Pins and qualification

`source-registry/native-diagnostic-attempt-owner-profile.json` pins the new
90-file native/owned closure. The development-only provisioning tool verifies
unchanged upstream pins and requires explicit `--replace-existing` for changes.
Runtime never regenerates its own pins. Prior sync/async manifests are preserved
under `docs/qualification/native-diagnostics/history/prior-code-profiles`.
Old roots retain their frozen code policy and cannot silently resume under this
new identity.

Qualification evidence belongs under `docs/qualification/native-diagnostics`.
Diagnostic replay has its own evidence under
`docs/qualification/native-diagnostic-replay`; earlier checkpoint evidence
continues to describe the source revision it originally measured.
Development tests use actual bounded failed, invalid-output, cancelled and
timed-out processes, native recovery and seals, actual Ledger admission, and
clearly labelled rights/transport doubles. The maximum-bound qualifier runs eight
actual native attempts with authored 1 MiB stdout and 1 MiB stderr streams,
checks the ninth-attempt refusal, and reopens all original outcomes without
executing. Release acceptance remains controlled by the work-order gate reports.
