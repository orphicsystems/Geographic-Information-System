# Fixed worker lifetime ownership

The selected Linux runtime binds each fixed WorkerHost child to its creating
supervisor with `PR_SET_PDEATHSIG=SIGKILL`. This includes the outer instrument and
scientific processes and the nested Rust spatial and Node FrameMapper processes.
The helper loads/configures libc before fork, installs the guard before workload
execution, and verifies the expected parent PID afterward. Unsupported platforms,
unavailable installation and a changed parent refuse execution.

The pipeline CLI also binds itself before heavy imports or input processing. Its
trusted launcher supplies `--owner-pid` from its own process identity. The argument
is launcher configuration; no operation payload selects a PID, signal or command.
Direct CLI callers must supply their actual parent identity as well.

Each WorkerHost still owns a separate process group and independent resource
limits. It observes its leader with `waitid(..., WNOWAIT)` and retains that PID
until group cleanup finishes. The `finally` path removes same-group descendants
after successful exit, failure, timeout, cancellation or a supervisor exception,
then waits for the direct child. A lost child/reaping boundary refuses rather than
signaling a potentially recycled numeric group. The host requires ordinary
SIGCHLD handling and must remain the sole reaper of its direct child.

If completed or failed exit wins a cancellation race, the actual terminal result
is retained. Cancellation/timeout is reported when the requested stop terminates
the child with SIGKILL. A request to stop is not itself evidence that the worker
was killed. The JavaScript transport stops owning cancellation timers and abort
listeners at process exit, and never signals after an observed exit. Late buffered
output can still fail its byte budget.

The regression harness uses isolated Linux subreapers and exact fixture identities
to distinguish live processes from zombies and reap its own adopted children.
It reproduces the former live-child leaks and covers nested cancellation, timeout,
instrument crash, supervisor kill/exception, normal completion and same-group
descendants. Separate cases hold completion at the cancellation decision and signal
boundaries. An actual pipeline CLI is killed through owner loss while another
process deliberately keeps stdin open, excluding EOF as the termination cause.

These guards qualify lifetime ownership for the fixed trusted CPU worker paths.
They are not an OS sandbox for arbitrary code. The application reaps direct
children while alive; a qualified production init remains responsible for adopted
orphans after supervisor death. Production init, uninterruptible kernel states,
broader asynchronous NCP submission/deduplication/replay, full crash/recovery and
hardware acceptance remain separate open requirements. Existing native identities,
sealed receipt schemas and Ledger ownership are unchanged.
