# Persistent scientific execution profile

The existing eight optional scientific operations now have an owner-only persistent
Ledger path, `services/pipeline/scientific.mjs` and `tools/execute_scientific.mjs`.
This extends the existing native NCP registry and immutable Ledger documents.
Python receives a bounded frozen read projection; it opens no database and writes
no competing journal. It cannot select an executable, import path, source URL or
larger resource policy.

An admitted `wls.scientific-request.v1` document of kind `wls:scientific-input`
binds every role and dependency to independently retained `wls:scientific-artifact`
records. The request cutoff must match execution scope. Every artifact has
access/retention/transformation/display qualification, product and exact purpose
scope. Current delivery checks preserve the additional access/purpose restrictions
through dependency closure. Original native bytes are passed unchanged. The frozen
transport is at most 128 KiB; the existing 1 MiB/depth-32 envelopes and bounded
process limits remain effective.

The explicit retained-document resolver computes document availability from the
maximum native known/admitted clock, requiring receipt consistency. It does not
rewrite instrument observations or change the older assertion-based resolver,
whose missing explicit availability remains unavailable. A completed result is
available no earlier than actual completion and its prerequisites.

Surface verification resolves report and expected request as different retained
roles, invokes the original `verify(report, expected_request)` under a fresh NCP
occurrence, and retains the original verification UUID. Reopening verifies seals
without recomputing. An explicit repeat creates new execution/result/verification
identities. Report tampering, substituted expectations, unavailable dependencies,
revocation and cancellation retain refusal semantics. This verifies postprocessing
against declared retained inputs; original integration, calibration adequacy,
publisher authenticity, physical plausibility and decision approval stay separate.

The tests exercise all eight existing optional operations through persistent
bindings, including distinct method/model/profile/covariance evidence. They use
author-owned synthetic scientific fixtures; they do not qualify real measurements,
real source rights, licensed imagery, production authentication or hardware.
Unsealed hard termination and the complete release recovery matrix remain open.
