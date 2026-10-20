# Explicit diagnostic replay and canonical lineage

Frozen source `sha256:c171150eaae545125405fc279d2b6dcff4456ff65a3fd6d31b6adecc74d07b17` contains 735 code/input files. All nine stages pass:
790 Python, 570 Node and 80 Rust tests. Same-host source-only offline
reconstruction passes all five steps using preprovisioned hashed wheel/npm/Cargo
caches. Seventeen runtime rebind checks and all 212 unchanged upstream identities
pass. The private source archive has 741 listed files plus its manifest.
Hosted CI, fresh-machine restoration and portable binaries remain unqualified.

The fixed diagnostic owner now permits explicit replay of a completed original
already canonically retained by `retainDiagnostics`. Before replay, Node checks
all eight original canonical records and admits the immutable request guard and
intent through the actual Ledger. A changed original record, request content,
source scope or owner permit cannot authorize dispatch. The diagnostic intent
uses fixed profile `wls.native-replay-point-4k-diagnostics.v1`; Python independently
checks its exact bytes, original response digest and native identities, source,
scope, policy and diagnostic retention reference. Requests cannot choose code,
roots or resource limits. Unknown, non-successful and recursive originals refuse.

The original native AgentHost replay/execute, Session, operation runner and
RecoveryStore are unchanged. Replay creates fresh native identities. A transport
retry reads the same attempt; a lost claim acknowledgment or interrupted capture
stays unknown and never automatically executes again. Read-only restart verifies
canonical control, reopens the original, verifies its retained documents, then
reopens the replay. Missing canonical control withholds delivery and admits
nothing. The existing two-process global bound and per-root queue own these reads.

Successful and unsuccessful diagnostic replays use the separate diagnostic
retention family, followed by `wls.native-diagnostic-replay-lineage.v1`. This
lineage binds the request/intent, original and replay native identities and
response digests, and both canonical retention references. A failed or cancelled
replay carries a null result and explicit `sourceInspection: "not-completed"`;
bound, unbound and unavailable diagnostics remain distinct. Original raw parts
and receipts retain their original native seals and terminal refusal binding.
Partial final lineage admission retries the identical retention intent and
original bytes without executing. The return schema is
`wls.native-diagnostic-replay-retained.v1`.

Actual native/Ledger tests cover missing and changed original canonical records,
partial request-guard/intent admission, changed retry intents, fresh identities,
recursive replay refusal, partial final lineage admission, read-only restart,
close during admission and source revocation between guard and intent. A real
fixed-worker cancellation at provider dispatch retains its original cancelled
receipt and null result, then recovers partial lineage admission after restart.
The cancellation trigger and rights declarations are authored technical fixtures.
They do not establish genuine rights, production roles or scientific success.

Python tests additionally exercise actual timed-out and failing processes with
binary diagnostic bytes, interrupted claim/part/receipt/terminal checkpoints,
redigested wrong profile/retention/response controls, refused originals, unchanged
original response bytes and retries that cannot dispatch. Existing legacy replay
and outcome vectors remain passing. Profile closure memberships remain 85/87/90;
reviewed async/diagnostic owned-file hashes changed, with prior manifests preserved.
Old retained roots cannot silently resume under changed frozen code identities.
Runtime never regenerates pins.

The ordinary maximum fixture runs eight actual failed attempts and retains
59 indexed artifacts totaling 22854049
bytes, with 32 parts and eight receipts. The replay maximum fixture runs one actual
completed original followed by seven original native replays of an authored
failure program, each emitting 1 MiB stdout and 1 MiB stderr. It retains
54 indexed artifacts totaling 20159531
bytes, with 28 parts and seven receipts. Its largest native part is
700450 bytes; artifact reply including newline,
935419 bytes; ordinary readback,
71534 bytes; claim frame,
33833 bytes; and replay intent,
1084 bytes. Both fixtures refuse a ninth native attempt
and reopen all outcomes without dispatch. Standalone maximum controls are authored
bytes; canonical Ledger ordering is covered separately by the integration tests.
These are indexed artifact budgets, not a whole-filesystem quota.

All application worker and qualification time limits remain unchanged in this
checkpoint. No browser rendering or vendored source changed. Earlier browser,
hardware and assistive-technology reports retain their original source scope;
these tests do not create new browser, physical or named-AT observations.

All 104 tasks and 32 D1 sections remain tracked. Release remains NO-GO with
83 open gates. Broader scientific/worker failure families, domain workflows,
source/model/index, production/recovery and genuine/physical/named-AT acceptance
remain open. The cloud configuration remains a saved draft requiring publication.
