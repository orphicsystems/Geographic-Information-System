# Concrete authority and source integration gates

These findings preserve the 48-task scope. They do not authorize replacement
authorities, additional accounts, source collection or external distribution.

## Data Intake
At b680efc23cf517ad1003d4d1a16d4d9f7c4cc7d9 the actual Python entry is
`AcquisitionOrchestrator.run(AcquisitionRequest(source_id, parameters, requested_at))`.
It resolves SourceRegistry and AdapterRegistry bindings and calls SCOUT's
`run_scout`; it does not directly admit through a second WLS store.
`AcquisitionResult` carries native acquired/duplicate/source_unavailable/
adapter_failure/extraction_failure/persistence_failure outcomes. Failure can
leave earlier objects retained. A restored DurablePool is needed for correct
cross-process duplicate flags. The result itself has no execution identity.

T10 must bind the pinned runtime and its SCOUT dependency, attach distinct NCP
occurrence identity, preserve partial retention, and exercise checkpoint/retry/
cancellation/restart cases. Those runtime bindings are not implemented here.

## Ledger
The supplemental received Ledger ZIP has SHA-256
4b8a93afd88f9b3c7451439e17d5b1aaac1cbc72f7347f88267b2afc130362e0
and archive comment c6056da83a1841dfece43c51b60e99e894140d98. This updates the
planning inventory's “not attached” fact without changing the planned pin.
`src/domain/corpus.ts::queryAsOf` explicitly refuses WHAT_THE_SOURCE_KNEW.
Local immutable-file helpers use trusted filesystem assumptions, not independent
WORM. The repository includes admission/database machinery; none is duplicated
in WLS. T11 still needs actual transactional/readback/rights/recovery integration
and source licensing confirmation before reused code is distributed.

## NCP
At 861e29fa8f78e3f953991ca7f5f62790a3088df7 documentation requires operator-supplied
runtime bindings, admitted typed plans and separate execution attempts. Existing
namespace `ciw` remains intact. Discovery is not execution qualification. No
logistics worker registration or broad shell/MCP authority has been invented.
T15 requires the actual pinned runtime and operation-specific integration tests.

## Source and imagery gates
The 21 source-reference entries retain the research's caveats. All six action
gates are unknown until qualified evidence is recorded. Ontario 511 needs an
authorized developer key; do not create an account or persistent grant here.
CBSA historical/API limits, Comtrade redistribution, and Seaway/rail scope remain
explicit. OpenSky is not activated. No paid source is purchased.

The Globe .industrial-data captures are absent; synthetic inputs cannot close
that replay gap. T28–T31 additionally need a licensed paired-image fixture,
reviewed model/weights and independently labeled evaluation material. None is
present. Full source investigations and decision-value measurement remain unrun.

## Releases
Publication, deployment, external reports, customer delivery and custom C++/Julia
activation remain disabled. No outbound-notification mechanism is implemented.
The private repository checkpoint is not a production release or T48 completion.
