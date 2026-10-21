# World Logistics System — required product scope expansion

**Effective:** 21 October 2026, America/Toronto.

**Authority:** the user's directive to expand the product scope to the domains and capabilities they supplied. This is an adopted scope amendment, not a list of optional opportunities or a replacement of the original product requirements.

**Repository baseline for this document:** main `8b457fb9dcf700043214859398bfb5ab898be3b4`. Existing implementation/status records remain in [the current status index](../status/current.md); the [20 October work order](WLS-Project-Work-Order-and-Status-2026-10-20.md) is a historical handover.

**Deliverable of this request:** product charter, scope/work-order amendment and expanded task register. The scope amendment initially specified all X jobs. The subsequent [first engineering increment](../architecture-multidomain.md) partially implements X01/X03/X06; the other 56 remain planned. No X job is fully accepted or release-qualified.

## 1. Expanded product premise

World Logistics System is an evidence-backed spatial intelligence and operational decision-support product spanning **maritime and international trade, agriculture, infrastructure/asset twins, hydrography, high-precision positioning, land economics, and Earth and Atmospheric Science**. The existing materials exposure, Ontario–Great Lakes corridor and procurement revision products remain required. The TRADEWIND polyethylene profile remains part of that scope; maritime and the other domains extend it rather than replacing it.

Users must be able to connect observations, assets, places, time and explicit analytical models to reproducible investigations, APIs and operational workflows. The product must support live and historical data, qualified processing, spatial/temporal analysis, useful forecasts and constraints, source drilldown, saved investigations and measured decision benefit. Visualization alone does not deliver these capabilities.

Maritime/international trade is the first implementation priority because the user identified it as the densest immediate opportunity. **All listed domains, including the added Earth and Atmospheric Science stream, remain required product coverage.** Phasing controls delivery order and dependency readiness, not whether the product includes a domain. Existing admission, execution, rights, privacy, current-access and scientific-applicability requirements apply to each track.

## 2. Required coverage

| Required product area | Capabilities included | Required work |
|---|---|---|
| AIS analytics and port-call intelligence | Live/historical vessel density, port calls, waiting/congestion, congestion prediction, ETA/JIT arrival scoring, reception-gap/route anomaly review, weather/bathymetry/terminal fusion, waiting-time emissions estimates and APIs. | X03–X11, X31–X32 |
| Port and terminal digital twins | LiDAR/reality capture, BIM, bathymetry, IoT and AIS fusion; asset/equipment trajectories; cargo-flow and berth-allocation scenarios; O&M. Includes mid-tier ports and bulk/container-specific workflows. | X12–X13, X24–X25, X31–X32 |
| Routing and resilience | Versioned maritime route graphs, draft and channel constraints, chart/depth/tide/weather/current applicability, emissions-control/risk zones, time/fuel/emissions alternatives and disruption/sea-to-inland scenarios. | X10–X11, X14–X16 |
| Trade and chokepoint visibility | Port-call activity, transit delay, qualified cargo/trade enrichment, AIS/satellite/other-feed disruption signals, predictive indicators and multimodal exposure for logistics, finance and risk teams. | X17–X18, X31–X32 |
| Port/channel hydrographic products | Analysis-ready depth, survey/change/dredging products, quantified uncertainty and seamless land–sea data for port navigation-support and climate resilience. | X19–X20 |
| Agriculture | Farm/field twins; satellite/UAV/soil/weather/GNSS fusion; prescriptions and controlled closed-loop interfaces; soil organic carbon and regenerative MRV; yield risk, agrivoltaics and precision guidance. | X21–X23, X27–X28 |
| Broader 3D / vertical asset twins | Infrastructure, utilities and selected asset-class twins; inspection/O&M and update history; LiDAR/photogrammetry/AI feature-extraction pipelines delivered as bounded services/APIs. Coastal/port-adjacent assets are included. | X24–X25, X31–X32 |
| Hydrography beyond ports | Coastal and inland water models, flood/hazard/resilience and insurance-support analytics, bathymetric change and satellite/LiDAR/acoustic fusion. | X19–X20, X26 |
| GNSS | Correction services and hybrid PPP-RTK integration, selected low-cost high-precision stacks, coverage/service-quality products and agriculture/construction/autonomy integration. | X27–X28 |
| Land economics / valuation | Spatial AVM layers, cadastral/parcel enrichment, qualified 3D visibility/asset attributes and valuation features for mass-appraisal or investment-support workflows. | X29–X30 |
| Earth, atmosphere, meteorology and advanced geomatics | Software tools, geomatics, GIS/integration, surface/atmospheric remote sensing, image processing/photogrammetry, statistics, terrain/mobile GIS; radiation/thermodynamics, dynamics, synoptic/storm/radar/NWP, climate/high latitudes, chemistry, space/radio science, time-series/numerics, snow/ice/hydrometeorology, field/geodetic surveys, adjustment, multisensor/3D, cadastral/survey law and reproducible research. | X33–X59; hydrography also X19–X20/X26 |

These are capability requirements. AISdb, AIS-catcher, Open Waters AIS, GeoServer-style streaming, MariGeoRoute-style research and AgOpenGPS-style guidance are candidate reference implementations, subject to actual source/interface/licence review. Named startup maps, ports, twins and commercial examples supplied by the user establish the opportunity context; this amendment does not assert independently verified funding, customer demand, partnerships or existing WLS integrations with them.

## 3. Scope accounting and status

| Work register | Jobs | Current accounting |
|---|---:|---|
| Original T/F/M programme | 104 | 27 recorded bounded passes, 69 partial, 3 not run, 5 not enabled, per the owning ledgers at this baseline. |
| Required expansion X01–X59 | 59 | X01/X03/X06 partially engineered; 56 planned; none fully accepted. |
| **Current numbered job scope** | **163** | Original IDs and statuses retained; new X jobs tracked separately. |
| D1 design review units | 32 | Separate from the numbered-job denominator; all remain open at section acceptance. |

The [expanded CSV register](WLS-Expanded-Task-Register-2026-10-21.csv) contains **195 rows: 163 numbered jobs plus 32 D1 review units**. The historical 27/104 figure remains a historical original-programme count. Against the expanded numbered scope, 27/163 is approximately 16.6% recorded passes; neither percentage measures effort or whole-product readiness. Adding scope changes the denominator, not the amount of completed work.

Later main changes already include a versioned TRADEWIND polyethylene profile and corrections to licence/status records; consult the current status index and the original ledgers for their actual evidence and limits. Do not treat the old work order's audit findings as proof that no remediation has occurred since its baseline. This amendment leaves those actual implementation statuses intact.

The original T/F/M/D1 audit/release tools do not yet incorporate X jobs. X01/X32 require their integration before any expanded completion/release claim. An original 104-task audit passing does not demonstrate that this 163-job scope is complete. Release remains **NO-GO**.

## 4. Shared architecture and operational requirements

