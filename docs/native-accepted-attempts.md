# Native accepted attempts and original artifact retention

The owner-only `openNativeAttemptOwner` adapter binds one retained Point request
to the existing pinned NCP `AgentHost` and `RecoveryStore`. It does not expose a
browser, HTTP or MCP execution route. The current native host executes
synchronously; this slice supplies durable accepted-attempt identity and recovery,
not an asynchronous queue or live progress/cancellation service. A separate
[bounded asynchronous controller](native-asynchronous-attempts.md) adds owned
process observations and cancellation under a distinct fixed native profile.
M17 remains partial.

Use `services/pipeline/native-attempts.mjs` from the trusted owner boundary. Supply
an absolute operator-owned output root, explicit `initialize` or `resume` mode,
`wls.geo.inspect-source.v1`, the exact input/product/purpose/cutoff, external
authority/conditions and resource profile
`wls.point-native-attempt-4k.fixed.v1`. An optional trusted `authorizeOwner` callback
must return a finite current permit on every construction, action, admission and
delivery. Authority-name validation alone does not authenticate a principal.
Browser/read credentials never receive this owner object.

```js
const owner = await openNativeAttemptOwner(ledger, {
  inputRef, product, purpose, cutoff,
  operation: 'wls.geo.inspect-source.v1',
  nativeOutputRoot, mode: 'initialize', authority, conditions,
  resourcePolicy: 'wls.point-native-attempt-4k.fixed.v1',
});
try {
  const original = await owner.execute({attempt: 'inspection_001'});
  const reopened = await owner.reopen({attempt: 'inspection_001'});
  // Preserve this explicit intent unchanged if a later admission must retry.
  const intent = {at: new Date().toISOString(), authority, conditions};
  const retained = await owner.retain({attempt: 'inspection_001', intent});
} finally {
  await owner.close();
}
```

The first source profile is at most 4,096 original bytes, 16 Point features and
eight selected fields. A 4,097-byte source refuses before native store creation,
claim or provider work. Existing synchronous 32 KiB source inspection retains its
separate profile. The narrower cap protects native per-string limits in nested
worker receipts; it is not a generic raster, point-cloud, archive or decompression
profile. Each native artifact and the complete WLS reply are bounded to 1 MiB.

At most eight native attempts are accepted per root. One graph node and one WLS
operation enter the executing capability registry. Arbitrary graphs, paths,
providers, imports, resource policies, candidates and source-edit actions cannot
be selected through request JSON. Workspace readback accepts only the original
closed v1/v2 profile. The native scratch reader may construct its default registry
while validating; it receives no new executing authority.

The adapter freezes the ordered original source/request/rights/terms closure and
source bytes. Fresh full-closure rights checks precede dispatch, native read,
every Ledger admission and delivery. Finite horizons survive the native await.
A changed unrelated policy inventory does not redefine the immutable input
identity. Revocation can withhold protected reply bytes while the original native
completion remains durable. Already delivered bytes cannot be recalled.

Recovery preflight reads at most a 1 MiB checkpoint and permits at most 26
indexed artifacts, each at most 1 MiB and at most 8 MiB in aggregate, before the
native blob reader runs. NCP still validates the original checkpoint seal and
artifact bytes under its own writer lock; the guard publishes no replacement
state. The state must remain identical across this handoff.

The fixed one-shot Python CLI installs Linux parent ownership and cooperative
cancellation before its readiness marker. Input/output/diagnostics, wall time,
pipe draining and termination are bounded. Actual process exit wins over a later
abort. A hard loss or failed final checkpoint leaves the native claim unknown;
it must never be reported as safely cancelled, running or ready to rerun.

A same-attempt retry returns original native identifiers and artifacts without
executing again. Reconstruct explicitly with `mode: 'resume'` after transport,
checkpoint or native validation failure. The adapter never resets to initialize,
deletes a recovery root or repairs checkpoints automatically. Native code/resource
policy changes refuse recovery under the old frozen policy.

Native completion and canonical retention are separate. `reopen` only validates
original bytes under the native store's writer lock. `retain` uses `reopen`, never
`execute`, and admits six original documents followed by one documented retention
receipt through the existing native Ledger authority. A partial admission failure
can retry the identical documents and immutable intent. Existing records still go
through native admission/readback checks; timestamps are not restamped. The final
receipt uses the original native execution ID, so independent roots sharing an
attempt token do not collide.

`retainOutcome({attempt, intent})` is a separate read-only retention action for
qualified non-successful native sessions, with null result and unavailable
diagnostics explicit. See [native-outcome-retention.md](native-outcome-retention.md).

Original source/experiment/graph/workspace/response bytes, byte hashes, native
artifact IDs and session/execution/result IDs remain distinct. Native
`recording-<digest>.json` filenames and microsecond publication timestamps are
preserved. No artifact is rewritten or resealed to fit the historical
`retained://caller-recording` profile. The new strong inspector cross-binds the
original recording, graph, workspace, worker/resource/code receipts and exact
Point subset, including signed zero.

Rights authorization and Ledger admission do not share a cross-system
transaction. The guarantee is a fresh check immediately before each admission and
again at final delivery. It does not establish atomic revocation at database
commit time. Unsupported failed-output shapes remain explicit native recovery
records rather than fabricated qualified source occurrences; complete failed
worker diagnostics and replay lineage remain open.

The fixed bootstrap manifest is
`source-registry/native-attempt-owner-profile.json`. It pins the selected
unmodified upstream source closure and WLS adapter/inspector/CLI code. Missing or
mismatched pins refuse. Regenerating this trusted development input is an explicit
source upgrade; runtime requests never provide code hashes or approve changed
files. `python tools/provision_native_attempt_profile.py` verifies an unchanged
profile or creates the first one; a reviewed source upgrade requires the explicit
`--replace-existing` flag. Native AGPL notices remain unchanged.

Qualification evidence is recorded separately after actual execution. Authored
rights and source fixtures establish technical behavior only; production roles,
real source qualification, supported hardware/assistive technology, asynchronous
jobs and whole-order release acceptance remain open.
