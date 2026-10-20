# Retained spatial asset delivery

The local map BFF can issue short-lived handles for complete original Point
GeoJSON or Gray8 TIFF source bytes. The supported source profiles are defined in
[retained-spatial-sources.md](retained-spatial-sources.md). Delivery reads an
existing completed occurrence and its original Ledger dependencies. It creates
no analysis, admission, source fetch or alternate canonical store.

The owner must explicitly associate each occurrence with a projection, product
and purpose. Sharing a product does not make an occurrence visible. The default
pin list is empty.

```json
{
  "schema": "wls.recorded-reader-bindings.v3",
  "projectionRefs": {"corridor": "owner:projection"},
  "purpose": "owner-approved-investigation",
  "domainRefs": [],
  "spatialAssetPins": [{
    "projectionRef": "owner:projection",
    "product": "corridor",
    "purpose": "owner-approved-investigation",
    "occurrenceRefs": ["wls:ncp:execution-00000000000000000000000000000000"]
  }]
}
```

These are illustrative identifiers. Configuration cannot grant source rights or
assert that an asset supports a finding. Each source, request and dependency must
independently satisfy its retained qualification, clocks, purpose and access
rules. The primary projection must be an original authorized query object; a
JSON copy cannot create an authorization key. Comparison access is also checked.
The existing v1/v2 reader manifests remain supported.

With nonempty valid pins and an explicit purpose, the session advertises
`retained-spatial-assets`. The same-origin session routes are:

| Route | Input | Result |
| --- | --- | --- |
| `GET /api/spatial-assets` | No query parameters | Configured choices as opaque tokens and ordinal labels, bound to the current view |
| `GET /api/spatial-asset?choice=…` | One unexpired configured-choice token | Handle, exact view scope and original-source descriptor |
| `GET /api/spatial-asset?ref=…` | One pinned occurrence reference | Handle, exact view scope and original-source descriptor |
| `GET /api/spatial-asset-status?handle=…` | One issued handle | Current source/view authorization check with the original fixed expiry |
| `GET /api/spatial-asset-bytes?handle=…` | One issued handle; optional `Range` header | Complete original bytes or one explicit inclusive byte range |

Choice listing checks the original primary and comparison views, then uses only
the exact primary projection/product/purpose pins. It discloses configuration
count and order, without source IDs, formats or availability claims. Choosing an
entry performs the full independent source qualification. No product scan or
comparison-pin union discovers additional sources.

No path, provider URL, replacement metadata or execution parameters are accepted.
Duplicate query keys and range headers are refused. A range must be exactly
`bytes=start-end`; suffix, open, multipart, leading-zero, unsafe and out-of-bounds
ranges are unavailable. Responses use fixed GeoJSON/TIFF media types,
`nosniff`, `no-store` and an attachment filename. This session route grants
internal source inspection only; an attachment header is a navigation defense,
not an independent export or redistribution permission.

The descriptor distinguishes complete source dimensions/resolution from the
retained computation's selection. It preserves original source, request and
occurrence digests; native execution/result identities; publication, capture,
availability and admission clocks; native creation precision; EPSG:4326 frame;
and the original selection. Physical observation time is unknown. A range of a
TIFF is a byte range, not a cropped image or a decoded preview.

| Resource | Bound |
| --- | --- |
| Original source | 32 KiB |
| Explicit range | 16 KiB |
| Opaque configured choices | 16 across the transport, fixed 60-second maximum lifetime |
| Handles | 32, fixed 60-second maximum lifetime |
| Disposable byte cache | 8 entries / 256 KiB, fixed 30-second lifetime and LRU eviction |
| Concurrent requests | 2, no waiting queue |
| Request duration | 3 seconds |
| Descriptor | 8 KiB |
| Owner pins | 16 scopes, 16 occurrences per scope, 128 occurrences total |

Choice and handle expiry are also bounded by the session and the currently known
authorization horizon. Repeated listing/status checks cannot extend an issued
token's lifetime. Wall-clock rollback cannot extend its monotonic lifetime.
View replacement, cutoff changes, session reset and access refusal invalidate
tokens and handles. A newly shorter permission retires the old advertised handle;
it does not silently change its expiry. Cache eviction removes only disposable
byte copies; retained evidence and original clocks are unaffected.

Every cache hit checks current source and view access and fresh source identity.
Missing or corrupted canonical source bytes cannot be concealed by the cache.
The cache therefore does not eliminate all Ledger IO. Its contents never act as
permission. Private authorization keys remain inside reader WeakMaps and are
not serialized into handles.

Compound authorizations carry the earliest relevant grant expiry or scheduled
revocation through later reads and response serialization. The sender checks
that bound immediately before commit. It holds the concurrency slot until HTTP
finish/close and destroys an unfinished response at the earlier access, session,
handle or request deadline. Bytes already delivered cannot be recalled.

The recorded map workbench offers these configured choices and shows original
metadata, separate source clocks, frame, Point count or raster dimensions and
pixel size. An explicit Point-text inspection reads at most 32 KiB, verifies its
original byte digest, then checks current status again before displaying inert
text. TIFF remains metadata-only. Handles, source text and transient status are
never saved in investigation or narrative state.

The panel removes source metadata/text at its fixed expiry, on view intent,
session/access loss or teardown. While idle it checks status every five seconds;
failed checks clear the panel. This is bounded polling, not instantaneous
revocation notification. A source authorization denial or known session loss
clears all protected panels; a local expired handle clears only that source.
Each read owns its cancellation signal, and late descriptor, byte, digest or
status completions cannot restore an invalidated view.

Internal inspection adds no download/export permission, rendered asset layer,
decompression, generic COG access, image preview, imagery inference or source-truth
qualification. The existing layer registry remains separately versioned. M19's
broader acceptance criteria remain open until their required implementations and
observations are recorded.
