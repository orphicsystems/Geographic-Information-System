"""Record task-specific scope and remaining gates; never promotes base T milestones."""
from pathlib import Path
import json,hashlib,platform,sys
ROOT=Path(__file__).resolve().parents[1]
items=[
('F01','T01 T02','pass','Four ZIP sizes/SHA-256/comments matched; extraction inventory and 78 unchanged supplemental runtime/license files','docs/followup/reference-inventory/received-verification.json'),
('F02','T03 T04 T05 T15','pass','Mandatory common records separated from optional kernels; public providers work with scientific workers absent','docs/followup/decisions.md'),
('F03','T04 T10 T13 T37','pass','Versioned raw clock/text/tick/timezone/precision records and separate event/publication/receipt/usability; 09:00 exclusion tested','python/wls/measurement.py'),
('F04','T04 T14 T20 T22','pass','Explicit quantity/commodity/flow/period/mass/currency/boundary and supplier method/installation/batch basis; mismatches refuse comparison','contracts/json-schema/wls.quantity-basis.v2.json'),
('F05','T04 T05 T31 T36','pass','Typed uncertainty knowledge; score .91 remains score; unknown covariance never becomes zero','python/wls/measurement.py'),
('F06','T04 T05 T17 T22','pass','Included/excluded/represented coverage, shared sources and separate numerical dependence; identical numbers with different basis have different IDs','python/wls/measurement.py'),
('F07','T05 T35 T42','pass','Native policy matrix and singular/asymmetric/zero-diagonal/mixed-scale fixtures, without repair','docs/followup/qualification/upstream-unit.log'),
('F08','T05 T11 T18','pass','Native bytes vs WLS/input/execution/result/verification identities; both export compatibility probes; separate SET pin remains not enabled','docs/followup/decisions.md'),
('F09','T10 T11 T12 T17','pass','Actual Ledger isolated SQL fixture admission/readback; retransmission adds zero samples; conflicting bytes retained under separate admitted conflict ID','fixtures/followup/ledger-snapshot.json'),
('F10','T12 T15 T17','pass','Strict 1MiB/depth32 ingress; process CPU/memory/wall/output/cancel controls; no partial batch success','python/wls/scientific_worker.py'),
('F11','T13 T17 T34','pass','Transitive resolved dependencies, cycle/late refusal, separate serving status, half-open MCUR vs inclusive ClockSync, post-execution availability','python/wls/scientific.py'),
('F12','T15 T17 T34 T37','pass','Actual native clock reconciliation/replay via NCP, independent reference/reboot/evidence bindings, delta6.5 variance21.75','fixtures/followup/supplier.json'),
('F13','T15 T20 T34 T35','pass','Actual scalar MCUR profile/observation/serving resolution, range/environment/covariance refusal and six budget terms','fixtures/followup/supplier.json'),
('F14','T15 T20 T22 T35','pass','Actual v1/v2 native batch with original raw bytes, full shared covariance and completeness false; 100-repeat shared-zero test','fixtures/followup/supplier.json'),
('F15','T04 T05 T15 T35','pass','Correction lineage refuses repeat application; qualified H transform gives14, cov-.12, var1.36 and parameter variance2.96; lossy collapse refused','tests/test_measurement_followup.py'),
('F16','T20 T22 T34 T35','pass','Native mean compatibility and Budget reconstruction; missing off-diagonal, missing rate denominators, correlated expanded U and TypeA Monte Carlo gated','python/wls/measurement.py'),
('F17','T25 T26 T34 T35','pass','All six native built-ins use declared finite local charts, guarded integration and RK4 two-grid refinement','python/wls/scientific_worker.py'),
('F18','T05 T26 T35','pass','Native propagate/box bound/covariance/Wronskian/sampled-route operations; missing clearance refuses; no continuous safety claim','fixtures/followup/geometry.json'),
('F19','T15 T17 T18 T35','pass','Native v2 transfer record and strict inspection evaluate/verify with independent Ledger-resolved expected request; rehashed forgery refuses','fixtures/followup/geometry.json'),
('F20','T07 T27 T36 T38','pass','Actual Bevy local preview, original coordinate match to retained actual Ledger result readback, bounded ingress and coordinate-table alternative','apps/bevy-dashboard/src/scientific.rs'),
('F21','T35 T36 T37 T38','pass','Linked selection/cutoff measurement read assertions and four native inspectors; reported/derived/basis/quality/uncertainty/coverage/scope separated; reopening does not execute','services/query-api/measurement.mjs'),
('F22','T22 T23 T24 T31 T35 T36 T37 T38','pass','Four retained author-owned walkthroughs exercise native functions and old dossiers; supplier/imagery genuine-source limitations explicit','fixtures/followup/inspector.json'),
('F23','T42 T43 T44 T45','pass','CPU-first local/selected upstream adversarial tests, native exports/batchv2/Surface verification, Ledger conflict and worker cancellation/crash; no cross-platform/authentication claim','docs/qualification/current/checks.json'),
('F24','T43 T45 T48','pass','Merged technical handover, source/license/optional registry, packets and bounded NO-GO; does not close incomplete base T or new M tasks','docs/followup/handover.md')]
checks=json.loads((ROOT/'docs/qualification/current/checks.json').read_text())
ledger={'schema':'wls.followup-acceptance.v1','baseline':'602b3ea912b298a6e2216b7c1592d4c1ff5755ea','owner':'Codex implementation session; owner acceptance separate',
 'scope':'Observed CPU fixture implementation and retained evidence, not production/source/decision qualification','releaseDecision':'no-go',
 'baseOrderComplete':False,'mapOrderComplete':False,'tasks':[{'task':task,'affectedBaseTasks':base.split(),'status':status,'observed':observed,'evidence':evidence,'qualification':'docs/qualification/current/checks.json'} for task,base,status,observed,evidence in items],
 'blockedClaims':[{'status':'blocked','claim':claim,'owner':owner} for claim,owner in [
 ('Genuine-source three-product canonical operational chain and source rights','Source owners and Data Intake/Ledger service operators'),
 ('Live supplier/physical calibration and empirical uncertainty adequacy','Supplier and calibration-domain reviewer'),
 ('GeoAI actual imagery/model/label inference and scientific validation','Imagery rights owner and ML reviewer'),
 ('Exact optional SET bd261 dependency activation','Runtime maintainer; current local compatibility probe is narrower'),
 ('Assistive technology qualification, named hardware performance, hosted CI and decision usefulness','Product/release owner'),
 ('M01 NET/four-Link schedule and M02 full plugin source/API qualification','Programme owner and reference intake maintainer')]],
 'notApplicableClaims':['Public statistics require no physical calibration','Geometry fixture is not a freight route or clearance certificate'],
 'environment':{'python':sys.version,'platform':platform.platform(),'requirementsLock':'requirements.hashed.lock','workerLimits':'1MiB/depth32,1GiB,10CPU seconds,15wall seconds','gpu':'not used'},
 'checks':checks['checks']}
