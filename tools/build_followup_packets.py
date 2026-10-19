"""Retain CPU fixture executions. Reads a snapshot produced by actual Ledger admission,
not an alternate admission authority. Reopening packets invokes no numerical worker.
"""
from pathlib import Path
import sys,json,hashlib
from copy import deepcopy
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/ncp/src'),str(ROOT/'tools')]
from wls.codec import digest
from wls.scientific import LedgerResolver,register,runtime
from wls.ncp import execute,domain_recording,reopen
from wls.measurement import temporal,quantity_basis,uncertainty,select_dependencies,comparable
OUT=ROOT/'fixtures/followup';OUT.mkdir(exist_ok=True)
def main():
 d=json.loads((OUT/'declarations.json').read_text());snapshot=json.loads((OUT/'ledger-snapshot.json').read_text())
 def read(ref):
  e=deepcopy(snapshot['entries'].get(ref))
  if e is None:return None
  return {'row':e['row'],'bytes':bytes.fromhex(e['bytesHex'])}
 resolver=LedgerResolver(read);host=runtime();registry=register(resolver,host);occurrences={}
 for label,p in d['requests'].items():
  run=domain_recording(p,list(p['bindings'].values())+p['dependencyRefs'],mode='synthetic-main')
  execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},p['operation'],p)
  if execution['status']!='completed':raise ValueError(label+':'+json.dumps(execution))
  assert reopen(execution,result)==result
  occurrences[label]={'recording':run,'execution':execution,'result':result}
 # Retain real refusals as distinct native occurrences with no fabricated empty success.
 refusals={}
 for label,mutation in [('late-clock','late'),('double-calibration','double'),('missing-evidence','missing')]:
  p=deepcopy(d['requests']['clock' if mutation in ('late','missing') else 'scalar'])
  if mutation=='late':p['cutoff']='2026-10-18T09:00:00Z'
  if mutation=='double':p['lineage']=[{'correctionId':p['correctionId']}]
  if mutation=='missing':p['dependencyRefs']=[]
  run=domain_recording(p,list(p['bindings'].values()),mode='synthetic-main')
  e,r=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},p['operation'],p)
  assert e['status']=='refused' and r is None
  refusals[label]={'recording':run,'execution':e,'result':None}
 t=temporal(d['contexts']['publicTemporal']);basis=quantity_basis(d['contexts']['quantityBasis']);score=uncertainty(d['contexts']['geoaiUncertainty'])
 old={p:json.loads((ROOT/f'fixtures/offline-dossiers/{p}.json').read_text())['packetDigest'] for p in ('materials','corridor','procurement')}
 visible_at=max(v['result']['data']['availableAt'] for v in occurrences.values())
 common={'schema':'wls.followup-walkthrough.v1','dataMode':'synthetic-author-owned','canonicalProductionAdmission':False,
  'inputCutoff':'2026-10-19T00:00:00Z','cutoff':visible_at,'queryVersion':'wls.dependencies-as-of.v2','oldDossiers':old,
  'sourceAuthentication':'not-performed','decisionUsefulness':'not-qualified','rights':'Author-owned fixture bytes only; no third-party source rights inferred',
  'authority':'Ledger owns admitted fixture documents; NCP owns execution/result occurrences; projections are read-only',
  'canonicalization':'wls-canonical-v1; native exact bytes SHA-256 retained separately; no cross-platform byte-identity claim'}
 def packet(name,narrative,labels,findings,context):
  p={**deepcopy(common),'id':'fixture:followup-walkthrough:'+name,'narrative':narrative,'occurrences':{k:occurrences[k] for k in labels},
   'refusals':refusals if name=='supplier' else {},'findings':findings,'context':context}
  p['packetDigest']=digest(p);(OUT/(name+'.json')).write_text(json.dumps(p,indent=2,allow_nan=False)+'\n');return p
 public=packet('public','Public-statistics normalization preserves event/publication/receipt/usability. Optional scientific providers are not called by this read.',[],
  [{'check':'as-of-09:00','status':'refused','reason':'usable only at 09:10; knownAt cannot substitute'},
   {'check':'as-of-09:10','status':'pass','scope':'declared fixture availability'},
   {'check':'sensor-calibration','status':'not-applicable'},
   {'check':'late-procurement-amendment','status':'pass','scope':'original procurement dossier retained, later amendment excluded before its usable cutoff'},
   {'check':'corridor-unknown-event','status':'pass','scope':'unknown event stays unknown; availability remains independently selectable'}],
  {'temporal':t,'quantityBasis':basis,'quality':{'acquisition':'authored-statistical-fixture','timing':'publisher-declared','calibration':'not-applicable','inference':'not-run'},
   'uncertainty':{'kind':'unknown','reason':'No sampling design or uncertainty declared'},'verificationScope':'byte integrity only; source accuracy and decision validity unknown'})
 scalar=occurrences['scalar']['result']['data']['nativeOutput'];batch=occurrences['batch-v2']['result']['data']['nativeOutput']['data']
 supplier=packet('supplier','Author-owned supplier-measurement fixture: native scalar/batch calibration, shared error and separate time reconciliation. No live supplier or laboratory qualification.',
  ['clock','scalar','batch-v1','batch-v2','budget'],[{'check':'clock-delta-variance','status':'pass','scope':'delta 6.5; first-order variance 21.75'},
   {'check':'scalar-correction','status':'pass','scope':'value 7; variance 22.35; six signed budget terms'},
   {'check':'covariance-coverage','status':'pass','scope':'declared components only; completeness_claimed remains false'},
   {'check':'supplier-qualification','status':'blocked','reason':'No genuine authorized supplier evidence'}],
  {'reportedValue':scalar['indicated_value'],'derivedValue':scalar['corrected_value'],'quantityBasis':quantity_basis(d['contexts']['supplierBasis']),
   'clock':occurrences['clock']['result']['data']['nativeOutput']['native'],
   'quality':{'acquisition':'received','timing':'device_clock','calibration':'applicable-fixture','inference':'not_run'},
   'transformLineage':occurrences['scalar']['result']['data']['transformLineage'],
   'uncertaintyBudget':scalar['uncertainty_budget'],'sharedBatchCovariance':batch['uncertainty']['output_covariance'],
   'coverage':batch['uncertainty']['covariance_coverage'],'modelVersions':['mcur.affine-first-order.v1','rci.calibrate.v2'],
   'applicability':'Half-open acquisition validity; source bindings resolved from isolated Ledger fixture snapshot',
   'verificationScope':'same-environment native numeric replay; no physical plausibility, traceability or decision approval'})
 geoai=packet('geoai','A supplied synthetic detector score remains a model score. Missing inference bundle/imagery/labels prevents source inference qualification.',[],
  [{'check':'score-preservation','status':'pass','scope':'0.91 stays model-score; no sigma 0.09'},
   {'check':'real-inference','status':'blocked','reason':'No authenticated model bundle, imagery rights and labeled evaluation set'},
   {'check':'physical-calibration','status':'not-applicable'}],
  {'uncertainty':score,'quality':{'acquisition':'synthetic-output-only','timing':'unknown','calibration':'not-applicable','inference':'not_run'},
   'corroboration':'not-established','verificationScope':'schema/type preservation; inference is excluded'})
 surface=occurrences['surface']['result'];native=surface['data']['nativeOutput']
 preview={'format':'csr-polyline-view.v1','role':'visualization-only','coordinates':'csr-ambient-x0-x1-x2','units':'model-unit','geometry':'euclidean-plane','curvature':0,
  'source_result_id':surface['result_id'],'arc_lengths':native['arcLengths'],'positions':native['positions']}
 geometry=packet('geometry','Local analytic-surface preview with sampled sensitivity and independent postprocessing replay. No freight, terrain or clearance certification.',
  ['surface','inspection','verification'],[{'check':'guarded-integration-refinement','status':'pass','scope':native['refinement']},
   {'check':'postprocessing-replay','status':'pass','scope':'inspection.verify only; integration correctness has separate refinement evidence'},
   {'check':'logistics-route','status':'not-applicable'},{'check':'continuous-clearance','status':'refused','reason':'Only sampled model evidence exists'}],
  {'preview':preview,'chart':native['chart'],'frame':'local-model-ambient','applicability':'Declared finite chart; RK4 step refinement',
   'verificationScope':'first-order sampled model; no source authentication or continuous safety claim'})
 # Small read model links every field to a retained packet and occurrence; render path is read-only.
 readmodel={'schema':'wls.scientific-inspector.v1','dataMode':'synthetic-author-owned','walkthroughs':[
  {'id':p['id'],'packetDigest':p['packetDigest'],'label':name,'cutoff':p['cutoff'],'inputCutoff':p['inputCutoff'],'context':p['context'],'findings':p['findings'],
   'availableAt':max((v['result']['data']['availableAt'] for v in p['occurrences'].values()),default=t['availableAt']),
   'executionRefs':[v['execution']['execution_id'] for v in p['occurrences'].values()],
   'resultRefs':[v['result']['result_id'] for v in p['occurrences'].values()]} for name,p in [('public',public),('supplier',supplier),('geoai',geoai),('geometry',geometry)]]}
 readmodel['contentDigest']=digest(readmodel);(OUT/'inspector.json').write_text(json.dumps(readmodel,indent=2,allow_nan=False)+'\n')
 (OUT/'preview.json').write_text(json.dumps(preview,indent=2,allow_nan=False)+'\n')
 # Exact NCP result document for separate Ledger-resolved evidence linking (no new execution).
 (OUT/'surface-result.json').write_text(json.dumps(surface,indent=2,allow_nan=False)+'\n')
 print('Retained 8 completed native NCP occurrences, 3 refused occurrences, four walkthrough packets and immutable inspector read model.')
if __name__=='__main__':main()
