# Bounded authored geometry

The local browser supports one transient Point, LineString or single-ring Polygon,
with explicit New, Save, Cancel and revert-draft actions. Coordinate entry is a
keyboard alternative to drawing. Saved history shows exact geometry, degrees,
EPSG:4326 longitude/latitude, parent revision/hash, evidence links and bound view.
Revert copies an older geometry into a new child; it never replaces prior bytes.
There is no distance/area tool or surveyed-accuracy claim.

`wls.planar-degree-simple.v1` accepts at most 64 coordinate positions, counting
polygon closure. It preserves input coordinates and signed zero. It refuses extra
dimensions, nonfinite/out-of-range coordinates, holes, repeated nonclosing vertices,
backtracking, touching/crossing nonadjacent edges, longitude span or edges >=180°,
and degenerate rings. Proper crossings use orientation signs. A conservative
1e-12 degree-squared orientation/area tolerance and 1e-12 degree bounding tolerance
refuse uncertain touching/degeneracy; this is a sketch policy, not a robust geodesic
or surveying computation. Geoman may unkink a sketch before emitting a polygon;
only a single Polygon component is accepted, with an explicit UI limitation. WLS
persistence does not repair, round, unwrap, orient or split geometry.

The additive `wls.annotation-write.v2` request separates capability, request ID,
view generation and projection ID from draft content. The host derives the local
session author and exact product/cutoff/projection/admission/data-mode binding.
That author is not an authenticated production identity. New drafts stay private
and `canonicalAdmission:false`. Legacy v1 Point records and hashes remain readable.
A v2 child may follow v1, with the existing parent hash; a v2 line cannot downgrade
to v1 or switch its exact bound view. V2 drafts with no evidence links remain bound.

Current source access, projection generation, session expiry, cancellation and
parent context are checked before staging, before publication and before response.
Evidence links must belong to the current authorized projection. Separate server
instances use an exclusive local filesystem write lock and reload full ancestry
before comparing parent revision/hash. Immutable files are staged, synced and
published by exclusive hard link; bounded O_NOFOLLOW reads reject corruption,
forks and gaps. Locks left by a crash require operator recovery; they are not stolen.
A successful publication whose response is lost remains a private revision; an
exact request retry in the same unchanged session/view returns its retained result.
After other state changes or restart, reload history before resolving a conflict.

Narrative annotation snapshots use schema-aware reconstruction. Capture happens
inside the mutation queue; narrative head publication rechecks its commit guard.
Old narrative hashes and old annotation revisions are not rewritten.

The selected candidates are GeoEditor 0.11.2 and Geoman Free 0.9.1, both MIT and
MapLibre 6 compatible. Exact source/npm identities and licenses are retained here.
`tools/map_editor_patch.mjs` verifies bundle SHA-256 before applying narrowly
anchored build-time changes: disable document-wide editor shortcuts, feature
console logging and cross-layer marker styling; cancel stale mode activation;
await complete draw/edit activation and teardown; preserve validated coordinate
order on import instead of Geoman/Turf rewind; serve the exact bundled PNG from the same local origin.
The CSP remains unchanged. No node_modules file is modified. The lockfile includes
GeoEditor's declared React peers and nested layer-control 0.13.0; neither is mounted
or imported through a React entrypoint. WLS's existing layer registry remains the
only presentation authority. No GeoEditorLayerAdapter is instantiated.

The wrapper owns Geoman initialization/destruction and the temporary feature store.
File import/export, attributes, history, snapping, topology, measurements and
helpers are disabled. The WLS form owns controls; plugin toolbar and global
shortcuts do not provide additional write paths. Teardown removes listeners,
controls, Geoman sources/layers and leftover editor selection layers; outstanding
initialization and rapid mode changes are fenced. Actual CPU browser receipts are
under `docs/qualification/geometry-continuation`; development and failed receipts
are separate from any final frozen-source verification.

This is a bounded private annotation profile. Complete linked-native workflows,
genuine source/dossier decisions, production actor/role integration, all supported
physical hosts and named assistive-technology observations remain open under M16
and its dependencies. It does not admit source observations, inventory, routes or
Ledger evidence.