(ROOT/'docs/followup/acceptance.json').write_text(json.dumps(ledger,indent=2)+'\n')
rows=['# F01–F24 observed implementation acceptance','',ledger['scope']+'. **Public release: NO-GO. T01–T48 and M01–M32 are not complete.**','','| Task | Base insertion points | Disposition and observed scope | Evidence |','| --- | --- | --- | --- |']
for t in ledger['tasks']:rows.append(f"| {t['task']} | {' / '.join(t['affectedBaseTasks'])} | {t['status']} — {t['observed']} | [{t['evidence']}](../../{t['evidence']}) |")
rows+=['','A pass above means the named bounded implementation/fixture acceptance was observed. It grants no source rights, authenticity, empirical adequacy, production authority or full base acceptance. Blocked claims and their owners remain in acceptance.json.']
(ROOT/'docs/followup/acceptance.md').write_text('\n'.join(rows)+'\n')
# Add links and specific evidence without promoting existing partial base tasks.
p=ROOT/'docs/task-ledger.json';base=json.loads(p.read_text());base['followupAcceptance']='docs/followup/acceptance.json';base['mapOrderStatus']='docs/map-workbench/status.md'
for t in base['tasks']:
 matches=[f['task'] for f in ledger['tasks'] if t['task'] in f['affectedBaseTasks']]
 if matches:t['supplementalEvidence']={'tasks':matches,'register':'docs/followup/acceptance.json','historicalBaseStatusPreserved':True}
p.write_text(json.dumps(base,indent=2)+'\n')
print('Retained 24 bounded F dispositions; base statuses remain unchanged; public release NO-GO.')
if not all(c['status']=='pass' for c in checks['checks']):raise SystemExit('Qualification contains a non-pass; do not claim closure')