- Intake acquires authorized observations; Ledger retains originals and canonical/adjudicated revisions; NCP owns registered analysis/processing occurrences. Rust/Python workers and query/BFF/native/browser clients reuse these authorities.
- Preserve raw source payload, provenance, source and system clocks, versioned identities, coordinate/reference frames, units, quality, dependency lineage and corrections. Keep live observations, forecasts, inferred states, scenarios and decisions separately typed.
- Support bounded streaming rates, burst handling, backpressure, cancellation, replay, source outages and stale/degraded UI states. Commercial global coverage, latency, availability and enrichment quality require measured provider-specific acceptance; regional rollout cannot be advertised as global coverage.
- Record standards/profile versions rather than inferring compatibility from a product name. Examples include AIS message families, supported ENC/IHO/chart/survey profiles, geospatial/BIM exchanges and selected GNSS correction protocols. Qualify actual editions and representations before claiming interoperability.
- Expose versioned APIs and selected TOS/VTS, terminal, IoT, GIS/BIM and positioning interfaces under least privilege. No arbitrary shell/URL/SQL bridge, substitute evidence store, public deployment or paid/new-account activation is implied by a scope amendment.
- Qualify use-specific licences, privacy, retention and commercial redistribution. Port/terminal, farm, vessel/position, cadastral and operational telemetry can have different access and sensitivity. A public endpoint is not a permission grant.
- Numerical/AI output requires applicable inputs, independent evaluation and explicit limits. A position gap is not concealment; vessel count is not cargo tonnage; a depth raster is not navigation clearance; a model carbon estimate is not a verified credit; an AVM is not a certified appraisal.
- Required operational capabilities stay in scope. Physical actuation, safety-critical routing, survey certification, legal valuation or other regulated use proceeds through its applicable operator, hardware, standards and acceptance boundary. This is a qualification dependency, not deletion of the capability.

## 5. Required job register — X01–X59

Every entry below is required. X01/X03/X06 have a bounded first engineering increment; all other entries are planned and not started. The existing stack/workers and authored fixtures may be reused after interface/rights review; their existence does not close an X job. Acceptance requires the named genuine/reference, integration, model and operational evidence at the declared scope.

### X01 — Shared product charter and domain contracts

**Status:** partial — first engineering increment; whole-job acceptance open. **Scope:** required. **Track:** Common foundation.

**Dependencies:** expanded scope directive. **Existing programme:** T03/T04/T14; M04; D1.

**Deliver:** Publish the expanded product charter, customer/decision matrix, cross-domain ontology, named geographic rollout and scope ownership. Retain the original polyethylene, inland corridor and procurement investigations.

**Acceptance:** Every domain in Section 2 maps to required jobs, a decision workflow and acceptance evidence. Version the original 104-task baseline separately; integrate the new X register into subsequent audits and release reconciliation without claiming it has been implemented.

### X02 — Sources, standards, rights and coverage

**Status:** planned / not started. **Scope:** required. **Track:** Common foundation.

**Dependencies:** X01. **Existing programme:** T01/T02/T09/T10/T43; M02/M03.

**Deliver:** Inventory exact source/provider revisions, AIS message profiles, hydrographic/chart products, weather, terminals, agricultural imagery/soil, GNSS, parcels and transactions. Record standards editions, geography, update rates, coverage, licence, privacy, retention, API and commercial-use constraints.

**Acceptance:** Each enabled feed has separate permitted-action/purpose/principal decisions and a measured coverage statement. Named startup maps, pilot examples, open tools and competitor activity are research leads, not verified market demand, source permission or promised integrations.

### X03 — Streaming evidence and temporal quality contracts

**Status:** partial — first engineering increment; whole-job acceptance open. **Scope:** required. **Track:** Common foundation.

**Dependencies:** X01/X02. **Existing programme:** T04/T05/T10/T13; F03/F08/F09.

**Deliver:** Define event-time, acquisition, receipt, publication, usable availability, source sequence, revision, position/frame, clock precision and quality for AIS, IoT, weather, GNSS and other streaming observations. Preserve raw payloads and corrections.

**Acceptance:** Duplicate, out-of-order, late, corrupt, conflicting and missing observations retain identity and explicit quality. Replays reproduce historical availability without inventing observations or turning a sensor gap into zero activity.

### X04 — Bounded streaming ingestion, storage and replay

**Status:** planned / not started. **Scope:** required. **Track:** Common foundation.

**Dependencies:** X02/X03. **Existing programme:** T10/T11/T12/T15/T42; D1.

**Deliver:** Implement authorized adapters, bounded queues/backpressure, incremental retention, restart cursors, cancellation and deterministic historical replay through existing Intake/Ledger/NCP ownership. Evaluate AISdb, AIS-catcher, Open Waters AIS and streaming GIS patterns against their actual interfaces/licences before selecting dependencies.

**Acceptance:** Run sustained input, burst, outage, restart and replay cases at declared rates and retention budgets. Retained observations, analytical occurrences and delivery receipts remain distinct. No tool choice creates an alternative canonical evidence journal.

### X05 — Vessel, port, facility and inland identity graph

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X01/X03. **Existing programme:** T14/T16/T17/T36; D1.

**Deliver:** Create reviewed vessel/MMSI/IMO alternatives, port/anchorage/berth/terminal geography, facility ownership candidates and sea-to-inland connections with source versions and effective intervals.

**Acceptance:** Reused/spoofed MMSI, conflicting vessel dimensions, changed port geometry and ambiguous ownership preserve alternatives. Geographic proximity does not prove a commercial cargo relationship or legal identity.

### X06 — Historical and live port-call reconstruction

**Status:** partial — first engineering increment; whole-job acceptance open. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X04/X05. **Existing programme:** T13/T15/T17/T36.

**Deliver:** Derive reproducible arrival, anchorage, berth, departure and dwell episodes from qualified AIS and corroborating port/terminal observations. Expose thresholds, gaps and event revisions with exact source support.

**Acceptance:** Compare calls and event-time errors to an independently reviewed reference set across different vessel/port/coverage conditions. Partial calls, coverage loss and disputed berth occupancy remain explicit; AIS position alone is not berth ground truth.

### X07 — Density, congestion and waiting-time analytics

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X06. **Existing programme:** T22/T23/T34/T36/T45.

**Deliver:** Deliver historical and current density, queue, berth utilization and waiting-time views, with explicit spatial boundaries, eligible-vessel denominators and observation coverage. Add congestion forecasts for declared horizons.

**Acceptance:** Validate observed aggregates against call references; evaluate forecasts on held-out dates/ports with frozen baselines, error metrics and coverage. Display predictions separately from observed events and report stale feed status.

### X08 — ETA and just-in-time arrival scoring

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X06/X07/X10. **Existing programme:** T15/T32/T34/T35/T45.

**Deliver:** Produce ETA and just-in-time arrival advice from vessel history, voyage state, weather and authorized terminal/berth inputs. Record forecast issuance, target event, lead time, model/version and applicability.

**Acceptance:** Measure ETA errors and JIT usefulness on unseen voyages against agreed operational baselines, including unavailable berth inputs. Scores have declared meaning; forecasts do not claim guaranteed arrivals, savings or emissions reductions.

### X09 — Anomaly and route-deviation intelligence

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X04/X05/X06. **Existing programme:** T14/T17/T34/T36.

**Deliver:** Detect reception gaps, unexpected position/speed changes, route deviations and declared risk-zone interactions, preserving evidence and competing explanations. Include analyst review and revision workflows.

**Acceptance:** Evaluate reviewed positive/negative events, precision/recall, false alarms and geographic reception bias. A missing AIS signal does not prove deliberate concealment, misconduct, sanctioned activity or vessel loss.

### X10 — Weather, water-depth and terminal fusion

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X02/X03/X05. **Existing programme:** T13/T16/T25/T26/T35.

**Deliver:** Bind vessel observations to versioned forecasts/observations, currents, tides, chart/bathymetric surfaces and authorized terminal state. Resolve horizontal/vertical reference, units, precision and time applicability.

**Acceptance:** Unknown draft, water level, terminal state or datum cannot become a safe-depth or berth-clearance assertion. Independently validate transforms, temporal joins, correction propagation and unavailable input handling.

