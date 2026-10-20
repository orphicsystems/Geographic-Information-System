# Saved scientific selections

A scientific selection is an inert reference to an original retained receipt.
`wls.saved-scientific-selection.v1` contains the exact product, projection admission,
input cutoff, view cutoff, owner-configured purpose and all sixteen original
summary fields. It contains no numerical output, permission object, executable
request, replay instruction or new evidence assertion. TypeScript and Rust share
26 validation and restore cases, including all eight existing numerical outcomes.

Browser saved investigations introduced the closed v5 profile with a required
`scientific` field that is either this reference or null. The current v6 profile
also includes the nullable [original graph selection](saved-graph-selections.md).
v1-v5 remain readable;
older profiles cannot acquire new fields. The browser sends only the selected
occurrence reference. The BFF derives the saved summary from the original history
and successfully delivered detail for the current session and exact view. A
pending or unavailable selection refuses saving. Explicitly reloading history or
changing the investigation clears the selection; explicit null saves no receipt.
The full history guard continues to cover every displayed scientific entry.

Before saving or opening, the BFF reads the original detail and history again,
verifies every pinned scope/identity field, and rechecks current permission for
projection, comparison, retrieval and scientific records. Saved-view/narrative
requests share a ten-second delivery deadline; scientific reads and final
permissions receive that same deadline and cancellation signal. Legacy projection
queries and retained-retrieval operations retain their own internal bounds; a
response that finishes after the shared deadline cannot commit a restored view or
be delivered. Browser save/restore clients allow twelve seconds. The file writer
checks the guard again before rename and the response checks it again afterward.
These checks are not an atomic transaction with a remote permission system.

A restore preflight commits the projection only after the exact receipt can be
reopened. Changed purpose, input/view cutoff, missing receipt or changed original
summary refuses rather than selecting a replacement. The panel then reads the
fresh history/detail and checks the saved selection before rendering. Request,
view and access generations suppress obsolete responses. Existing narrative
steps retain the same inert selection; availability and state polling recheck
all original scientific dependencies and hide unavailable step metadata. An
older poll made obsolete by a newly authorized history receives a stale refusal;
the client discards it and continues polling. The state client allows six seconds
for the server’s four-second budget. Polling pauses during the bounded restore
preflight; that preflight independently checks all restored dependencies. Other
access-check failures still clear the
scientific display.

Native files use closed v3 when only a scientific selection is present, or v4
when an original graph selection is also present.
v1/v2 remain supported without scientific fields. Bounded files (16 KiB), strict
JSON parsing, private directory/file modes and fsync/rename remain in place.
The saved selection itself is bounded to 8 KiB. Duplicate keys and fields from
newer profiles are refused before deserialization can discard them.

The native saved-file worker preflights scientific saves and loads with the exact
saved projection snapshot, then fresh retained detail/history and any graph
selection. All reads share one ten-second preflight budget; projection reads are
additionally capped at two seconds. Expired budgets refuse before transport.
This sequence does not claim a single cross-request authorization transaction.
It runs off the UI thread with one queued request. A prepared restore expires
five seconds after preflight and cannot replace a newer view generation. The
complete projection and both pane selections are validated before swapping any
visible view or selection. Permission failures clear unavailable content; ordinary failed preflight
preserves the prior projection. Restored scientific identities remain pinned
through periodic refresh. Existing five-second refresh clears values while
checking current access. Retained retrieval restoration remains a separate staged
read after the projection/scientific commit; its failure is shown explicitly.
The native in-memory “Pin view”/“Restore selection” controls still concern the
domain selection; the file controls persist the scientific selection.

The same checkpoint corrects a Rust product-display inconsistency for explicitly
unknown procurement procedure or lot identifiers. Both clients now use the same
empty identity component and preserve null fields and false actionability. Two
additional shared cases bring the product-display corpus to 48 cases.

Qualification uses authored Ledger/NCP records, CPU Chromium and explicit
llvmpipe rendering. It checks exact selection, pending-save refusal, process or
session restart, access revocation and unchanged read-time execution/admission
counts. It does not qualify physical validity, genuine source/model/benchmark
inputs, production deployment, physical hardware or named accessibility. T37 and
related acceptance tasks remain partial; see the task ledger and release gates.
