# Integration checks and remaining gates

## Actual upstream paths exercised

- **Data Intake:** native AcquisitionOrchestrator/execute_plan through SCOUT and
  DurablePool.restore. Tests cover capture, duplicate restart, revision, timeout,
  unchanged checkpoint on failure and unknown-rights refusal. DAF admission is not
  canonical Ledger admission. Extraction failures may retain earlier objects.
- **Ledger:** unchanged admitRecords and immutable-file helpers, compiled headlessly.
  Actual embedded PostgreSQL transactions cover retained bytes, admission, duplicate
  retry, refusal, conflict rollback and corrupted readback. This is an isolated
  synthetic qualification database, not an existing operational Ledger deployment.
- **NCP:** actual OperationRegistry, extension schema registry and runner. Seven
  allowlisted operations bind payloads to retained recording evidence and use the
  bounded worker host. Tests cover new replay occurrences, seal-checked reopening,
  timeout/cancellation/output limits, native Bench metrics and Recompiler dispositions.

Selected runtime sources are committed verbatim with source/destination hashes.
The remote source receipt also verifies pinned Git blobs. The retrieval-added trailing
newline was removed only when the result exactly matched the expected blob identity.
The SCOUT submodule commit belongs to repository ID 1340058242, now named
Notations-Compute-Runtime. Its namespace and pinned commit remain unchanged.

## Source-backed product gates

No source candidate is silently activated. Separate access/retention/transformation/
display/redistribution/commercial-use gates still apply. See source-access-attempts.json.

The direct address-pinned collector cannot resolve external DNS here. Ordinary
proxied probes received StatCan/ECCC terms pages, while CanadaBuys returned HTTP 403.
Those probes do not establish qualified acquisition, source rights or historical data.
No general proxy/redirect fallback was substituted into the hardened fetcher.

Ontario 511 needs an owner-provided authorized developer key. CBSA direction/history,
Comtrade redistribution, source-specific terms, revision normalization and real source
captures still require qualification. The original Globe .industrial-data captures are
absent. Synthetic fixtures and new unrelated captures cannot close that exact replay gap.

## Remaining engineering

The native authority modules have local integration evidence; an operational configured
Data Intake → Ledger → NCP → real projection → Bevy chain remains unfinished. The
current Bevy projection reader accepts synthetic v1 input, not arbitrary admitted data.
Source-specific normalizers, full entity adjudication, persistent application-level
saved investigations, linked product comparisons and comprehensive accessibility/
failure walkthroughs still need implementation and qualification.

RustGIS integration currently qualifies bounded inline Point GeoJSON and spherical
distance through the selected lower geometry crate. Raster/COG windows, polygon/route
intersections, datum grids and full spatial products remain unimplemented or refused.
GeoAI comparability checks and independent mask IoU/precision/recall are implemented;
model inference, image preparation and native overlays remain blocked/unimplemented.
The upstream model constructor can instantiate a model before a pinned offline loading
path is qualified. No model or inference runtime has been activated.

## Release gates

Owner-provisioned private CI is configured but unrun. Hashed Linux/Python3.12 wheels
and a source-only offline reproduction check exist; portability and hosted runner
qualification remain open. Software-rendered smoke timings are measured, not a physical
GPU/performance pass. Browser/WASM and assistive-technology qualification remain open.

Ledger and the pinned SCOUT tree have no reviewed root licence grant. Private integration
work does not assert distribution/deployment clearance. All three genuine-source product
walkthroughs and decision-usefulness measurements remain open. C++/Julia ADRs are
specified and disabled; their dependency gates and operational handover remain unaccepted.
