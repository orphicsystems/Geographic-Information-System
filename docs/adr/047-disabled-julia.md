# ADR 047 — Julia extension remains disabled

Status: specified, not activated. Julia is absent from initial build/runtime dependencies.

Use an isolated process, not an embedded session. Pin Julia runtime bytes and version,
Project.toml, Manifest.toml, package/artifact tree hashes and offline depot. Require one
versioned request per process, a maximum 1 MiB UTF-8 JSON envelope, strict duplicate-key
and binary64 checks, explicit tagged rational/decimal values and a maximum 1 MiB reply.
The host fixes operation and executable IDs; requests cannot load modules, expressions,
filesystem paths, packages or remote URLs. Startup is included in the wall deadline.

Disclose BLAS threads, precision, tolerances, random generator/seed and nondeterministic
kernels in the runtime receipt. Resource limits, CPU-first execution, cancellation,
process-group termination and retained failure outcomes use the existing worker host.
Reopen is read-only; replay is a new NCP occurrence. No Julia object becomes Ledger
admission or physical verification merely because a computation completed.

Activation requires an owner-approved scientific operation, a declared comparison
baseline, licence/model review, offline installation and serialization/numerical parity,
crash/resource/security qualification and explicit enablement. No hidden global state
or new canonical journal is permitted.
