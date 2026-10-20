# Original native worker diagnostics

Frozen source `sha256:85fce4957bcc350e5a92342b96118a8ac6dfc710cb64417dc7a29a3a7baa9267` contains 731 code/input files. All nine local stages
pass: 777 Python / 568 Node / 80 Rust. Same-host source-only offline reconstruction
passes using preprovisioned hashed Python wheels and npm/Cargo caches. Seventeen
post-reconstruction runtime checks and all 212 unchanged upstream identities pass.
The verified private source archive has 737 listed files plus its manifest.
Hosted CI, portable installed binaries and fresh-machine restoration remain open.

The separate fixed Point diagnostics profile captures stdout and stderr from the
same bounded WorkerHost process after owned cleanup. It preserves the original
observed status, exit code, elapsed time, input/code hashes and resource policy.
Ordinary execute and completed receipts retain their previous fields. Supervisor
failures never fabricate a worker receipt. The original NCP execute, Session,
operation runner, native artifact writer and RecoveryStore remain authoritative.
No vendored source or alternate execution journal is introduced.

The original native restart reader rejects unknown top-level schemas. Diagnostic
parts and receipts therefore use its existing sealed ciw.artifact.v1 wrapper with
closed WLS metadata. Parts bind literal raw segments; receipts bind WLS canonical
metadata bytes. Every capture binds the attempt, operation, owner scope, runtime,
source, worker input, offsets, segment digests and full-stream digests. The original
native refusal's reason_code links the native receipt artifact ID to the original
execution, graph, workspace and response. Unbound retained parts establish no
terminal worker outcome. Interrupted claims remain unknown and never auto-replay.

The new profile allows at most four stream parts plus one receipt per attempt,
eight attempts, 66 indexed native artifacts and 32 MiB of indexed artifact bytes. Native
artifacts and individual artifact-read replies are bounded to 1 MiB. Existing
v1 profiles keep their own 26-artifact/8 MiB limits and original frame budgets.
Child CPU/RAM/wall and per-stream limits are unchanged. The separate profile pins
90 files; reviewed sync/async manifests retain their 85/87-file closures. Prior
manifests are preserved in history. Existing roots cannot silently resume under
changed frozen code identities; runtime never regenerates pins.

The owner API requires an explicit current owner permit plus current source rights.
Artifact reads use the same global two-process pool and per-root bounded queue as
legacy asynchronous work. A separate global two-read bound covers the complete
read through final delivery authorization, and close awaits read settlement.
The raw streams are not cached in job views. Node
independently validates native bytes, native bindings, context, stream parts and
full assembly before canonical admission. At most two diagnostic retentions hold
temporary capture buffers. Each read, admission and delivery is freshly fenced.
A deterministic create-only canonical retention intent precedes admission;
partial retry reuses the same originals and intent without executing. Original
historical outcome receipts stay unchanged in their separate document family.

Tests use actual failed, invalid-output, cancelled and timed-out processes, binary
and empty streams, original native seals/recovery, original partial/terminal
checkpoint interruptions, supervisor failure, source/runtime/scope substitutions,
blob corruption and partial native part retention. Actual fixed-WorkerHost native
cancellation plus native Ledger admission covers exact receipt/original-document
bytes, partial admission retry, restart and revocation. Additional explicitly
authored transport/rights/admission doubles cover all four maximum-size raw parts,
shared legacy/diagnostic process capacity, per-root serialization, revocation
while a read is held, and retry without cached raw streams. These declarations
and doubles do not establish genuine rights or production authority.

The frozen maximum qualifier runs eight actual native attempts with an authored
trusted failure program emitting 1 MiB stdout and 1 MiB stderr each. It retains
59 native artifacts / 22854048 bytes,
measures a largest native part of 700326 bytes,
largest artifact reply including newline of 935189 bytes,
largest ordinary readback of 71326 bytes,
and largest claim frame of 33445 bytes. The ninth
attempt is refused. All eight original attempts reopen without worker dispatch.
This is a technical maximum-byte fixture, not a scientific-output qualification.

The source-only reconstruction aggregate timeout is now six minutes. The prior
nine-stage graph qualification took 284 seconds and the new measured diagnostic
checks add work; each inner stage still has its original finite limit and every
required stage must pass. No acceptance check was removed or weakened.

Development history preserves fixture syntax/escaping errors and one Node fixture
scope-shape error; they are not passing observations. The first frozen source
59b8dec83c626 passed nine stages and offline reconstruction, but its maximum
qualifier incorrectly required exactly 66 artifacts despite native deduplication
of immutable experiment bytes. That assertion failed, and no maximum pass or
archive was produced for that revision. Its exact logs and affected inputs remain
in history/before-final-profile-guards. The corrected qualifier measures actual
membership and separately requires all 32 parts and eight receipts within the
66-artifact bound. Additional review guards reject diagnostic results in exported
legacy planners and contradictory diagnostic metadata before delivery. Twelve
targeted checks preserve legacy vectors. Source 8868fab8d248 then passed its
corrected maximum qualifier but its full run was deliberately interrupted during
Node for a further resource-bound review. That exact blocked run is preserved in
history/before-delivery-read-bound, not represented as a passing full run.
Sixteen targeted ownership/admission regressions and the cross-controller held
delivery check qualify the added two-read bound and close settlement. The final
frozen run is separate. No browser or renderer changed in this checkpoint.
Prior graph/accessibility CPU browser observations remain bound to their earlier
source revisions; they are not relabeled as current hardware or named-AT evidence.

New-profile replay remains explicitly disabled pending diagnostic replay-lineage
qualification. Existing v1 replay retains its previously qualified scope. Errors
before dispatch or after successful output validation may have unavailable raw
worker diagnostics; this profile does not claim every failure family. No browser
submission, production role activation or scientific/source-truth promotion is
added. Broader worker/replay profiles, production/recovery, domain graph/chart,
source/model/index and genuine/physical/named-AT acceptance remain open.

All 104 tasks and 32 D1 sections remain tracked. Release remains NO-GO with 83 open
gates. Environment configuration remains a saved draft requiring publication review.