### X11 — Waiting-time emissions and voyage impact

**Status:** planned / not started. **Scope:** required. **Track:** AIS and port-call intelligence.

**Dependencies:** X06/X07/X10. **Existing programme:** T15/T17/T22/T35/T45; F04/F05/F06.

**Deliver:** Calculate declared-model fuel/emissions estimates for waiting and voyage scenarios using evidenced vessel/engine/activity assumptions. Expose factors, scope, uncertainty and missing measurements.

**Acceptance:** Keep estimated emissions separate from measured fuel and verified reductions. Compare the declared model against independent reference data where available; preserve assumptions and avoid double-counting waiting/activity intervals.

### X12 — Port and terminal spatial twin

**Status:** planned / not started. **Scope:** required. **Track:** Port and terminal digital twins.

**Dependencies:** X05/X10. **Existing programme:** T14/T25/T27/T36; M07/M19.

**Deliver:** Integrate retained LiDAR/reality capture, BIM, bathymetry, AIS and authorized IoT into a versioned port/terminal asset model: berths, access areas, cargo-handling assets, equipment trajectories and maintenance state.

**Acceptance:** Demonstrate updates and history for a genuine authorized terminal/port fixture, with shared asset IDs, transformations, acquisition age and source coverage. AIS does not invent cargo manifests, equipment telemetry or internal terminal operations.

### X13 — Cargo-flow, berth and equipment planning

**Status:** planned / not started. **Scope:** required. **Track:** Port and terminal digital twins.

**Dependencies:** X06/X12. **Existing programme:** T15/T23/T35/T36/T45.

**Deliver:** Deliver bounded cargo-flow scenarios, berth allocation, equipment-path/usage analysis and O&M workflows for selected bulk/container operations. Bind constraints and telemetry to the asset twin and retain operator review.

**Acceptance:** Evaluate schedules/scenarios against terminal-approved references and feasibility constraints, including stale/unavailable data. Show counterfactual versus executed operations; operational control needs its own qualified authorized interface.

### X14 — Maritime route graph and chart constraints

**Status:** planned / not started. **Scope:** required. **Track:** Routing and resilience.

**Dependencies:** X02/X05/X10. **Existing programme:** T14/T25/T26/T34; D1.

**Deliver:** Construct a versioned navigational graph from licensed ENC/chart or qualified equivalent data, recording applicable S-57/S-101 or other supported profiles. Model draft, air draft where relevant, tides, channel limits, closures, emissions-control and risk areas.

**Acceptance:** Port/segment references, editions, warnings, transforms and source precision are reproducible. Unknown or unsupported constraints produce unavailable/refused routes. A prototype graph is not an approved electronic chart or navigation certificate.

### X15 — Weather-aware voyage routing and optimization

**Status:** planned / not started. **Scope:** required. **Track:** Routing and resilience.

**Dependencies:** X10/X11/X14. **Existing programme:** T15/T26/T34/T35/T45.

**Deliver:** Implement bounded route alternatives with vessel-specific constraints, weather/current scenarios, fuel/emissions/time objectives and explicit trade-offs. Preserve exact inputs, objective weights and operation identities.

**Acceptance:** Compare against qualified route/reference cases for feasibility, objective outcomes, compute limits and reproducibility. Advisory and operationally approved profiles remain distinct; no autonomous vessel actuation or safety claim is inferred from solver success.

### X16 — Resilience and disruption scenario planning

**Status:** planned / not started. **Scope:** required. **Track:** Routing and resilience.

**Dependencies:** X07/X13/X15/X17. **Existing programme:** T23/T34/T35/T36/T45.

**Deliver:** Model closures, weather delays, draft restrictions, alternate ports/routes and sea-to-inland transfers with coverage-aware scenarios, assumptions and uncertainty. Show consequences for material exposure and procurement investigations.

**Acceptance:** Reconstruct independently reviewed historical disruptions and compare scenario outcomes against declared baselines. Preserve missing capacity, capacity rights, costs and intermodal transfer constraints instead of inventing feasible alternatives.

### X17 — Trade and chokepoint visibility

**Status:** planned / not started. **Scope:** required. **Track:** Trade and chokepoint visibility.

**Dependencies:** X06/X07/X05. **Existing programme:** T19/T20/T22/T23/T36.

**Deliver:** Publish port-call activity, transit delays and chokepoint signals joined to independently qualified trade/cargo series and inland networks. Support geographic/commodity/time comparisons and source drilldown.

**Acceptance:** Vessel counts, modeled cargo and officially reported trade remain separately labelled with units and denominators. A call does not establish cargo tonnage or commodity; avoid causal claims from correlation and compare modeled volumes against independent series.

### X18 — Predictive supply-chain and risk data products

**Status:** planned / not started. **Scope:** required. **Track:** Trade and chokepoint visibility.

**Dependencies:** X09/X16/X17. **Existing programme:** T34/T36/T39/T45; D1.

**Deliver:** Deliver API and analyst products for port/logistics, finance and insurance users: disruption indicators, predictive horizons, material/corridor exposure, watchlists and evidence-backed alerts using qualified AIS/satellite/other feeds.

**Acceptance:** Use held-out temporal/geographic evaluation, lead-time and false-alert measurements, explicit exposure/model lineage and permitted-purpose controls. Do not claim insurance pricing, underwriting authority or financial returns without the relevant independent acceptance.

### X19 — Port and channel bathymetry and dredging change

**Status:** planned / not started. **Scope:** required. **Track:** Port/channel hydrography.

**Dependencies:** X02/X03/X10. **Existing programme:** T25/T26/T28/T31/T35; F04/F05.

**Deliver:** Produce analysis-ready depth surfaces, survey comparisons and dredging/change products with acquisition method, footprint, vertical reference, water-level corrections and propagated uncertainty. Record the applicable survey/IHO standard profile.

**Acceptance:** Compare with independent survey/control data and quantify detectable change against uncertainty and sampling support. Navigation-safety or dredging acceptance requires the applicable qualified hydrographer/operator review, not a visually plausible raster.

### X20 — Seamless land–sea and coastal models

**Status:** planned / not started. **Scope:** required. **Track:** Port/channel hydrography.

**Dependencies:** X12/X19/X26. **Existing programme:** T25/T26/T27/T35.

**Deliver:** Fuse qualified land elevation, acoustic bathymetry, bathymetric LiDAR and satellite-derived bathymetry into explicit coastal/port-adjacent models for resilience and asset analysis.

**Acceptance:** Retain source boundaries, footprints, resolutions, missing cells and uncertainty; validate tidal/vertical transitions and held-out control. No interpolation hides an unsurveyed navigation area or turns SDB into a qualified survey.

### X21 — Agricultural digital twin and closed-loop optimization

**Status:** planned / not started. **Scope:** required. **Track:** Agriculture.

**Dependencies:** X02/X03/X24/X27. **Existing programme:** T14/T15/T25/T27/T35; M07/M19.

**Deliver:** Model farm/field/management units and fuse authorized satellite/UAV, soil, weather and GNSS observations into versioned farm-state and optimization workflows, including prescription generation and controlled feedback interfaces.

**Acceptance:** Demonstrate a genuine field workflow with reviewed agronomic references and explicit intervention logs. Qualify operator authorization, bounded command validation and fail-safe states before closed-loop actuation; planning output is not proof of a field action.

### X22 — Soil carbon, regenerative MRV and yield risk

**Status:** planned / not started. **Scope:** required. **Track:** Agriculture.

