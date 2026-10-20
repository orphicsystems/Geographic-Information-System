# Worker lifetime continuation

Review of the remaining M18 worker route found that nested Rust spatial and Node
FrameMapper workers create their own process groups. Killing the outer instrument
group left those children alive. The baseline harness reproduced live children in
five abnormal cases: cancellation, timeout, instrument crash, supervisor kill and
a caught supervisor exception. Normal completion passed. Original observations,
the exact baseline harness and its source/commit binding remain under history/.
The harness cleaned up every fixture process after observing each failure.

The Linux ownership guard now terminates fixed children when their parent dies,
with a parent-identity race check before execution. Independent process groups and
resource limits remain. Cleanup retains the leader PID until its group is
terminated and its direct child reaped. This also covers unguarded same-group
descendants and exceptions while the supervisor itself remains alive. The pipeline
CLI independently binds to its trusted launcher's parent identity.

Review also identified two terminal races. Python could mark an already completed
worker cancelled; it now retains the actual exit/output when completion wins.
JavaScript could signal after process exit but before stdio close; it now drops
signal ownership at exit while continuing to enforce buffered output bounds.
See ../../worker-ownership.md for the exact contract and remaining qualification
limits. The original six-case harness passes after the guard fix, and the expanded
tests include same-group exits, actual CLI parent loss with stdin held open,
preexec refusal and deterministic completion/cancellation races.

This is independently buildable M18/T15/T42 engineering. It neither creates an
asynchronous job journal nor enables browser execution or new spatial providers.
Retained source/window preparation, bounded asset delivery, genuine inputs,
production reaping/recovery and the full work order remain active.

The frozen 586-file source snapshot `sha256:f302ac1d6dc66b442c68ee07d41366e947637d58ea74d08bb4f89c99cb425b33` passes all nine stages: 524 Python, 366 Node and 70 Rust tests, type checking, native builds and 154 unchanged upstream pins. Source-only reconstruction on this prepared Linux host passes, followed by 17 runtime checks after rebinding. The actual retained-execution CPU browser passes against this revision with no external requests. Earlier seven-workflow UI receipts remain bound to their own snapshot. The source archive contains 592 listed files plus its manifest (593 ZIP members). Stable receipt hashes are in verification.json; 83 release gates remain open.
