# Retained spatial source continuation

This continuation connects original Ledger source bytes and admitted spatial
requests to the existing RustGIS/NCP worker. It adds no browser execution route,
source downloader, canonical store or job journal. The complete T/F/M/D1 order
remains open; this report records bounded technical implementation.

The owner path supports the existing inspect-source, read-features and
read-raster-window operations. Request/source references are ordered and exact.
Each nonpolicy dependency requires its own record-specific product/purpose grant
at the request cutoff and now. Original terminal bytes are retained before the
delivery fence; revocation or expiry prevents delivery without deleting the
historical occurrence.

The Point profile is closed and bounded to 16 features, eight selected fields
and 32 KiB of original bytes. The TIFF profile permits one classic little-endian
uncompressed Gray8 image, explicit EPSG:4326 and at most 256 selected pixels.
Preflight refuses ambiguous IFDs, overviews, masks, unsupported encodings,
conflicting tags, overlapping storage and out-of-world extents. The existing
RustGIS implementation decodes tiles. The host independently checks the Point
subset and each selected original Gray8 byte.

Native inspection factors the existing product-occurrence validator without
expanding its product allowlist. The new source inspector validates native
identities, recording, selection, seals, outer worker receipt, both nested output
byte digests, decoded values and source/input/frame bindings. It executes no
worker. Source results now use an explicit new schema and shared canonical input
digest; the historical geometry schema and serde byte digest remain unchanged.
Original native bytes, IDs, timestamps and historical code digests remain intact.
Hashes demonstrate binding and integrity, not source truth or an independent
signature of historical worker execution.

Review then reproduced four permission races with an unchanged policy epoch:
an earlier ordinary grant or access grant expired during a later read, a grant
expired during the final epoch scan, and an already retained scheduled revocation
became active during that scan. Original code, test diagnostics and the earlier
passing 592-file reconstruction are retained under `history/before-expiry-fence`.
The common access fence now carries the earliest relevant grant/revocation
deadline through all awaits and checks it after the final epoch scan. It returns
that finite bound to callers; the spatial owner/reopen paths check it again at
return. Consumers that compose several authorizations must intersect their bounds
and check at final delivery; the M19 transport integration explicitly requires this.

The fixture TIFF generator is authored for this test profile. Pixel `(x,y)` is
`(x + 3*y) % 256`; its coordinates, rights declarations and samples qualify no
real source. Native-inspector tests also exercise the earlier overview fixture
and broader low-level worker inputs; those checks do not expand the owner
profile, which explicitly rejects overviews and nested Point properties.

The frozen 593-file snapshot `sha256:837992b0d1bbd213a609f025fa1a1cfc136aed6697a22e143b169195c320f759` passes all nine stages: 617 Python, 384 Node and 70 Rust tests, type checking, native builds and 154 unchanged upstream pins. Source-only offline reconstruction on this prepared Linux host passes, followed by 17 runtime checks after rebinding. Targeted suites pass 101 Python and 14 Node tests. The maximum measured inspection envelope is 442,729 bytes; dense Point and maximum TIFF envelopes are 275,864 and 167,701 bytes. All source-byte cases use the full 32 KiB bound. Exact receipts and hashes are in verification.json. The private source archive contains 599 listed files plus its manifest. No new browser/hardware claim is made.

M18 remains partial: queued native execution/backpressure, point-cloud and broader
decompression profiles, production cancellation/recovery and genuine product
qualification remain open. M19 asset handles/range transport and the other
independently buildable work-order requirements continue next. Licensed imagery,
offline models, independent judgments and approved production/hardware observations
remain specific external acceptance inputs.
