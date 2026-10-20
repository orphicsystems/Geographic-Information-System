# Saved original graph selections

`wls.saved-graph-selection.v1` is an inert reference to an original graph record.
Its closed fields are `schema`, `scope`, `purpose`, `graphDigest`, `recordRef` and
`recordDigest`. Scope includes the exact product, projection admission, input
cutoff and display cutoff. The 2 KiB selection contains no source content,
permission, expiry capability, execution request or world-effective adjudication.
Original RFC3339 scope strings retain their existing admission-clock profile;
the narrower receipt-age display parser does not redefine these identities.

The full graph commitment uses the existing `wls-canonical-v1` codec. A portable
browser implementation agrees with the original codec on binary64 numbers,
negative zero, UTF-8 object-key ordering and the shared serialization vectors.
Object-key order is immaterial; array order and all original graph disclosures
remain committed. The selected original record has its own content digest.
Both browser and Rust validate original graph/detail contracts and source bytes
before deriving or accepting a selection. The shared corpus covers 31 cases,
including changed graph scope, purpose, disclosure, record identity, content,
additional authority fields and wire bounds.

Browser saved investigations use the closed v6 profile with required nullable
`scientific` and `graph` fields. Earlier profiles remain readable and closed.
The browser sends only selected references. The BFF pins the exact successfully
delivered graph/detail from the current session; a pending selection refuses a
save. Full-graph authorization remains active after inspecting one narrow record.
Explicit reload or a new view clears selection intent. Temporary unavailability
preserves the unsatisfied intent so a save cannot silently omit it.

Save, restore and narrative operations reopen the original full graph, its
selected detail and the full graph again. They verify the original commitment
and current authorization under the existing ten-second request deadline.
The BFF validates both scientific and graph bindings before changing the view.
The file writer rechecks permission, view, session and selection guards before
replacement. Restored browser panels independently check the saved fingerprint
before displaying the graph and the original detail before completing selection.
View, access and request generations reject obsolete replies. Narrative reads
and current state checks include the complete original graph guard; unavailable
steps do not expose their private notes.

Native files use closed v4 when a graph selection exists, with an optional
scientific selection. Scientific-only v3 and earlier profiles remain supported.
Strict parsing rejects duplicate keys and newer fields in older profiles, even
when null. Existing private 16 KiB files, fsync and rename remain in use.
The worker first reopens the exact projection, then any scientific detail/history
and graph/detail/graph under one ten-second overall preflight budget. Individual
projection reads are additionally capped at two seconds. Every read refuses
an already expired budget before connecting.

A native prepared restore expires after five seconds and must match the current
view generation. It validates the candidate projection and both complete pane
selections before installing either. A corrupt or missing graph cannot partially
replace the scientific pane. Restoring an older file without a pane selection
clears that selection. Save preflight expiry is checked before writing and again
after file fsync, before rename; expired preflight cannot replace an existing file.
Periodic graph refresh retains the original commitment. These bounded checks do
not constitute an atomic transaction with an external permission system.

Browser qualification uses actual Ledger-backed reads, keyboard selection,
pending-save refusal, fresh BFF/browser sessions, narrative steps and independent
graph-source revocation. Native qualification uses three separate save, reopen
and revoked processes with the production worker and widget under llvmpipe.
The saved bytes stay unchanged across reopen, original content stays exact, and
reads do not execute analysis or admit new records. Fixtures author their source
and permission declarations; they do not establish genuine rights, physical
relationships, production behavior, physical hardware or named assistive
technology acceptance. Other work-order requirements remain in the task ledger.
