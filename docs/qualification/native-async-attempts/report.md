# Bounded native asynchronous control qualification

Source `sha256:19fb351d1a824815c42e0477249e929595fb5447a2819ce68e07477f1e510cfa` freezes 698 code/input files. All nine local stages pass:
730 Python / 548 Node / 70 Rust tests. Source-only offline reconstruction passes
on this Linux host with the preprovisioned hashed Python wheels and npm/Cargo
caches. This is not hosted CI or a portable installed-binary qualification.
212 verbatim upstream file identities and 17 runtime rebind checks pass.

A separate fixed asynchronous native profile uses the original AgentHost execute,
replay, call and plan validator. Only checkpoint observation is extended, after
original durable save. Original upstream source, RecoveryStore and Session remain
authoritative. Framed observations preserve original byte seals and distinguish
unaccepted queue descriptors, unknown transport acceptance, durable native claim,
provider dispatch observation and original native terminal outcome. No liveness
or percentage is fabricated. The controller owns at most two concurrent async
processes globally and one per root, two waiting descriptors and eight cached jobs
per controller. Queue/cache expiry never starts native work. Shutdown waits for
actual process settlement and already-started canonical transactions.

The read-only reopen path requires explicit resume. It never executes missing
work. Retention consumes original validated result bytes and shares canonical
admission/readback verification with the synchronous owner. Partial admission
retries preserve the same intent and native artifacts without execution. Fresh
source rights and optional finite owner permits fence every control/delivery and
admission boundary. Revocation clears protected cache and requests owned stop;
it does not rewrite the durable native outcome. Cross-system atomic revocation
at admission commit is not claimed.

112 targeted Python and 34 targeted Node checks pass. Development logs preserve
an initially untyped cancellation error and an authored retention timestamp
predating native publication; both are corrected. The standalone maximum-frame
checker initially compared safe null-prototype objects with ordinary objects;
semantic digest equality corrected that harness-only mismatch. Authored transport doubles
exercise capacity, queued cancellation/expiry, lost acknowledgment, revocation,
cache expiry and shutdown. Real CLI tests independently qualify original native
completion, retry/reopen and admission retry. Three actual maximum 4096-byte Point
profiles (features/control text/multibyte text) fit all framed transport bounds;
exact byte and runtime measurements are retained in bounds.json. Two frozen CPU
Chromium walkthroughs pass for retained source and execution inspection. They do
not claim browser submission of asynchronous jobs.

Read docs/native-asynchronous-attempts.md for the supported owner API and limits.
The async bootstrap pins 87 code files, separate from the 85-file synchronous
profile. No public execution endpoint, alternate durable queue/journal, arbitrary
provider/path/resource selector or upstream code modification was introduced.
Replay lineage, complete failed-worker diagnostic retention, broader scientific
profiles, production roles/quotas and genuine source/model/physical/named AT
acceptance remain open. Whole-task statuses remain partial. All 104 tasks and
32 D1 sections remain in scope; release is NO-GO with 83 open gates.