**Dependencies:** X21/X25. **Existing programme:** T17/T28/T31/T34/T45; F04/F05/F06.

**Deliver:** Deliver sampled/model-supported soil organic carbon, yield risk and regenerative monitoring/reporting/verification layers with method, depth, management, sampling, uncertainty and remote-sensing lineage.

**Acceptance:** Use independent ground/sampling references and held-out farms/seasons. Carbon stock, change, modeled benefit and verified credit are separate; additionality/permanence and verifier approval are not implied by a map.

### X23 — Agrivoltaics, prescriptions and guidance integration

**Status:** planned / not started. **Scope:** required. **Track:** Agriculture.

**Dependencies:** X21/X22/X27/X28. **Existing programme:** T15/T26/T27/T35/T45.

**Deliver:** Provide agrivoltaics suitability/impact scenarios, variable-rate prescription artifacts and precision-guidance integration for declared equipment interfaces, using versioned crop/soil/weather/terrain/position inputs.

**Acceptance:** Validate spatial alignment, prescription bounds and equipment compatibility against independent references. Retain operator confirmation and rollback. Evaluate AgOpenGPS-style patterns as references; do not assume its hardware or community code is an already qualified WLS dependency.

### X24 — Vertical asset twins for infrastructure and utilities

**Status:** planned / not started. **Scope:** required. **Track:** Broader 3D / asset twins.

**Dependencies:** X01/X02. **Existing programme:** T14/T25/T27/T36; M07/M19/M27.

**Deliver:** Deliver versioned twins for selected infrastructure, utility and asset classes, including port/coastal assets. Link geometry, semantic attributes, inspection history, operating/maintenance observations and evidence.

**Acceptance:** A genuine authorized asset investigation supports exact revision/inspection drilldown and update history. Clearly distinguish captured geometry, inferred features and owner-approved operational state; a generic city renderer does not satisfy the asset workflow.

### X25 — LiDAR, photogrammetry and AI feature-extraction service

**Status:** planned / not started. **Scope:** required. **Track:** Broader 3D / asset twins.

**Dependencies:** X02/X03/X24. **Existing programme:** T12/T15/T25–T31/T39/T43.

**Deliver:** Provide bounded processing APIs/jobs for reality capture, photogrammetric products and declared AI feature extraction, returning analysis-ready, rights-bound artifacts with model/configuration/transform provenance.

**Acceptance:** Qualify selected sensor/model/dataset families, independent feature accuracy, maximum resource/latency/storage and supported deployment targets. No implicit external model upload, arbitrary model download or irreversible edit of originals.

### X26 — Coastal and inland water, flood and resilience analytics

**Status:** planned / not started. **Scope:** required. **Track:** Hydrography beyond ports.

**Dependencies:** X02/X10/X19. **Existing programme:** T15/T25/T26/T34/T35/T45.

**Deliver:** Deliver multi-sensor coastal/inland water and bathymetric-change products, flood/hazard scenarios and resilience/insurance-support layers, with hydrological forcing and asset exposure.

**Acceptance:** Validate against independent water-level, survey or event references across declared conditions. State model applicability, return-period/probability meaning, vertical uncertainty and omitted drainage/defence conditions; hazard is not a verified loss estimate.

### X27 — GNSS correction and PPP-RTK service integration

**Status:** planned / not started. **Scope:** required. **Track:** GNSS.

**Dependencies:** X02/X03. **Existing programme:** T04/T10/T15/T26/T39; F03/F04/F12.

**Deliver:** Implement or integrate qualified correction/PPP-RTK profiles and supported distribution protocols, including selected RTCM/NTRIP profiles where applicable. Preserve reference frame/epoch, antenna/mountpoint, correction age, integrity and source permissions.

**Acceptance:** Measure accuracy, convergence, correction age, latency, availability and outage behavior against independent control on named hardware/conditions. Clock reconciliation or a source accuracy claim does not qualify a GNSS service.

### X28 — Regional high-precision positioning and low-cost stacks

**Status:** planned / not started. **Scope:** required. **Track:** GNSS.

**Dependencies:** X27. **Existing programme:** T15/T26/T27/T38/T41/T45.

**Deliver:** Deliver coverage/service-quality analysis and supported positioning integration for agriculture, construction and autonomy, including selected low-cost receiver/stack configurations and degraded-service handling.

**Acceptance:** Run representative regional/obstruction/mobility tests with independent position truth and named hardware. Expose privacy/access for sensitive tracks. Guidance/control activation requires its own validated operator and safety boundaries.

### X29 — Spatial automated valuation and cadastral enrichment

**Status:** planned / not started. **Scope:** required. **Track:** Land economics / valuation.

**Dependencies:** X02/X24. **Existing programme:** T14/T17/T25/T34/T45; D1.

**Deliver:** Build versioned parcel/address/transaction enrichment and spatial valuation layers with jurisdiction-specific permissible inputs, comparable selection, feature provenance and declared valuation dates.

**Acceptance:** Use independently held-out transactions/regions/time, coverage and bias/error measures, and legal parcel identity review. Estimated market value is distinct from an official appraisal/tax assessment; respect jurisdictional and source restrictions.

### X30 — 3D valuation attributes and investment intelligence

**Status:** planned / not started. **Scope:** required. **Track:** Land economics / valuation.

**Dependencies:** X25/X29. **Existing programme:** T25/T28/T31/T34/T35/T45.

**Deliver:** Derive evidence-linked visibility, building/terrain attributes and other qualified 3D valuation factors from imagery/LiDAR, and integrate them into transparent mass-appraisal or investment-support scenarios.

**Acceptance:** Independently validate attributes and incremental valuation benefit against a matched non-3D baseline. Preserve measurement uncertainty, missing geometry and local regulation; do not claim certified valuation or investment performance from model fit.

### X31 — Shared APIs, workbench and operational system interfaces

**Status:** planned / not started. **Scope:** required. **Track:** Cross-domain delivery.

**Dependencies:** X03/X05/X12/X21/X24/X27/X29/X35/X37/X40/X41/X42/X45/X47/X48/X52/X57/X58. **Existing programme:** T06/T36–T40; M04–M19/M27–M29.

**Deliver:** Deliver one coherent native/browser/API product with bounded streaming/historical views, maps/3D, timelines, alerts, reports and saved investigations. Define and implement selected TOS/VTS, IoT, BIM/GIS and customer API integrations under explicit interface versions and authority.

**Acceptance:** Exercise tenant/purpose/rights isolation, exact source drilldown, reconnect/replay, stale/degraded states, compatibility and measured rate/latency/resource budgets. Demonstrate each required domain workflow; a set of disconnected demos is insufficient.

### X32 — Expanded acceptance, evaluation and release reconciliation

**Status:** planned / not started. **Scope:** required. **Track:** Cross-domain delivery.

**Dependencies:** X01–X31/X33–X59. **Existing programme:** T35/T38/T41–T45/T48; M28–M32; D1.

**Deliver:** Extend task/release audit tooling and acceptance records to all X jobs, then execute genuine per-domain workflows, independent model/decision evaluation, standards/licensing, supported-host accessibility, streaming performance, production recovery and delivery checks.

**Acceptance:** All 163 numbered jobs and 32 D1 review units are accounted for; every required capability has actual scoped evidence or an explicitly unresolved gate. Provide exact source/model/run identities and honest release decisions. Scope inclusion is not implementation completion, and deferring a track does not remove its requirement.

### X33 — Software tools and reproducible scientific/geospatial pipelines

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/EECS2031.

