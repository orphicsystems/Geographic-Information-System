# ADR 046 — C++ extension remains disabled

Status: specified, not activated. The minimal application has no custom C++ provider.
An existing worker dependency containing native code does not authorize a new provider.

Prefer a subprocess using the existing WLS/NCP operation envelopes, pinned executable
SHA-256, bounded stdin/stdout, CPU/memory/wall limits and cancellation. No dynamic library,
source compiler, model or executable path comes from a retained request.

A C ABI is admissible only after an approved operation demonstrates the subprocess
boundary is insufficient. Version symbols as `wls_provider_abi_v1`; negotiate struct
sizes and feature bits before any call. Use caller-owned byte buffers with explicit
capacity and returned length. If ownership crosses the boundary, pair the provider's
allocation with its matching `wls_provider_free_v1`; never mix allocators. Opaque handles
have one documented creator, thread affinity and lifetime, explicit close, and invalid
handle errors. No exception, STL container, Rust reference, borrowed pointer or callback
outlives its declared call. Cancellation is cooperative with a deadline, followed by
host process termination. Errors are bounded status codes plus UTF-8 diagnostics.

Activation requires owner approval, licence/SBOM review, matching Rust/Python/TypeScript
serialization vectors and scientific baseline, malformed/buffer/lifetime tests,
crash/timeout/memory/cancellation probes and an auditable runtime receipt. An ABI header
alone is not evidence of safety. Existing provider, operation and evidence IDs survive.
