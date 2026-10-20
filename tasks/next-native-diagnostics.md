# Bounded failed-worker diagnostics: qualified implementation and design history

The separately pinned implementation and its explicit diagnostic replay extension
have completed their recorded frozen-source qualification. See `docs/native-worker-diagnostics.md`.
This is not production activation or full T15/M17 acceptance.
Existing v1 outcome receipts correctly say that failed WorkerHost receipts
and original stdout/stderr are unavailable. Preserve those historical bytes and
successful-retention vectors. Do not reinterpret unknown claims as terminal failures.

The selected upstream AdapterRefusal permits code/message/optional reason_code
strings only. Its original runner seals that refusal into the native execution.
Original AgentHost._retain can retain a typed JSON artifact and checkpoint it through
the existing RecoveryStore while the attempt remains claimed. Evaluate that native
seam before introducing any WLS persistence. It is a private upstream API and needs
an explicit, separately pinned profile; it is not permission to edit upstream files
or silently relax an existing v1 profile.

Original design sequence, retained for comparison with the implementation:

1. Capture original stdout/stderr from the same bounded WorkerHost process after
   owned process-group cleanup, including non-UTF-8 and empty streams. Preserve the
   observed status, exit code, elapsed time, input/code digests and resource policy.
   Keep completed legacy receipts unchanged. No raw diagnostic text belongs in a
   generic error message or a read-role endpoint.
2. Qualify a separate typed artifact family through original native retention.
   The native refusal can bind the retained receipt digest through reason_code;
   native graph/workspace/response then bind it to the original execution. Before
   that terminal binding, captured bytes cannot establish execution outcome.
3. Measure and enforce the new profile. The worker currently bounds each stdout/
   stderr file to 1 MiB. Native JSON strings are bounded to 65,536 characters;
   current WLS artifact, reply and root limits cannot carry arbitrary two-stream
   base64 payloads. A candidate uses parts of at most 512 KiB, base64 strings of
   at most 64 KiB, at most four stream-part artifacts plus one receipt per attempt.
   This suggests at most 66 indexed artifacts across eight attempts including the
   existing native outputs. A proposed 32 MiB root budget and separate bounded
   artifact-read transport require actual measurement and review; they are not
   current limits or observed performance. Child CPU/memory/wall limits stay fixed.
4. Keep artifact reads under existing global/per-root process ownership and native
   locks, with current source rights/owner permits at each read and admission.
   Avoid caching full raw streams across sixteen controllers. Canonical retention
   must preserve original native artifact bytes and validate full-stream assembly,
   byte digests, offsets, lengths, input/runtime and original refusal bindings.
5. Inject failures at part retention, original checkpoint, terminal publication,
   artifact read and canonical admission. Native claimed/finished state remains
   authoritative. Capture failure never permits automatic replay or a fabricated
   successful result. Partial artifacts remain explicitly partial; no orphan blob
   becomes evidence of a terminal worker outcome merely because it exists.

The implementation uses the original `ciw.artifact.v1` wrapper with typed WLS
metadata because the original restart reader rejects unknown top-level schemas.
It keeps unbound captures separate from terminal refusal bindings, adds a fixed
owner-only artifact-read transport, and uses the shared Node process/queue limits.
Canonical retention uses a separately named document family and immutable intent;
historical v1 receipts stay unchanged. Explicit diagnostic replay is separately qualified in
`docs/qualification/native-diagnostic-replay/report.md`; earlier design limitations
below remain historical context.

Qualification must use actual bounded failing, invalid-output, cancelled and timed
out processes, including maximum original diagnostic bytes. Independently verify
raw bytes, immutable retries, restart, source revocation, scope substitution,
unknown interrupted claims, root/process ownership and same-intent partial admission.
Only then consider enabling a fixed owner-only profile. No browser submission,
production-role activation, new account/service, model download, external message
or physical-GPU workload is authorized by this draft. The user's existing work-order
scope and its original authority/rights/thermal boundaries continue to govern.