**Dependencies:** X01/X03/X04. **Existing programme:** T05/T12/T15/T43; D1.

**Deliver:** Provide versioned CLI/API workflow tools, file/artifact handling, checked process/IPC boundaries, automation, error diagnostics and reproducible scientific/geospatial job definitions across the approved Rust/Python/JS stack.

**Acceptance:** Reconstruct a bounded pipeline from pinned source/configuration and authorized artifacts; test malformed input, process failure, cancellation and restart. Coursework completion is not a prerequisite for a product test, and tool execution cannot bypass Ledger/NCP ownership.

### X34 — Geomatics reference systems and engineering foundations

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE2615.

**Dependencies:** X01/X02/X10. **Existing programme:** T25/T26/T35; F03–F08.

**Deliver:** Implement declared coordinate/reference frames, geodesy, survey/control observations, units, epochs, measurement quality and transform provenance across terrestrial, coastal, GNSS and Earth-observation workflows.

**Acceptance:** Validate against independent controls with declared tolerances and complete horizontal/vertical/epoch applicability. Unknown grids, survey quality or datum transforms remain unavailable; visual alignment is not engineering survey acceptance.

### X35 — GIS and spatial-analysis product workflows

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE3600.

**Dependencies:** X24/X26/X34. **Existing programme:** T14/T25/T26/T34/T36; D1.

**Deliver:** Provide versioned vector/raster spatial selection, overlay, proximity/topology and network analysis with explicit geometry, temporal scope, metric/area model, support and uncertainty for each product domain.

**Acceptance:** Use independently checked genuine spatial cases and adversarial geometry/CRS/boundary cases. Retain exact feature/relationship identity, partial coverage and reproducibility; map projection distance cannot silently become physical/geodesic distance.

### X36 — Remote sensing of the Earth's surface

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4220.

**Dependencies:** X02/X25/X34. **Existing programme:** T25/T28–T31/T35; F04/F05.

**Deliver:** Deliver qualified satellite/UAV surface-observation products with sensor/band response, calibration, atmosphere/illumination, geometry, cloud/valid masks, acquisition time and preprocessing lineage. Support declared classification, change and biophysical indicators for the product domains.

**Acceptance:** Validate against independent field/control/reference data and held-out geographic/seasonal conditions. Keep reflectance/radiance, indices, classifications and inferred physical quantities distinct, with applicability and uncertainty; imagery access does not establish model/data redistribution rights.

### X37 — GIS and multi-source data integration

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4600.

**Dependencies:** X04/X34/X35. **Existing programme:** T04/T10/T11/T14/T17; D1.

**Deliver:** Integrate vector, raster, point cloud, sensor/stream, cadastral, BIM and tabular observations through versioned schemas and existing admission. Preserve source semantics, CRS/time/units, quality, conflicts and source/asset/entity identity.

**Acceptance:** Demonstrate a genuine heterogeneous investigation with explicit transformations, lineage and reviewed joins. Test conflicting identities, missing units, changed schemas and later corrections; no implicit first-source-wins canonical merge or hidden data-quality repair.

### X38 — Image processing and photogrammetry

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4630.

**Dependencies:** X25/X34/X36. **Existing programme:** T12/T15/T25–T31/T35.

**Deliver:** Provide bounded image enhancement/filtering, registration, orthorectification, camera/geometry models, feature matching and selected photogrammetric point-cloud/orthomosaic products, retaining camera/sensor and ground-control provenance.

**Acceptance:** Measure registration/reprojection and held-out control/geometry error for the selected pipeline and imagery. Keep training/tie/control/evaluation points distinct; reject unsupported geometry, units or resource demand. Processing success is not a surveyed accuracy claim.

### X39 — Probability, statistics and uncertainty evaluation

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** SC/MATH2930.

**Dependencies:** X01/X02. **Existing programme:** T17/T31/T32/T34/T35/T45; F04–F07/F16; D1.

**Deliver:** Implement declared sampling, descriptive/inferential statistics, estimation, probability-model and forecast/decision evaluation contracts with uncertainty, spatial/temporal dependence, missingness and selection-bias handling.

**Acceptance:** Test declared estimators and assumptions against independent analytical/reference cases and genuine held-out evaluations. Separate reported score, calibrated probability, confidence/credible interval and measurement uncertainty; preserve native numerical policies rather than silently repairing covariance or claiming significance from dependent samples.

### X40 — Atmospheric remote-sensing products

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4230.

**Dependencies:** X10/X36/X38/X39. **Existing programme:** T13/T15/T17/T28–T35.

**Deliver:** Deliver selected atmosphere-observation/retrieval products such as cloud/aerosol, temperature/humidity profiles or other supported quantities, with instrument/channel, retrieval method, calibration, vertical/horizontal support, valid time and quality flags.

**Acceptance:** Independently compare supported retrieval quantities against applicable ground/profile/reference observations with uncertainty and coverage. Distinguish sensor radiances, retrieved atmospheric state and weather forecasts; unsupported quantities/conditions remain explicit rather than generic AI estimates.

### X41 — Digital terrain modeling and terrain-derived products

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4640.

**Dependencies:** X19/X20/X25/X34/X38. **Existing programme:** T25/T26/T27/T35; M07/M19.

**Deliver:** Provide declared DTM/DSM/DEM construction and surface representations, ground filtering/interpolation, breaklines, terrain derivatives and hydrologic/coastal joins with resolution, support, acquisition and datum lineage.

**Acceptance:** Validate against independent ground/control data and declared terrain classes, quantify vertical/derivative error and missing support, and preserve DTM versus DSM meanings. Hydrologic conditioning/interpolation remains a visible derivation; an unsurveyed cell cannot become certified depth or terrain.

### X42 — Mobile GIS and location-based services

**Status:** planned / not started. **Scope:** required. **Track:** Earth and Atmospheric Science. **Competency reference:** LE/ESSE4695.

**Dependencies:** X27/X28/X35/X37. **Existing programme:** T06/T27/T38–T40/T43; M08/M09/M29.

**Deliver:** Provide mobile field/location workflows, declared geofencing/proximity, offline authorized capture and maps, GNSS quality context, synchronization/conflict review and scoped field observations linked to retained evidence.

**Acceptance:** Test named device/network/offline conditions, accuracy/latency, reconnect conflicts, stale permissions, usability/accessibility and least-privilege location retention/consent. Mobile observations are proposals until admitted; background location or a device fix does not grant collection, sharing or operational-control permission.

### X43 — Atmospheric radiation and thermodynamics

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3030.

**Dependencies:** X34/X36/X39. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide declared radiative-transfer, energy-balance, atmospheric thermodynamic-state and stability calculations with sensor/spectral support, humidity/pressure/temperature conventions, units and assumptions.

**Acceptance:** Validate against independent analytical/reference cases and applicable observed profiles. Conserve the declared physical quantities, expose approximation/range limits, and keep modeled radiative/thermodynamic state separate from observations.

### X44 — Atmospheric dynamics and gas/fluid mechanics

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3040; LE/ESSE4130; SC/PHYS4120.

**Dependencies:** X39/X43. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Implement or integrate qualified dynamical diagnostics/models using declared equations, scales, coordinate frames, boundary conditions, forcing and approximations for atmospheric flow and relevant gas/fluid processes.

**Acceptance:** Compare independent benchmark flows and conservation/stability/error behavior across declared regimes. Do not treat a local numerical result as a validated weather, hydraulic or operational forecast outside its applicability.

### X45 — Synoptic meteorology and storm-system intelligence

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4050; LE/ESSE4051; LE/ESSE4240.

