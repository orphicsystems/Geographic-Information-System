# Retained spatial source preparation

The owner command `node tools/prepare_spatial_source.mjs LEDGER_ROOT OWNER_REQUEST_JSON`
resolves an admitted request and original source bytes from the existing Ledger.
Its JSON arguments are exactly `inputRef`, `product`, `cutoff`, `authority` and
`conditions`. It supplies no source path, network URL, inline replacement source,
worker selector or browser execution endpoint.

The request is a `wls:scientific-input` record with this closed document shape:

```json
{
  "schema": "wls.retained-spatial-request.v1",
  "operation": "wls.geo.read-features.v1",
  "purpose": "owner-declared-spatial-inspection",
  "cutoff": "2026-10-19T01:00:00Z",
  "sourceRef": "retained:source",
  "sourceDigest": "sha256:<original source byte digest>",
  "crs": "EPSG:4326",
  "verticalDatum": null,
  "parameters": {"bbox": [170, -10, -170, 10], "fields": ["label"]}
}
```

Request metadata binds `inputRefs: [sourceRef]`. The source is a
`wls:scientific-artifact` with `mediaType` equal to `application/geo+json` or
`image/tiff`. Both records and each nonpolicy dependency need their own retained
access binding, exact record-ID qualification and matching explicit purpose.
Access, retention, transformation and internal display must be allowed for the
product at the request cutoff and now. Reviewed terms and all dependencies must
be available at the cutoff. A permitted container cannot authorize an unqualified
dependency. Changed policy, expiry and revocation prevent delivery.
The access fence also checks the earliest permission expiry or already retained
scheduled revocation after all awaited policy reads. This bound is rechecked
synchronously when the owner/reopen path returns.

## Bounded source profiles

Both profiles accept at most 32 KiB of original source bytes. Requests are at most
8 KiB; the dependency closure is at most 32 records and 256 KiB. Original JSON is
decoded with fatal UTF-8 validation and the shared strict codec.

`wls.geo.inspect-source.v1` and `wls.geo.read-features.v1` accept a closed GeoJSON
FeatureCollection with at most 16 Point features. Feature IDs are required,
unique strings of at most 64 UTF-8 bytes. Each feature has at most 16 scalar
properties, with 32-byte keys and 64-byte string values. One to eight selected
fields are explicit. Coordinates are longitude/latitude; west greater than east
denotes an antimeridian-crossing query. Extra members, legacy CRS declarations,
nested properties and other geometry types refuse. The two operations currently
perform the same bounded Point filtering; neither asserts complete source coverage.

`wls.geo.read-raster-window.v1` accepts parameters
`{"level":0,"window":[x,y,width,height]}`. The first profile is a single-image,
little-endian classic TIFF: uncompressed, unsigned Gray8, BlackIsZero, one tiled
band, explicit geographic EPSG:4326, PixelIsArea, one north-up origin tiepoint.
There are no overviews, SubIFDs, strips, masks, alpha, palette, nodata tags or
rotation matrices. Unknown, duplicate, conflicting and overlapping tags/ranges
refuse before the decoder runs. Source dimensions are at most 256 per axis;
tiles are multiples of 16 up to 64 per axis, with at most 16 tiles. Windows are
in bounds and contain at most 256 pixels. The full source extent must be within
nonwrapping longitude/latitude bounds.

Structural preflight does not decode pixels. The existing fixed RustGIS
`cog::layout` / `cog::decode_tile` implementation performs decoding under the
existing NCP worker. Its f32 conversion exactly represents this Gray8 profile.
The host independently checks each returned sample against the corresponding
original uncompressed tile byte, bounded to the selected 256-pixel window.
The profile does not qualify generic COG traversal, wider numeric precision,
overview inheritance, missing-range fetching or real imagery.

## Native identities and reopening

The native recording binds ordered artifact references `[requestRef, sourceRef]`
and the exact derived worker payload. The owner retains the original sealed
occurrence bytes under `wls:ncp:<native execution ID>` before interpreting the
terminal disposition. Repeated explicit preparation creates a new native
occurrence. It never creates an alternate job journal.

`inspect-spatial-source-occurrence` performs read-only native run, evidence,
selection, operation, execution, result, seal, resource-receipt and byte-binding
validation. It validates both nested output byte digests and their decoded
structured values. It neither executes a spatial worker nor reseals an occurrence.
Historical code digests remain historical; they are not compared with today's
executable. The outer resource receipt belongs to the Python worker. The nested
Rust binding retains its code digest and original output bytes; no missing inner
timing or resource receipt is fabricated.

Source operations emit the distinct `wls.geospatial-source-result.v1` schema with
`inputDigestCodec: "wls-canonical-v1"`. The shared Rust binary64 parser determines
their input values and canonical input digest. Existing geometry results retain
their original `wls.geospatial-result.v1` schema and serde JSON byte hash.
Historical source results in the earlier schema are not silently reinterpreted by
the new inspector.

`reopenRetainedSpatialSource` resolves the original request/source again, verifies
metadata and ordered references, checks native bytes against those inputs and
rechecks current access. It returns original identities and disposition without
admission or replay. An abort before preparation creates no execution. Once a
sealed terminal outcome exists, a late abort cannot relabel or discard it.
Permission loss after execution prevents delivery while preserving the retained
historical outcome. An unsealed process termination supplies no invented receipt.

This workflow supplies bounded technical preparation and inspection. Genuine
source qualification, operational roles, product-specific geometry, generic raster
profiles, asynchronous job UI and production acceptance remain separate criteria.
