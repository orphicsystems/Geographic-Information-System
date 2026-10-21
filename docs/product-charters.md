# World Logistics System — product and investigation charters

All customer assumptions below are hypothetical. These are investigation scopes,
not statements that a shipment, inventory position, supplier or tender exists.

## Materials exposure
The Chairman of Notation Systems decided on 20 October 2026 that the TRADEWIND
pilot is polyethylene, HS 3901, for imports into Canada. That is the pilot
scope. It is not an inference from the October 2026 audit.

`contracts/materials/product-profiles.v1.json` is the versioned material scope.
The active pilot profile is `tradewind-polyethylene`. Edition maps cover HS 2012
(H4), HS 2017 (H5) and HS 2022 (H6). HS 2012 has no 3901.40. Cross-edition
concordance is UNVERIFIED. The qualified reporter is Canada (Comtrade 124), the
flow is imports, the period grain is annual, and the only admitted partner code
is the world aggregate. Primary value is USD. Net weight stays on the Comtrade
kilogram field and an estimated weight is not qualified mass. An HS heading or
subheading is not proof of a resin grade or of supplier stock. Specific-gravity
bands, copolymer subheadings, the residual "other" subheading and the heading
aggregate are classification membership only.

The historical profile `polypropylene-historical` keeps the retained Canada
import capture and earlier polypropylene outputs on their original meaning.
Those rows are not relabeled as polyethylene. The earlier polypropylene
investigation, resins and reinforced compounds for a hypothetical Ontario
industrial-design capability, stays that separate profile. Base-polymer trade
classification stays separate from glass reinforcement, additives, grades and
finished parts. A candidate HS mapping requires edition-specific review. Measure
period, unit and denominator reconciliation, unmapped share, concentration,
evidence coverage and analyst review effort. Supplier and facility links remain
candidates. Aggregate trade is not company stock.

## Ontario–Great Lakes corridor
Investigate a hypothetical inbound-Canada road movement Detroit, Michigan →
Windsor, Ontario → Highway 401 → Brampton, Ontario. Border direction is northbound
into Canada. Ontario 511, CBSA and ECCC are applicable condition sources.
Seaway navigation and rail performance are contextual alternative-mode evidence,
not restrictions on the selected truck movement. No border crossing availability,
vehicle clearance or dispatch recommendation is established by this charter.
Measure cutoff coverage, source age, gaps and correction visibility across the
whole route. Water/weather context must identify forecast versus observation.

## Procurement revisions
Use a hypothetical capability profile covering polymer components, mould/tool
design, fabrication and materials testing. Investigate whether an amendment
changes material, tolerance, testing, delivery or deadline requirements enough to
change eligibility/relevance. Preserve procedure and lot identities, original
language, exact old/new support and withdrawal/cancellation status. Measure
adjudicated relevance and evidence-link completeness; never infer win probability.
CanadaBuys and TED remain unqualified source candidates until their source gates pass.

## Required product scope expansion — 21 October 2026

The user's directive expands WLS beyond the three original investigation charters. The following are required product capabilities, with the original polyethylene materials, Ontario–Great Lakes corridor and procurement products retained:

- AIS analytics and port-call intelligence: live/historical density, congestion/prediction, ETA/JIT, anomaly review, weather/depth/terminal fusion and emissions-related waiting analysis.
- Port and terminal spatial twins: reality capture/LiDAR, BIM, bathymetry, IoT/AIS, cargo-flow/equipment/berth planning and O&M.
- Maritime routing and resilience: weather/current/depth/draft and chart constraints, emissions/risk areas, fuel/time trade-offs, disruptions and multimodal alternatives.
- Trade and chokepoint visibility: port activity, transit delay, qualified cargo/trade enrichment and predictive supply-chain/risk data products.
- Port/channel hydrography: analysis-ready depth, bathymetric change, dredging and seamless land–sea resilience/navigation-support products.
- Agriculture: farm twins, satellite/UAV/soil/weather/GNSS fusion, prescriptions/controlled optimization, soil-carbon/regenerative MRV, yield risk, agrivoltaics and guidance.
- Broader 3D and asset twins: infrastructure/utilities/specific assets, inspections, LiDAR/photogrammetry and AI feature-processing services.
- Hydrography beyond ports: coastal/inland water and flood/resilience/insurance-support analytics with multi-sensor fusion.
- GNSS: correction and PPP-RTK services/integration, low-cost precision stacks and agricultural/construction/autonomy positioning coverage.
- Land economics and valuation: spatial AVM/cadastral enrichment and qualified 3D valuation attributes for appraisal/investment support.

Maritime/international trade is the first implementation priority; every listed domain remains required scope. This is a product-scope directive, not evidence of implementation, source permission, verified market demand or qualified physical/regulated use. Standards, data rights, bounded execution, independent evaluation and operational applicability apply to each capability.

The [scope amendment](work-orders/WLS-Product-Scope-Expansion-2026-10-21.md) defines X01–X59 deliverables/dependencies/acceptance. The [expanded register](work-orders/WLS-Expanded-Task-Register-2026-10-21.csv) accounts for 163 numbered jobs plus 32 D1 units. No original task is removed, and no new job is marked complete.

### Required Earth and Atmospheric Science stream

Add software tools (LE/EECS2031), geomatics engineering (LE/ESSE2615), GIS/spatial analysis (LE/ESSE3600), surface remote sensing (LE/ESSE4220), GIS/data integration (LE/ESSE4600), image processing/photogrammetry (LE/ESSE4630), and probability/statistics (SC/MATH2930), plus the technical areas of atmospheric remote sensing (LE/ESSE4230), digital terrain modeling (LE/ESSE4640), and mobile GIS/location-based services (LE/ESSE4695). These are required technical product competencies mapped to X33–X42.

The supplied academic reference lists seven core 3.00-credit courses and at least three department-approved credits from the three-course elective pool. Preserve that academic structure separately; it is not proof of an individual's grades or approval, nor a requirement to complete all three elective courses. Full supplied course links and the distinct product/academic interpretation appear in the scope amendment.

### Required meteorology, geodesy and advanced geomatics coverage

Also include atmospheric radiation/thermodynamics, atmospheric dynamics, synoptic meteorology/storms, cloud/radar physics, numerical weather prediction, climate variability/change and high latitudes, atmospheric chemistry, space environment/radio science, time-series/spectral/advanced numerics, hydrometeorology/snow/ice, field surveys, overdetermined-system adjustment, geodetic/physical/space geodesy, advanced remote sensing and multi-sensor systems, hydrography, cadastral studies/survey law, advanced 3D techniques and reproducible research/validation. X43–X59 add the missing work; existing X19/X20/X26/X33–X42 retain shared subjects without duplicates.

The meteorology certificate's six required courses plus at least twelve elective credits, the geomatics at-least-24-credit pool, both ESSE4000 research variants and the ESSE4630/PHYS4330 alternative presentation are preserved as supplied academic references. All listed technical competencies belong to the product; their course-credit selection rules, grades, equivalencies and professional/departmental approvals are separate and unverified. See the course mapping and full scope amendment for exact links and acceptance criteria.