**Dependencies:** X10/X39/X43/X44. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Deliver observation/analysis workflows for synoptic patterns, fronts, pressure/wind structures, storm evolution and weather-system impacts, including reviewed historical cases and issued operational context for maritime, agricultural and asset decisions.

**Acceptance:** Validate event diagnosis, thresholds, lead time and false/missed alerts against independent meteorological references. Distinguish observation, analysis, forecast and official warning; a WLS interpretation cannot impersonate an issuing weather authority.

### X46 — Cloud physics and radar meteorology

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4120.

**Dependencies:** X38/X39/X40/X43. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Integrate qualified radar and cloud-observation products with declared radar geometry, calibration, attenuation/clutter/beam effects, microphysical assumptions, precipitation phase/rate and cloud support.

**Acceptance:** Compare supported retrievals against independent radar/gauge/profile or reference data with coverage and uncertainty. Beam gaps, blocked returns or missing retrievals do not become no-rain/no-hazard claims.

### X47 — Numerical weather prediction workflows

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4140.

**Dependencies:** X03/X04/X39/X44/X45/X46/X51. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide bounded versioned NWP integration/workflows with initial/boundary conditions, assimilation applicability, grid/vertical/time conventions, parameterizations, forecast issue/valid times, ensembles and retained operational products.

**Acceptance:** Use independent forecast verification and frozen baselines on unseen periods/events; record lead-time error, ensemble reliability, compute/storage budgets and unavailable inputs. Preserve original external-model identity and forecast vintage; no future observations leak into historical predictions.

### X48 — Climate variability, climate change and high-latitude climate

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4160; SC/GEOG4205.

**Dependencies:** X39/X40/X43/X44/X51. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Deliver climate/variability diagnostics and scenario products with baseline periods, models/ensembles, forcing/scenario, scale/downscaling and high-latitude applicability, including port/coastal, agricultural, infrastructure and land exposure.

**Acceptance:** Separate historical observations, hindcasts, projections and scenarios; verify against independent applicable records and quantify uncertainty, bias and spatial/temporal support. Weather anomalies are not automatically attributable climate trends, and scenarios are not deterministic predictions.

### X49 — Atmospheric chemistry and air-quality intelligence

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3130.

**Dependencies:** X39/X40/X43/X44. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide supported atmospheric-chemistry/air-quality observations, retrievals and declared transport/reaction diagnostics with species, units, sensor/calibration, emissions/meteorological inputs and model lineage.

**Acceptance:** Independently validate the selected species/products and transformations against suitable references. Separate concentrations, emissions and inferred exposure; do not invent unsupported health/regulatory compliance or causal source attribution.

### X50 — Space environment and radio-science techniques

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3280; SC/PHYS4330.

**Dependencies:** X27/X28/X34/X39/X40. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Integrate supported space-environment/ionospheric and radio-observation/propagation profiles, retaining frequency/bandwidth, antenna/calibration, timing, position/frame, link geometry and applicable environmental corrections. Connect qualified effects to GNSS and remote-sensing integrity.

**Acceptance:** Validate selected radio/space-environment diagnostics against independent references and named hardware where applicable. Signal absence is not physical absence; do not assume spectrum/transmit permission or active space hardware from a data-analysis requirement.

### X51 — Time-series, spectral analysis and advanced numerical methods

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4020; SC/MATH4141.

**Dependencies:** X33/X39. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide declared sampling/resampling, time-frequency/spectral and numerical-solver/interpolation/integration profiles with missingness, aliasing, numerical conditioning, convergence and approximation controls.

**Acceptance:** Compare with independent analytical/numerical references, verify error/convergence and sampling/window assumptions, and expose unsupported conditions. Scientific spectral analysis does not silently enable the separately gated retrieval-ranking spectral branch or override native exact/tolerant policies.

### X52 — Hydrometeorology, snow and ice dynamics

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** SC/GEOG4210; SC/GEOG4310.

**Dependencies:** X19/X26/X39/X43/X44/X45/X48. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide supported precipitation/runoff/water-energy, snowpack/melt, ice-state and dynamics products for floods, coastal/inland systems, high-latitude ports and corridor resilience, with explicit forcing, phase, support and model state.

**Acceptance:** Verify against independent gauges/snow/ice/survey or event references, balance and error limits. Modelled ice conditions or runoff cannot alone certify vessel/road/structural safety, and missing snow/ice observations remain unknown.

### X53 — Field and advanced survey workflows

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE2630; LE/ESSE3660.

**Dependencies:** X27/X28/X34/X42. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Support authorized field survey planning, instrument/control/station metadata, raw observation capture, checks, closures, field-book history and reviewed corrections, including mobile-to-office integration.

**Acceptance:** Use named instruments/control and independent check observations to demonstrate tolerances, field closures and repeatability. Preserve original observations and reviewer identity; a field entry is not automatically a certified or legally accepted survey.

### X54 — Overdetermined-system analysis and survey adjustment

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3630.

**Dependencies:** X34/X39/X51/X53. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide declared observation/functional/stochastic models, weighted adjustment, constraints, rank/conditioning, residual/redundancy and sensitivity diagnostics, with explicit covariance and correction provenance.

**Acceptance:** Use independent solved/reference networks and malformed/singular/correlated cases to verify residuals, covariance and uncertainty at declared tolerances. Do not silently repair stochastic models, discard observations or conflate exact-affine feasibility with tolerance-based least squares.

### X55 — Geodetic surveys and physical/space geodesy

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE3640; LE/ESSE4620.

**Dependencies:** X27/X28/X34/X53/X54. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Deliver supported geodetic network, reference-frame/epoch, ellipsoid/gravity/geoid/height and space-geodetic observation transformations/workflows with station/control and model provenance.

**Acceptance:** Validate against independent geodetic controls and supported model grids with declared datum/epoch/tide conventions and uncertainty. An unavailable geoid/grid or temporal frame is an explicit refusal, not a zero correction.

### X56 — Advanced remote sensing and geomatics multi-sensor integration

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4615; LE/ESSE4680.

**Dependencies:** X03/X34/X36/X38/X39/X40/X55. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide selected advanced sensing and multi-sensor fusion profiles with measurement synchronization, extrinsic/intrinsic calibration, platform pose/frame, observability, shared dependencies and sensor-specific error models.

**Acceptance:** Evaluate on independent multi-sensor references with calibration/registration/time-error and held-out generalization checks. Correlated/shared inputs are not counted as independent corroboration, and fusion cannot erase incompatible source frames or unknown quality.

### X57 — Cadastral studies and survey-law workflows

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4660; LE/ESSE4670.

**Dependencies:** X29/X34/X53/X54/X55. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Support jurisdiction-versioned cadastral records, parcel/boundary evidence, survey plans, competing legal/spatial interpretations, reviewer/authority provenance and links to valuation/land workflows.

**Acceptance:** Validate authorized representative records and conflict/revision cases with qualified jurisdictional review. Distinguish cadastral geometry, occupation, legal boundary, ownership and modeled value; software output cannot resolve legal title or issue a professional opinion without the applicable authority.

### X58 — Advanced 3D geospatial techniques

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4690.

**Dependencies:** X24/X25/X34/X38/X41/X56. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Provide selected advanced point-cloud/mesh registration, reconstruction, segmentation, multi-resolution representations and 3D spatial-analysis workflows across infrastructure, coastal, agricultural and valuation assets.

