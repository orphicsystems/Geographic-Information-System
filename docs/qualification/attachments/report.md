# Draft bounded attachment inspection

This draft extends T12/T15/T18/T21 and preserves the complete T/F/M/D1 order.
Release remains **NO-GO**; all 104 named tasks and 32 D1 review sections remain
in their owning ledgers. The base is `334c25ef563cf577d3cf3ecc3450e6df282ad2b4`.
Source/input revision and exact commands are recorded in `verification.json`.

## Implemented behavior

The fixed owner-only `wls.attachment.inspect.v1` operation resolves original
attachment bytes from native Ledger, checks record-specific historical/current
action and purpose permissions, then runs the existing bounded CPU/NCP host.
It handles retained UTF-8 text and a small stored/deflate ZIP profile. Exact raw
container and decoded-member identities, original-language text and line endings
survive without inferred requirements or revision relationships.

Traversal, duplicate and file/directory conflicts, special files, encryption,
unsupported ZIP features, corrupt data, excessive expansion, unsafe text and
nested archives/binaries quarantine the whole result. A second bounded full-stream
check rejects forged short sizes/CRCs that could otherwise expose only a prefix.
Member paths are never used to write files. PDF inspection is explicitly
quarantined as not enabled. No acquisition or implicit external request is added.

Native occurrence bytes, result/execution IDs and refusals are retained through
the existing canonical path. Reopening verifies original input identity and fresh
access without a new execution or admission. Tests cover cancellation, restart,
expiry/revocation and revocation while the outcome is being retained. The 32 KiB
input/16 KiB escaped text maxima are exercised against the sealed transport.

The packet integration test had a wall-clock expiry at 20 October 2026 00:00 UTC.
Its clock is now fixed to the authored scenario, and the existing explicit advance
across expiry remains. No application rights gate was relaxed.

## Validation

Final snapshot validation passed 429 Python tests, 292 Node tests, TypeScript
type checking, all 154 upstream file pins and `git diff --check`. Exact commands,
exit codes, elapsed times and log hashes are in `verification.json`. The source
manifest was verified before and after the run. The audit retains 104 named tasks
and 32 D1 review sections without inventory issues. Release reconciliation has
86 open gates: the previous 83 plus the three current-revision qualification,
source-only reproduction and source-package gates that were not rerun here.
Earlier targeted checks passed 21 Python cases and seven Node cases; the final
suite additionally covers the maximum-size real pipeline and refreshed source pins.
The first Python test attempt failed because its test setup constructed a native
recording before installing the existing NCP import binding. That test setup was
corrected; no runtime import fallback or altered assertion was introduced.

## Limits and continuation

These are authored fixtures and local CPU development checks. PDF/OCR, larger or
other archives, qualified source acquisition, notice/lot attachment binding and
genuine original-language revision pairs remain open. No real source rights,
canonical production authority, genuine dossier or adjudication was invented.
The existing TED/Seaway normalizers and historical candidate IDs are unchanged.

Native GUI/full Rust workspace, browser graphics, physical GPU/AT, source-only
offline reproduction, hosted CI and installed-package qualification were not rerun
for this draft. Historical receipts remain evidence only for their original
revisions. The release reconciliation must keep these current-revision gates open.

Git read/write access and expected-head lease/checkpoint pushes were verified.
The initial REST metadata request returned Forbidden; after the user approved
local drafts and private pushes, `gh pr create --draft` succeeded through GitHub's
GraphQL route. That route then confirmed repository ID 1424870323, private
visibility, and open draft PR #1 with the exact pushed head. The lease was released
on main at `b63ae0c1e7cf15530e1ada80e63aea6f910c45f5`; implementation remains
on the draft branch. See `publication.json` for the observed GitHub response.

Next: qualify the existing text/ZIP profile against authorized attachment captures,
bind exact notice/procedure/lot references at acquisition/admission, implement a
separately pinned bounded PDF extraction profile, and review genuine revision pairs.
All remaining source/material/entity, native/browser, temporal/spatial/model/index,
production/recovery/CI/hardware and full release criteria remain active in the
continuation and audit. The branch is a review checkpoint, not whole-order acceptance.
