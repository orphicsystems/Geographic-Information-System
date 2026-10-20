# Explicit native replay and canonical lineage

The trusted asynchronous owner controller supports `replay({job, intent})` for
a completed original Point inspection that has already been canonically retained.
It does not replay unknown or failed originals or recursively replay a replay.
This is a bounded owner capability; browser selections and read credentials cannot
invoke it. Production role qualification remains open.

Supply an explicit immutable intent with `requestId`, `at`, `authority` and
`conditions`. A request ID has the form `replay-request-` followed by 32 lowercase
hexadecimal digits. Create it once for the intended new occurrence and preserve
the entire intent on transport retry. The authority and conditions must match the
owner. The time must follow the original canonical retention and cannot be future.
An intent over 16 KiB refuses.

```js
const original = await controller.submit({attempt: 'original_001'});
await controller.wait({job: original.job});
await controller.retain({job: original.job, intent: originalRetentionIntent});
const replay = await controller.replay({job: original.job, intent: replayIntent});
await controller.wait({job: replay.job});
// Capture a new explicit retention intent after this native result exists.
const retained = await controller.retain({job: replay.job, intent: resultRetentionIntent});
```

Before queueing work, the controller verifies all seven original canonical
retention records. It admits an immutable request guard and then an intent through
the existing native Ledger, checking exact candidate, ruling and original bytes.
A changed timestamp or content under the same original execution/request ID
conflicts at the guard. A partial admission can retry the identical intent without
executing. A canonical intent that could not queue is an intent, not proof of
native acceptance. No alternate durable job journal is created.

The intent's semantic digest derives a reserved `replay_<digest>` attempt.
Ordinary submit/execute cannot use that namespace. The fixed CLI checks original
source/scope/policy, exact intent bytes, original response digest and native IDs,
then calls the original NCP `net_replay` method. Upstream execute/replay/validation
remain unchanged. A fresh replay creates new session/execution/result identities;
the original bytes and identities remain literal. Same-attempt retry reads the
original replay response. A lost claim acknowledgment leaves an unknown claim;
retry or recovery never implicitly executes it again.

After cache loss, explicitly reopen the replay attempt under `mode: 'resume'`.
The controller derives its canonical intent reference, reopens the original native
attempt, verifies its canonical retention and the intent/guard, then reopens the
replay. Both native calls are read-only and hold the existing per-root/global
slot. Missing or changed control evidence withholds readback; no repair,
initialization, replay or admission occurs during this recovery. Inspection keeps
WLS control lineage separate from original native readback bytes.

Replay retention admits the same six original native documents and native
retention receipt, followed by a separately typed `wls.native-replay-lineage.v1`
document. That document binds original/new native IDs and response digests, the
intent/guard and both canonical retention references. It is WLS canonical control
lineage, not an upstream native field or source-truth certificate. The return
schema is `wls.native-replay-retained.v1`; `admissions` describes the seven native
retention records, and `lineageAdmission` separately describes the lineage record.
Retry a partial final admission using the identical result retention intent;
it does not execute or replay. The replay intent's time precedes execution and
must not be reused as the new result's retention time.

Current source rights and finite owner permits fence each control read,
admission, dispatch and delivery. Revocation between guard/intent admission stops
dispatch and withholds protected cache. Close waits for an already-started
canonical admission before releasing the root. Actual native terminal outcome
wins over late cancellation. Rights and Ledger/NCP persistence do not share a
cross-system atomic transaction; intent-only, unknown native outcome and
completed-but-unretained lineage remain distinct dispositions.

Qualification reports bind actual execution to frozen source. Authored permission
fixtures establish technical behavior, not genuine rights or production roles.
Broader scientific/replay profiles and failure families, browser
submission, physical hardware and whole-order acceptance remain open.

## Separate diagnostic replay profile

`openNativeDiagnosticAttemptController` uses the separately pinned diagnostic
profile and always requires an explicit current owner permit. Call
`retainDiagnostics` for both the original and replay; legacy `retain` and
`retainOutcome` refuse this profile. The original must be completed with an
actual native result and no failed-worker capture. The controller verifies its
eight canonical records, including its create-only retention intent, before
admitting the replay guard and intent.

The control intent retains schema `wls.native-replay-intent.v1` with fixed
profile `wls.native-replay-point-4k-diagnostics.v1`. Its semantic digest separates
it from legacy intents. The fixed Python CLI independently requires this profile
and the `wls:ncp-diagnostic-attempt:` original retention reference; requests cannot
select a worker, code profile, output root or resource limit. Original native
execute/replay remain unchanged.

A replay can finish with a completed result, a bound failed-worker capture and
null result, or an explicit unbound/unavailable capture. Interrupted claims stay
unknown. Retention of a finished replay returns
`wls.native-diagnostic-replay-retained.v1` with a separately admitted
`wls.native-diagnostic-replay-lineage.v1` document. That lineage states native
disposition, diagnostic state and whether source inspection completed, and binds
the original/replay response bytes and canonical references. Bound raw parts and
receipts still travel through the existing bounded diagnostic reads.

On restart, the same fixed profile reads original controls and both native
attempts before delivering replay readback. Missing or changed canonical evidence
withholds the result. Partial native retention or final lineage admission retries
the exact intent and bytes without replaying. Owner/source revocation and close
continue to fence each read, admission and delivery.