**Acceptance:** Measure geometry/feature error and resource/LOD behavior against independent controls and held-out assets, preserving coordinate precision and provenance. Display simplification, inferred surfaces and changed geometry remain explicitly derived artifacts.

### X59 — Reproducible domain research and validation programme

**Status:** planned / not started. **Scope:** required. **Track:** Earth/Atmospheric Science and advanced geomatics. **Competency references:** LE/ESSE4000 — 3.00 and 6.00 credit variants.

**Dependencies:** X01/X02/X33/X39/X51. **Existing programme:** T04/T05/T15/T17/T25–T35/T45; F03–F19; D1 as applicable.

**Deliver:** Maintain scoped research questions, reviewed protocols, licensed datasets, preregistered/declared comparisons, reproducible experiments and research-to-product acceptance records for the expanded domains.

**Acceptance:** Deliver actual independently reviewable study packages, positive/negative findings, exact source/model/code/runtime identities and declared limits. Preserve the two supplied academic project variants as references; neither a work package nor a repository report awards course credit, academic approval or research validity.

## 6. Delivery sequence

1. **Foundation:** X01–X05 and the original rights, licensing, CI, production and shared-contract prerequisites. Freeze the expanded charter, standards/coverage matrix and registered stream contracts. Preserve existing material/corridor/procurement delivery.
2. **Maritime delivery:** qualify port-call/identity and fusion before congestion/ETA/JIT, anomaly and emissions products. Extend through twin/terminal planning, constrained routing/resilience, trade/chokepoint risk and hydrographic outputs. Dependencies, not the numerical X order alone, govern execution.
3. **Shared spatial/positioning and Earth/atmosphere delivery:** build asset/processing and GNSS capabilities in parallel where independent of port data; qualify agricultural, coastal/inland, valuation and X33–X59 Earth/atmospheric/meteorological/geomatics workflows against their own real references and required interfaces. Software/statistical/geomatics foundations may proceed before later-ID application jobs; the dependency graph governs execution.
4. **Full product integration:** X31 joins every required domain to coherent APIs and native/browser investigations. X32 accounts for every original and expanded acceptance unit, measures standards/performance/security/accessibility/decision usefulness and produces a supported release/rollback handover.

Dependencies such as X20→X26, X21→X24/X27 and X16→X17 intentionally cross track boundaries; the register is a dependency graph, not a promise that each earlier ID is finished before a later track begins. No funding, delivery date, accuracy, customer integration, global feed access or regulatory approval is assumed. Delivery estimates require the implementation/asset/target assessment; do not fabricate an ETA from the scope size.

## 7. Required evidence and closure

For each domain, retain an authorized genuine investigation and independently reviewed references, not only synthetic fixtures. Record input/source/model/standard versions, geography and coverage, actual code/runtime identity, original NCP/retained-result bindings, commands/run receipts, failures, measured accuracy/resource/latency/availability, permissions, reviewer/operational scope and remaining limits. Forecasts use held-out time/geography and frozen comparison baselines. Changes are compared at reproducible source/knowledge cutoffs.

Required deliverables include reusable data/API products and supported workflow demonstrations, with fresh rights checks, history/corrections, save/reopen, source evidence and explicit unavailable states. Reopening a product view does not silently create a new analytical occurrence or rewrite an admitted observation.

The expanded product is complete only when the original T/F/M and D1 obligations and all X01–X59 requirements have actual accepted evidence. A phased or narrower initial release must identify its exact subset and retain all remaining required tracks as unfinished; it cannot be called completion of the full product. Original optional implementation choices such as a particular plugin or later language remain optional, but the required domain capabilities in Section 2 are not.

## 8. Earth and Atmospheric Science stream — supplied academic reference

The user supplied the following 2024–25 York calendar excerpt as an additional scope reference. Course codes/titles, credit weights and the approval/elective structure below are preserved from that excerpt. The linked pages have not been independently checked here for current calendar changes, prerequisites, equivalencies or graduation applicability. The excerpt's wording “Passed” is a supplied curriculum label, not a verified statement that any named person passed these courses.

### Supplied core — seven courses, 21 listed credits

| Course | Supplied title | Credits | Product competency job |
|---|---|---:|---|
| [LE/EECS2031](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/655f7e365686dbd32ce4b62d) | Software Tools | 3.00 | X33 |
| [LE/ESSE2615](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5b42ff94501000f35ac) | Fundamentals of Geomatics Engineering | 3.00 | X34 |
| [LE/ESSE3600](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/66fc44c2926c7a7a1aee752b) | Geographical Information Systems (GIS) and Spatial Analysis | 3.00 | X35 |
| [LE/ESSE4220](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5aa2adaf4f80ce2e0091f0d9) | Remote Sensing of the Earth's Surface | 3.00 | X36 |
| [LE/ESSE4600](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/6740c467521b9149ccd695fd) | Geographical Information Systems (GIS) and Data Integration | 3.00 | X37 |
| [LE/ESSE4630](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac68aa1cf81010001f838) | Image Processing for Remote Sensing and Photogrammetry | 3.00 | X38 |
| [SC/MATH2930](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cbdd8684a3b9010048a5ad) | Introductory Probability and Statistics | 3.00 | X39 |

### Supplied elective rule — at least three department-approved credits

The excerpt requires **at least 3 credits approved by the Department of Earth and Space Science and Engineering**, chosen from the following pool. It does not require taking all three electives. The supplied portion therefore lists 21 core credits plus at least 3 approved elective credits, a minimum of 24 listed credits; it is not presented as a complete degree requirement.

| Course | Supplied title | Credits | Product competency job |
|---|---|---:|---|
| [LE/ESSE4230](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6196fb2530100b44605) | Remote Sensing of the Atmosphere | 3.00 | X40 |
| [LE/ESSE4640](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac65401414d010095d47d) | Digital Terrain Modeling | 3.00 | X41 |
| [LE/ESSE4695](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac67757630a0100a6cc5d) | Mobile GIS and Location-based Services | 3.00 | X42 |

The product includes the technical subject areas of **all ten listed courses** through X33–X42. That product requirement is separate from the academic rule of choosing at least one approved three-credit elective. No course credit, departmental approval, professional qualification or individual academic achievement is granted or inferred by this work order.

## 9. Supplied meteorology certificate requirements

Preserve the supplied rule as **six required 3.00-credit courses (18 listed credits), plus at least 12 credits selected from the stated pool**. That is at least 30 credits in this excerpt, not a verification of a person's certificate or current university rules. All listed technical areas are included in product scope; academically, the elective rule does not require every pool course.

### Required certificate courses

| Course | Supplied title | Credits | Product jobs |
|---|---|---:|---|
| [LE/ESSE3030](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5ecd89489db21d2600460c46) | Atmospheric Radiation and Thermodynamics | 3.00 | X43 |
| [LE/ESSE3040](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac64e2ff94501000f360c) | Atmospheric Dynamics I | 3.00 | X44 |
| [LE/ESSE4050](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6722ff94501000f3622) | Synoptic Meteorology I | 3.00 | X45 |
| [LE/ESSE4051](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5c06fb2530100b445c7) | Synoptic Meteorology II | 3.00 | X45 |
| [LE/ESSE4120](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5a61b2ab801004b2847) | Cloud Physics and Radar Meteorology | 3.00 | X46 |
| [LE/ESSE4140](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6675fa0580100650a24) | Numerical Weather Prediction | 3.00 | X47 |

### At least 12 credits from the supplied pool

