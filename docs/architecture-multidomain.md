# WLS architecture — required multidomain engineering

Effective 21 October 2026. This architecture implements the user's full scope
directive through the [required work order](work-orders/WLS-Product-Scope-Expansion-2026-10-21.md).
It preserves the existing Ledger, Intake, NCP, query, native and browser services.
The implementation increment here supplies a validated capability catalogue and
one executable maritime candidate-analysis profile. Remaining domain algorithms,
live feeds and operational qualification are still required and unfinished.

## System structure

```mermaid
flowchart TD
  Sources[Authorized AIS, weather, charts, sensors, imagery, GNSS, land records]
  Intake[Existing Intake: bounded acquisition and source cursors]
  Ledger[Existing Ledger: originals, admission, rights, reviewed identities]
  Prepare[Owner preparation: exact immutable input closure]
  NCP[Existing NCP: registered occurrences, cancellation and bounded workers]
  Domain[Fixed domain modules: maritime, Earth/atmosphere, geomatics and other required domains]
  Results[Existing Ledger: separately admitted results and findings]
  Query[Existing query and BFF: rights-filtered projections and retained reads]
  Clients[Bevy, MapLibre, APIs and qualified operational interfaces]
  Evaluation[Independent references, measurement, model and decision evaluation]
  Sources --> Intake --> Ledger --> Prepare --> NCP --> Domain
  Domain --> Results --> Query --> Clients
  Ledger --> Query
  Domain --> Evaluation
  Evaluation --> Results
```

The capability catalogue is metadata beside this chain, not a new authority or
execution dispatcher. `contracts/platform/capabilities.v1.json` accounts for every
X01–X59 job and dependencies; `python/wls/capabilities.py` validates closed fields,
original authority ownership, unique identities, an acyclic dependency graph,
and operation references against the actual native registry. A required capability
can be unimplemented. A catalogue entry cannot mark itself qualified or name an
arbitrary executable. No network route, dynamic module loader or permission grant
is added by publishing the catalogue.

## One common foundation; explicit domain profiles

Each implemented domain module must supply a fixed source/normalization profile,
an immutable owner-prepared input contract, registered operation/version, bounded
resource policy, typed outputs/limitations, independent evaluation protocol and
rights-filtered view adapter. Source adapters, numerical kernels, model inference,
operational connectors and presentation remain separate roles. Adding a subject
does not require a separate app, database or generic remote execution interface.

The existing three-product frontend/query profiles remain closed and compatible.
New maritime, farm, atmosphere, GNSS and land views require negotiated profiles and
their own source/admission/read adapters. They are not silently inserted into old
product enums. The catalogue records required coverage now; a future UI must
advertise supported profiles separately from unfinished capabilities.

All modules share these data rules:

- Original source identity and acquisition/observation/availability clocks remain
  separate from entity review, analytical occurrence, inferred state and delivery.
- Quantities bind units, support, frame/epoch/datum, preprocessing, uncertainty and
  applicability. Numerical/forecast/classification scores retain their own meaning.
- Raw observations, corrected versions, modeled values, forecasts, scenarios and
  operator decisions have distinct profiles. Unknowns and conflicting branches
  survive cross-domain joins.
- Large raster/cloud/array products use qualified bounded artifact handles and
  manifests, not unlimited nested JSON. Each module has a declared maximum shape,
  deadline and memory/input/output profile; a caller cannot enlarge it.
- Admission and current rights are independently checked before processing and
  delivery. A model invocation is not an implicit external upload; numerical
  success does not certify a survey, weather warning, navigation plan or appraisal.

## Streaming and state

Acquisition/reconnect/replay cursors belong to existing Intake. Originals and
changes are retained before admission. Stream micro-batches must bind source
sequence/range, exact artifact closure, source/system clocks, declared coverage
and model/operator versions. Derived event windows and index buffers are disposable
projections, never a second canonical journal or occurrence ledger.

Configured acquisition/processing jobs require an explicit owner-authorized
registered workflow. A hover, saved-view reopen, query retry or rendering frame
does not dispatch analysis. Forecast issue time and knowledge cutoff bind both
training/evaluation and delivered products; later observations cannot improve an
earlier forecast invisibly. Gaps, expired permissions and unknown processing outcomes
remain visible instead of implicit replays or fallback synthetic evidence.

Streaming infrastructure and adapters remain unfinished. The first maritime
operation consumes an already prepared bounded observation window; it does not
claim a live receiver, global coverage, production throughput or source rights.

## First working slice: port-call candidates

`wls.maritime.port-call-candidates.v1` is registered through the existing bounded
Python WorkerHost and NCP registry. The owner pipeline's explicit `analyze` action
can request it; the recording must bind the exact same single original bundle
reference as the payload. The operation never acquires data, admits a result,
changes a view, chooses code or writes an execution journal.

Input profile `wls.maritime.port-call-request.v1` is closed and contains:

| Field | Contract |
|---|---|
| `inputRef` | Owner-prepared bundle identity; separate admission/access checks are required outside this kernel. |
| `cutoff` | Explicit RFC3339 knowledge cutoff with offset and at most milliseconds; no naive times or leap-second profile. |
| `port` | Port and original geometry refs; inclusive rectangular EPSG:4326 bounds in integer degrees × 10^7. West > east explicitly crosses the dateline. |
| `policy` | Immutable policy ref, 2–32 distinct position times, minimum observed span 0–604800 seconds and maximum gap 1–86400 seconds. |
| `observations` | At most 128 observations and 32 vessel refs. Each carries original id/source/vessel refs, observed and available clocks, and an E7 position or explicit missing position. Refs are at most 256 UTF-8 bytes. |

Availability cannot predate the observation in this non-forecast profile. Eligible
observations are sorted within each vessel by actual instant. Different spellings
of the same instant do not inflate sample count. Conflicting positions at one
instant refuse the request; same-position retransmissions keep all support refs
while counting one position time. Source observation IDs must be unique.

An outside-to-inside-to-outside sequence produces a candidate with original source
support, first/last inside times, exact observed milliseconds and entry/exit
evidence refs. Missing positions and over-budget gaps split windows; absent entry
or exit evidence is censored. No interpolation creates dwell or an arrival instant.
The semantic candidate ID excludes irrelevant post-cutoff observations. Input,
native worker output and NCP execution/result identities remain separately bound.

This is a rectangular geofence-visit prototype. It does **not** verify actual port
calls, berth occupancy, cargo, waiting time, complete AIS coverage, commercial
readiness or source truth. X06 remains partial until qualified geometry, rights,
independent genuine reference calls and delivery integrations pass.

## Next engineering dependencies

1. Add independently Ledger-resolved maritime source/geometry/policy preparation
   and source rights, raw AIS decoding/normalization, qualified vessel identity,
   bounded Intake replay and retained-result read adapters (X02–X06).
2. Validate actual port calls before enabling congestion, ETA/JIT, anomaly and
   emissions/routing products. Preserve their independent model/reference needs.
3. Implement common GIS/measurement/statistical/processing interfaces for the Earth,
   atmosphere, meteorology, survey/geodesy, GNSS, agricultural, twin, hydrographic
   and valuation modules. The catalogue's dependency graph controls order.
4. Extend views, APIs, operational connectors and full audit/release tooling to the
   expanded scope. Qualify genuine data, models, standards, current permissions,
   supported hardware, accessibility, throughput/recovery and decision usefulness.

The original incomplete shared-review-time local draft is preserved in its
original checkout and is not included in this architecture implementation.
