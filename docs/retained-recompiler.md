# Retained exact-affine Recompiler

`services/pipeline/affine.mjs` exposes `executeAffineRetained` and
`reopenAffineRetained` to a configured local owner. It uses the existing Ledger,
NCP registry and isolated `cbsr.affine-exact.v1` worker. It creates a new occurrence
without overwriting the original state or authorizing a physical action.

## Independently retained declarations

The `wls:scientific-input` document has the closed shape
`{schema: "wls.retained-affine-request.v1", operation, purpose, cutoff, bindings}`.
Bindings contain five roles: `request`, `state`, `constraint`, `policy`, and
`sourceResult`, with the last explicitly null when absent. Each populated role names
a distinct retained scientific artifact. Every record requires original byte
integrity, availability/admission at the cutoff, an applicable source qualification,
terms, product, purpose, and current access/retention/transformation/display rights.

The request artifact contains original native CBSR JSON. Its exact bytes cross the
JavaScript transport as text; Python's integer/float distinctions and native Unicode
serialization are preserved for native identities. The independently retained state
has schema `wls.affine-state.v1`, the seven native fields `state_id`, `estimate`,
`covariance`, `state_labels`, `state_units`, `frame_ref`, `crosscov_policy`, and
`evidence_refs`. The constraint has schema `wls.affine-constraint.v1`, original
`constraints` and `evidence_refs`. The policy has schema
`wls.affine-hold-policy.v1`, `max_normalized_residual` and a nonempty `rationale`.
These declarations must match the corresponding native request fields exactly in
WLS typed-value semantics; the original native request serialization remains intact.
No constraint, covariance, unit or frame is inferred or repaired.

State and constraint evidence lists are nonempty, bounded, unique arrays of retained
record references. Their union must equal the native request's evidence references.
Each declaration's metadata carries its exact direct `inputRefs`; the request names
the state, constraint, policy, all native evidence and optional source result. The
state also depends on any source result. Raw evidence may be binary. Shared evidence
references do not establish independent corroboration.

If `sourceResult` is present, the native request must carry both `source_result_id`
and `source_result_digest`. The source artifact must have a matching top-level
`result_id`. This retained profile explicitly binds the digest to SHA-256 of its
original retained bytes, with either native-accepted prefix form. It does not infer
that those source results produced the declared state or constitute valid physical
evidence. The native receipt's `source_binding_verification: "caller_assertion_only"`
is preserved; the outer retained binding does not rename or promote that claim.

## Native outcomes and identities

The unchanged native kernel distinguishes accepted, held and scientifically refused
receipts from malformed contracts. All three scientific statuses can be completed
NCP computations. A malformed contract or failed/cancelled worker has a sealed NCP
non-success outcome and no scientific receipt. The API returns both the original
NCP status/disposition and `scientificStatus`; these are separate meanings.

Native receipts retain the original candidate, full covariance, declared constraints,
hold policy, request digest, numerical/result/state identities and original request.
An accepted result can still report a nonzero delivered constraint residual due to
output encoding; that flag is preserved. Unknown cross-covariance, uncertain
constraints, inconsistent systems, exact-PSD failure and nonzero output underflow
are not repaired into accepted results. Bench's tolerance policy does not replace
this exact-rational-over-binary64 policy.

Native `execution_id` is the original caller-declared request identity. Each explicit
NCP invocation has its own execution/result identities. Repeating an unchanged
request can preserve a deterministic native receipt while creating a new NCP
occurrence. Canonical metadata distinguishes `nativeDeclaredExecutionId`,
`nativeReceiptId`, `nativeScientificStatus` and the existing NCP identity fields.
Accepted `output_state_id` never replaces the original retained state record.
All native claims for physical validity, evidence admission, fault isolation and
stability remain false.

The occurrence uses `wls:ncp-occurrence`, ID `wls:ncp:<NCP execution id>`, and profile
`wls.retained-affine.v1`. Reopen resolves declarations and current rights again,
validates original NCP bytes/seals and native request/receipt/numerical/state identity
bindings using checked original native digest helpers, and checks receipt shape and
claim scope. It neither dispatches a worker nor calls the solver or admits a record.
Identity consistency alone is not authentication or independent scientific verification.

## Bounds and permission boundaries

The owner supplies a fresh `authorizeOwner(context)` callback with a finite
`{validUntil}` permit. Owner/source permissions fence preparation, dispatch,
admission, native inspection and delivery. Actual dispatched cancellation can retain
its sealed terminal outcome if current admission permission remains. Expiry before
admission creates no canonical result; expiry before delivery preserves a result
already admitted. There is no durable unadmitted-attempt journal or execute
idempotency key in this profile. Only explicit new execution can compute again.

At most two affine calls are active in a Node process, with no queue. Documents are
bounded to 128 KiB, each resolved closure to 64 records/256 KiB, and the whole dispatch
transport to 128 KiB. Owner callbacks have a five-second deadline. Ledger operations
are checked before/after awaits against a five-second preparation/fence budget;
a pending storage call is not cancelled by that check. Native worker defaults remain
1 MiB input/output, 1 GiB memory, ten CPU seconds and fifteen wall seconds. Native
mathematical contracts permit at most sixteen coordinates and constraint rows;
malformed dimensions can retain a failed NCP outcome without a scientific receipt.
No request selects commands, import paths, runtime limits, external URLs or actions.

## Original reference checks

The original selected kernel remains at GitHub revision
`ce7d41b27e8bea6b8b4a7519184f880e2f0052a3`. The original CLI and conformance tests
were added unchanged with their AGPL-3.0 notice. All seventy kernel/CLI checks run
inside the regular offline suite. Four additional original cross-instrument checks
passed with clean real Git checkouts of the exact FlowState and Telemetry pins,
using the installed pinned Python/NumPy environment. Those external checkouts are a
separate recorded compatibility prerequisite, not silently included in ordinary
source-copy reconstruction or a claim about either provider's full test suite.

The examples are authored mathematical and permission fixtures. They do not qualify
genuine source rights, physical constraints, production roles, complete prerequisite
acceptance, deployment licensing obligations or whole-work-order release.