| Course | Supplied title | Credits | Product jobs |
|---|---|---:|---|
| [LE/ESSE3130](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/61defce686d10885f236ce67) | Introductory Atmospheric Chemistry | 3.00 | X49 |
| [LE/ESSE3280](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5d01b2ab801004b2861) | Physics of the Space Environment | 3.00 | X50 |
| [LE/ESSE4020](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6516fb2530100b44623) | Time Series and Spectral Analysis | 3.00 | X51 |
| [LE/ESSE4130](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5b12ff94501000f35aa) | Atmospheric Dynamics II | 3.00 | X44 |
| [LE/ESSE4160](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/614504f4f9c2287211fa9932) | Climate Variability and Climate Change | 3.00 | X48 |
| [LE/ESSE4220](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5aa2adaf4f80ce2e0091f0d9) | Remote Sensing of the Earth's Surface | 3.00 | X36 |
| [LE/ESSE4230](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6196fb2530100b44605) | Remote Sensing of the Atmosphere | 3.00 | X40 |
| [LE/ESSE4240](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac67a2ff94501000f3628) | Storms and Weather Systems | 3.00 | X45 |
| [SC/GEOG4205](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/673cfd44a269d097a4de2ae3) | Climatology of High Latitudes | 3.00 | X48 |
| [SC/GEOG4210](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/673cfd840547fb3735c57a90) | Hydrometeorology | 3.00 | X52 |
| [SC/GEOG4310](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/673cfee75df4e0302c0b0bdf) | Dynamics of Snow and Ice | 3.00 | X52 |
| [SC/MATH4141](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cbddae47c919010014c741) | Advanced Numerical Methods | 3.00 | X51 |
| [SC/PHYS4120](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cbdcf6ac84e00100ee52ad) | Gas and Fluid Dynamics | 3.00 | X44 |

## 10. Supplied field/advanced geomatics requirements

The supplied excerpt lists Field Surveys and GIS/Data Integration, followed by **at least 24 credits from the stated advanced pool**. Preserve the two listed 3.00-credit subjects and the pool rule separately. No new departmental approval, equivalency, prerequisite or cross-program credit decision is inferred.

### Listed subjects before the pool

| Course | Supplied title | Credits | Product jobs |
|---|---|---:|---|
| [LE/ESSE2630](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/6140eb446331198575fec949) | Field Surveys | 3.00 | X53 |
| [LE/ESSE4600](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/6740c467521b9149ccd695fd) | Geographical Information Systems (GIS) and Data Integration | 3.00 | X37 |

### At least 24 credits from the supplied pool

| Course | Supplied title | Credits | Product jobs |
|---|---|---:|---|
| [LE/ESSE3630](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5e712f612f74592500e51c40) | Analysis of Overdetermined Systems | 3.00 | X54 |
| [LE/ESSE3640](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac62e57630a0100a6cc2b) | Geodetic Surveys | 3.00 | X55 |
| [LE/ESSE3660](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5ab5115e6777022e008a7279) | Advanced Field Surveys | 3.00 | X53 |
| [LE/ESSE4000 (3.00-credit variant)](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6515fa0580100650a14) | Research Project | 3.00 | X59 |
| [LE/ESSE4000 (6.00-credit variant)](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac68c1b2ab801004b28df) | Research Project | 6.00 | X59 |
| [LE/ESSE4615](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac699e1c10101007e7946) | Advanced Topics in Remote Sensing | 3.00 | X56 |
| [LE/ESSE4620](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6b62ff94501000f364e) | Physical and Space Geodesy | 3.00 | X55 |
| [LE/ESSE4630](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac68aa1cf81010001f838) | Image Processing for Remote Sensing and Photogrammetry | 3.00 | X38 |
| [LE/ESSE4640](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac65401414d010095d47d) | Digital Terrain Modeling | 3.00 | X41 |
| [LE/ESSE4650](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/5f1b265c40193800269899eb) | Hydrography | 3.00 | X19/X20/X26/X53 |
| [LE/ESSE4660](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac69157630a0100a6cc71) | Cadastral Studies | 3.00 | X57 |
| [LE/ESSE4670](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6a46fb2530100b4464c) | Survey Law | 3.00 | X57 |
| [LE/ESSE4680](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac679e1c10101007e7932) | Geomatics Multi-Sensor Systems | 3.00 | X56 |
| [LE/ESSE4690](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac5b82ff94501000f35b0) | Advanced 3D Geospatial Techniques | 3.00 | X58 |
| [LE/ESSE4695](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac67757630a0100a6cc5d) | Mobile GIS and Location-based Services | 3.00 | X42 |

The two ESSE4000 entries are distinct supplied 3.00- and 6.00-credit calendar variants of Research Project. Both map to the same product research/validation job X59. Do not automatically sum them as nine distinct credits, assume both may be taken, or infer how they count toward a programme. ESSE4695 was pasted without a final credit value in this excerpt; its 3.00-credit value above is retained from the user's earlier Earth and Atmospheric Science excerpt.

Hydrography (ESSE4650) explicitly reinforces X19/X20/X26/X53: survey planning/control, depth/water-level/sonar or other supported acquisition, datum/uncertainty, analysis-ready surfaces, change and independent survey validation. It is mapped to existing required hydrographic work rather than counted as a duplicate new capability.

## 11. Repeated and alternative course references

The final supplied list reiterates Numerical Weather Prediction (ESSE4140) and Climate Variability/Change (ESSE4160), and presents **ESSE4630 Image Processing/Photogrammetry / PHYS4330 Radio Science and Techniques for Space Exploration**. Retain that slash as a supplied alternative-course presentation, not a claim that both must be earned academically or that the university has approved an equivalency. Product scope covers both technical areas through X38 and X50.

| Course | Supplied title | Credits | Product jobs |
|---|---|---:|---|
| [LE/ESSE4140](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac6675fa0580100650a24) | Numerical Weather Prediction | 3.00 | X47 |
| [LE/ESSE4160](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/614504f4f9c2287211fa9932) | Climate Variability and Climate Change | 3.00 | X48 |
| [LE/ESSE4630](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cac68aa1cf81010001f838) | Image Processing for Remote Sensing and Photogrammetry | 3.00 | X38 |
| [SC/PHYS4330](http://calendars-2024-25.studentsv3.uit.yorku.ca/academic-calendar#/courses/view/59cbdf4784a3b9010048a65b) | Radio Science and Techniques for Space Exploration | 3.00 | X50 |

All repeated course codes map back to their existing competency jobs. Remote Sensing of the Earth's Surface (ESSE4220), Atmospheric Remote Sensing (ESSE4230), GIS/Data Integration (ESSE4600), Image Processing/Photogrammetry (ESSE4630), Terrain Modeling (ESSE4640) and Mobile GIS (ESSE4695) are not duplicated as new jobs merely because they occur in multiple excerpts. The [course-to-capability CSV](WLS-Course-Capability-Mapping-2026-10-21.csv) preserves each excerpt's context and credit/alternative structure alongside the deduplicated product-job mapping.

The supplied 2024–25 calendar links are reference metadata. This request does not establish current academic requirements, personal grades, departmental elective approval, certification, professional licensing or permission to operate sensors/transmitters. Product capabilities require their own source, standards, field/reference and operational evidence.

## 12. First engineering increment

The [multidomain architecture](../architecture-multidomain.md), [capability catalogue](../../contracts/platform/capabilities.v1.json) and [engineering report](../qualification/multidomain-foundation/report.md) identify current implementation. X01/X03/X06 are partial, with no increase in recorded full passes. Original T/F/M statuses, remaining domain obligations and all course-credit/reference distinctions remain intact.
