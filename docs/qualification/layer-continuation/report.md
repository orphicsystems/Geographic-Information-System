# Layer state and retained comparison continuation

The existing private draft now connects its selected layer control to host-owned
presentation state. A separate closed view-event profile, validated in TypeScript,
Python and Rust, accepts only the current projection and the two layers' visibility,
opacity and order. Source membership, provenance and rights cannot be supplied as
presentation intent. The source data and canonical/execution identities are unchanged.

Saved-view v3 retains the exact same-product/mode comparison projection as well as
presentation. Reopen independently checks both snapshots and current access;
recorded comparisons also require a stable policy epoch. Revocation removes both
layers and their source metadata. Historical v1/v2 views and narrative hashes remain
readable without inventing comparison state or replaying analysis. See
`../../map-workbench/layer-registry.md` for the precise profile and limitations.

The actual control supports keyboard opacity, Raise/Lower, source/access details,
expanded state and Escape/focus return. Input is coalesced and flushed before save.
The host registry restores visibility/order/opacity across style reload; temporary
map property changes do not replace it. Control metadata and displayed order follow
the host. No second layer controller, canonical store or execution journal is added.

Observed failures and corrections are retained under `history/`. The first
typecheck required an explicit nullable-state guard. A first browser test waited
for a response while the plugin had closed its panel after an outside interaction;
the test now reopens the real panel and awaits action/response together. The next
browser check revealed the plugin's unowned Background row despite a fixed target
list. The bound profile now omits that decorative control, limits Show/Hide All to
available host layers and disables automatic plugin layer discovery. The map toggle
also had white icon strokes on its white background; scoped CSS restores contrast.
No test was weakened to permit an extra evidence layer or substituted comparison.

The corrected CPU Chromium layer check passes visibility, keyboard opacity, order,
save-time flush, exact comparison restore, host provenance, panel toggle/Escape and
revocation clearing. The actual lifecycle check passes three maps and nine style
replacements across local/host presentation modes, with no orphan listeners,
controls, sources, layers, requests or workers after teardown. The ordered narrative
walkthrough also passes against the new saved-view profile. All three receipts bind
the exact source snapshot and record no external requests or JavaScript errors.
The compact control screenshot was visually inspected.

Full regression, clean reconstruction and packaging receipts are recorded in
`verification.json` when complete. These observations do not qualify genuine source
rights/dossiers, broad asset families, trained models, independent benchmark quality,
production/hosted CI, physical hardware or named assistive technologies. All original
104 tasks and 32 D1 sections remain active; independent engineering continues.

The complete current-host run passed all nine stages: 473 Python tests, 319 Node
tests and 70 Rust tests, plus TypeScript and native/map/worker builds. No tests were
skipped or cancelled. All 154 unchanged upstream source pins match. The exact
557-file source/input snapshot is recorded in the manifest; clean reconstruction
and package results remain separately reported.

Final verification: the same 557-file snapshot passed source-only offline
reconstruction and all nine stages. Seventeen native PDF/spatial/FrameMapper
checks passed after sequential runtime rebinding. The verified private source
package contains 561 members. Exact hashes are in verification.json. The full
inventory remains 104 tasks/32 D1 sections with 83 open release gates.
