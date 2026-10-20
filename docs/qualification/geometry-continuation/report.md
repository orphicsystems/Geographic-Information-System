# Revisioned geometry continuation

This checkpoint adds bounded authored Point/LineString/Polygon geometry, explicit
Save/Cancel/revert drafts, exact parent/history and evidence scope, plus selected
GeoEditor/Geoman integration. The new private v2 profile retains v1 identities.
See ../../map-workbench/geometry-editor/README.md for contract, geometry-policy,
upstream patch, persistence and remaining acceptance scope.

The first API history check exposed insertion-order comparison of semantically
identical stored records. Canonical digest comparison now preserves signed zero
and original field order. Independent read-only review identified a tiny crossing
missed by the original orientation tolerance; that vector is retained as a
regression. Cross-view v2 children now refuse rather than creating unreadable
mixed-view history. Request IDs require an actual string. Staged-file tests cover
revocation before and after staging, session expiry and cleanup. Two HTTP servers
sharing storage publish one child and report the competing conflict.

The initial actual browser failed because Geoman fetched its embedded image under
the existing same-origin CSP. A pinned build-time substitution now serves those
exact image bytes from the local application, without widening the CSP. That failed
receipt remains in history/initial. The local-marker development run passes the
coordinate/keyboard, revision/revert, invalid geometry, actual map marker and
revocation checks. The isolated lifecycle probe passes three cycles of rapid mode
changes, teardown during initialization, original host paint and complete owned
resource cleanup. Preliminary receipts are not frozen-source qualification.

A preliminary narrative run still read the previous checkpoint's manifest at
launch. Its receipt is explicitly marked unfrozen-development, retains that old
manifest under unfrozenManifestAtRun, and cannot qualify either source snapshot.
All final browser checks were rerun against the final frozen revision.

Full verification and current package/audit hashes are recorded in
verification.json after reconstruction and runtime checks. All 104 tasks and 32 D1 sections remain active;
source/model/adjudication/production/hardware/AT obligations are not fabricated.

The second review identified mode startup completing after cancellation and
Geoman reversing horizontal imported lines. Actual held-mode and reversed-line
probes reproduced both failures; those receipts remain under history/. The pinned
patch now returns/awaits the complete selected-mode startup and bypasses import
rewinding for validated WLS geometry. Pending history loads invalidate the prior
draft, draft inputs freeze during Save, and world-copy center longitudes normalize
before constructing a point. The expanded browser probes cover these triggers.


The frozen 570-file source snapshot `sha256:da7ccf24afe041d2d4e425690c20769e92fddb8b0dd8888be413161e64a3f84f` passes all nine qualification stages:
473 Python, 352 Node and 70 Rust tests, type checking, native builds and 154
unchanged upstream source pins. Offline reconstruction on this prepared Linux
host passes; 17 worker tests pass after rebinding the original checkout. All six
current CPU browser harnesses pass with no external requests. The private source
archive contains 576 listed files plus its manifest (577 ZIP members); both added
MIT notices are included. Stable receipt copies and hashes are in verification.json.
All 83 release gates remain open. These observations do not qualify genuine
source decisions, surveyed geometry, production actors, physical GPU or named AT.
