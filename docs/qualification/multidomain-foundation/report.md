# Multidomain architecture and first maritime worker

21 October 2026. This is a bounded engineering increment against the adopted
expanded scope, not a complete product or production/source qualification.

Implemented the [multidomain architecture](../../architecture-multidomain.md),
closed required-capability catalogue and its validator, strict maritime input
schema, and `wls.maritime.port-call-candidates.v1` through the existing NCP,
bounded WorkerHost and explicit owner pipeline. Existing schemas and operation
identities remain intact; the registry grows additively from 23 to 24 operations.

Fresh local verification: **88 targeted Python tests pass** across capability
validation, maritime contracts and actual worker/CLI execution, governance,
existing workers, chronology and imagery. The standalone demo yields one authored
candidate with 120000 observed milliseconds and reopens the same original native
result. The maximum 128-observation/32-vessel/256-byte-ref profile fits the actual
sealed owner-pipeline transport within the existing 1 MiB cap. No unbounded limits
or runtime dependencies were added.

The fixture covers exact source refs, explicit availability/offsets, late/future
data, same-time retransmissions/conflicts, dateline bounds, missing positions,
observation gaps, distinct vessels, censored windows and original-bundle binding.
No geofence candidate is promoted to a verified port call, berth, cargo event,
waiting time or complete coverage claim. The pipeline's native refusal remains a
refusal with null result; reopen performs no fresh execution.

X01 (architecture/catalogue), X03 (first observation/window contract) and X06
(first maritime derivation) are **partial**. The other 56 X jobs remain planned.
All 104 original tasks and all 32 D1 units remain accounted for; no full pass was
added. Catalogue metadata never grants permission or executes arbitrary handlers.

Remaining work includes independently Ledger-resolved source/geometry/policy
preparation, genuine authorized AIS and port-call references, live stream
acquisition/backpressure/replay, retained read and UI integration, models and all
remaining scientific/operational profiles, standards, independent evaluation,
hardware/accessibility, CI, packaging and production recovery. The complete
expanded audit/release integration also remains open. Earlier full-suite counts
and source freezes are historical; they do not qualify this new source.

Development failures remain distinct: the first regression collection detected
the absent module; the first standalone demo exposed registry initialization after
recording creation. The corrected order has a fresh-process regression and a
passing real demo. Neither failed attempt is counted as passed.

Exact tested engineering file hashes, command, version and scoped dispositions are
in [verification.json](verification.json), with [test output](tests.log) and the
[authored demonstration](demo.json). This report is not an independent review or
full qualification. Release remains **NO-GO**.
