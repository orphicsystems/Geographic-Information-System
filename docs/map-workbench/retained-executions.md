# Retained terminal execution inspection

The map workbench can inspect admitted terminal occurrences for the three existing
product operation families: corridor evidence, materials exposure and procurement
revisions. The displayed projection supplies the product, input cutoff, ordered
source inputs and reviewed decision scopes. The host supplies the purpose. The
reader independently resolves that closure and its current access before returning
history or one selected occurrence.

The history is derived from the existing immutable Ledger records. It does not
retain a second job database. The reader scans at most 256 eligible occurrence
records and 8 MiB of occurrence bytes, returns at most 16 matching occurrences and
1 MiB, and fails explicitly if a bound is exceeded. The three-second inspection
budget includes projection/source loading, normalization, access scans, native
inspection and final delivery checks; the BFF's earlier ordinary access preflight
is separate. Cancellation is checked before and after awaited Ledger reads and
propagates to native validation. Reads create no admission, execution or result.

Native inspection checks the original occurrence bytes, native execution/result
seals, recording identity, selected operation, input references and parameters,
result source binding, runtime identity and retained worker receipt. Output bytes,
their digest and structured output must agree. A completed receipt must have a
valid bounded resource policy, zero exit status and a finite nonnegative elapsed
time. Historical runtime digests remain historical; they are not rewritten to
match a later worker build. Refusals preserve their original code and disposition.
Missing worker/resource receipts remain null.

History/detail delivery is bound to the exact projection, product, cutoff and
comparison plus the active session and current access. A presentation-only camera
or selection event does not change that scope. A different cutoff intent,
projection, comparison, expired session or revoked source scope refuses delivery.
The client independently suppresses late selection/view/access responses and
aborts superseded reads. It renders inert text and preserves signed zero in the
original parameters/output.

The panel provides reload, keyboard selection, original IDs/seals, parameters,
input references, resource receipts and retained output/refusal. Its progress is
explicitly terminal with an unknown fraction. Completion does not establish
physical or scientific acceptance. Pre-admission failures, unsealed attempts and
live execution are absent from this history; the interface states that limitation.

M17 remains partial. The pinned NCP substrate currently supplies synchronous native
execution. Authorized asynchronous submission, transport deduplication, queued/
running/held progress, explicit replay and cancellation races must extend that
existing substrate. No browser selection token authorizes those actions. Full
production roles, native interactions, genuine product decisions and supported
hardware/accessibility qualification also remain open.
