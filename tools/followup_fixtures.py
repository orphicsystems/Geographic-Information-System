"""Author-owned synthetic fixture declarations; no supplier, clock or imagery source claim."""
from pathlib import Path
from copy import deepcopy
import sys,json
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/bench')]+[str(ROOT/'adapters/vendor'/n/'src') for n in ('clocksync','calibration','metrology','surface')]+[str(ROOT/'adapters/vendor/metrology/examples')]
from tbrt.cli import example_payload
from ciw_calibration import request as batch_request
from ciw_calibration_v2 import synthetic_v2_request
from instrument_chain.manifest import default_assembly_path
from wls.scientific_worker import surface_integrate
from geodesic_testbed.inspection import digest as native_digest,REQUEST_SCHEMA,SCOPE
from wls.measurement import BASIS_FIELDS,SUPPLIER_FIELDS
T='2026-10-18T09:10:00Z'
def declarations():
 artifacts={};requests={}
 def add(name,value):
  ref='fixture:followup:'+name;artifacts[ref]=deepcopy(value);return ref
 def req(name,op,bindings,evidence=(),correction=None):
  requests[name]={'schema':'wls.scientific-request.v1','operation':op,'purpose':'Author-owned CPU acceptance fixture; no operational authorization',
   'cutoff':'2026-10-19T00:00:00Z','operational':False,'bindings':bindings,'dependencyRefs':list(evidence),'correctionId':correction,'lineage':[]}
 sync=add('clock-synchronization',{'kind':'synthetic-affine-assumption','evidence':'Declared independent fixture, not a real synchronization certificate'})
 clock=example_payload('offset');clock['observation']['device_time']=1003.;clock['model'].update(skew=2.,offset=.5,reference_origin=1e15,synchronization_evidence_ids=[sync])
 clock['joint_covariance']=[[4.,0.,0.],[0.,.5,0.],[0.,0.,1.25]] # J=[2,3,1] ->21.75
 clock['expected_reference']=clock['reference_frame']
 b={k:add('clock-'+k,v) for k,v in {'request':clock,'model':clock['model'],'observation':clock['observation'],
  'policy':{'sourceFrame':clock['source_frame'],'expectedReference':clock['reference_frame'],'modelRebootDomain':'boot-1','observationRebootDomain':'boot-1'}}.items()}
 req('clock','tbrt.affine-clock-reconcile.v1',b,[sync])
 cal_evidence=add('calibration-evidence',{'kind':'synthetic-fixture','statement':'Declared coefficient and joint covariance; no physical traceability'})
 scalar={'observation':{'observation_id':'fixture:supplier-reading','artifact_id':'fixture:raw-reading','sensor_id':'fixture:sensor','quantity_id':'pressure','unit':'Pa',
  'acquired_at':'2026-01-15T12:00:00Z','indicated_value':3.,'raw_value':3.,'environment':[{'quantity_id':'temperature','unit':'K','value':293.}]},
 'profile':{'profile_id':'fixture:profile','artifact_id':'fixture:profile-artifact','sensor_id':'fixture:sensor','quantity_id':'pressure','input_unit':'Pa','output_unit':'Pa',
  'gain':2.,'offset':1.,'coefficient_covariance':[[.25,.05],[.05,1.]],'valid_from':'2026-01-01T00:00:00Z','valid_until':'2026-02-01T00:00:00Z',
  'reference_ids':[cal_evidence],'input_range':{'minimum':0.,'maximum':10.},'environment_requirements':[{'quantity_id':'temperature','unit':'K','interval':{'minimum':290.,'maximum':300.}}]},
 'joint':{'values':[[4.,.2,.1],[.2,.25,.05],[.1,.05,1.]],'order':['x','g','b'],'cross_covariance_policy':'declared','evidence_ids':[cal_evidence]},
 'serving':{'record_id':'fixture:serving','profile_id':'fixture:profile','reported_at':'2026-01-01T00:00:00Z','state':'active'}}
 b={k:add('scalar-'+k,scalar if k=='request' else scalar[k]) for k in ('request','profile','observation','serving')}
 req('scalar','mcur.affine-first-order.v1',b,[cal_evidence],'fixture:profile')
 v1=batch_request(default_assembly_path().read_text(),[100.,200.],'wls-explicitly-synthetic')
 v2=synthetic_v2_request(v1)
 for label,p in [('batch-v1',v1),('batch-v2',v2)]:
  evidence=[]
  if label=='batch-v2':
   basis=p['inputs']['calibration']['covariance_basis']
   ids=basis['independence']['evidence_ids']+[ref for c in basis['parameter_components'] for ref in c['evidence_ids']]+basis['raw']['evidence_ids']+basis['residual']['evidence_ids']
   for ref in set(ids):artifacts[ref]={'kind':'author-owned-synthetic-covariance-assumption','scope':'no physical calibration or completeness claim'}
   evidence=sorted(set(ids))
  b={k:add(label+'-'+k,v) for k,v in {'request':p,'profile':p['inputs']['calibration'],'assembly':{'toml':p['inputs']['assembly_toml']},'rawBatch':p['inputs']['records']}.items()}
  req(label,p['operation_id'],b,evidence,p['inputs']['calibration']['calibration_id'])
 surface={'surface':'plane','chart':{'u':[-2.,2.],'v':[-2.,2.]},'start':{'u0':0.,'v0':0.,'heading':.2},'length':1.,'steps':8,'method':'rk4',
  'units':{'length':'m','angle':'radian'},'frame':'local-model-ambient','refinementTolerance':1e-8,'perturbation':{'lateral':.001,'heading':.001},
  'initialCovariance':[[1e-6,0.],[0.,1e-6]],'constraints':{'max_cross_track_error':.01,'max_heading_error':.01,'max_path_length':2.},'boundaryClearance':None}
 req('surface','wls.surface-integrate.v1',{'request':add('surface-request',surface)})
 result=surface_integrate(surface);records={'local-plane':result['record']}
 inspection={'schema':REQUEST_SCHEMA,'scope':SCOPE,'context':{'world_digest':'1'*64,'ifc_class':'IfcOpeningElement','global_id':'explicit-synthetic-element',
  'quantity':'Width','spatial_frame_id':'local-model-ambient','mapping_digest':'2'*64},'units':{'length':'m','angle':'radian'},'tolerance':{'lateral_m':.001,'heading_rad':.001},
  'limits':{'cross_track_m':.01,'heading_rad':.01,'path_length_m':2.,'wronskian_drift':1e-8},'candidates':{k:native_digest(v) for k,v in records.items()}}
 inspection['request_digest']=native_digest(inspection)
 req('inspection','wls.surface-inspect.v1',{'request':add('surface-expected-inspection',inspection),'records':add('surface-transfer-records',records)})
 from geodesic_testbed.inspection import evaluate
 report=evaluate(inspection,records)
 req('verification','wls.surface-verify.v1',{'report':add('surface-inspection-report',report),'expectedRequest':'fixture:followup:surface-expected-inspection'})
 budget={'schema':'uncertainty-budget-v2','measurand':'fixture pressure','unit':'Pa','components':[{'type':'B','source':'fixture:a','dist':'normal','std':2.,'k':1.,'c':1.,'unit':'Pa','dof':None},
  {'type':'B','source':'fixture:b','dist':'rectangular','half_width':1.,'k':1.,'c':1.,'unit':'Pa','dof':None}],'correlations':[{'a':'fixture:a','b':'fixture:b','r':0.}],
  'traceability':'none_claimed'}
 req('budget','wls.uncertainty-budget.v1',{'request':add('uncertainty-budget',{'record':budget,'monteCarloDraws':256})})
 temporal={'schema':'wls.temporal.v2','sourceFrame':{'clockId':'source-statistics','timeScale':'UTC-publisher-declared','unit':'s','rebootDomain':'not-applicable-publication'},
  'raw':{'text':'2026-10-18 07:00','ticks':None,'timezone':'UTC','precision':'minute'},'eventAt':'2026-10-18T07:00:00Z','publishedAt':'2026-10-18T08:00:00Z',
  'receivedAt':'2026-10-18T08:04:00Z','availableAt':T,'effectiveFrom':None,'effectiveUntil':None,'correctionLearnedAt':None,'knownAt':'2026-10-18T08:04:00Z',
  'provenance':['fixture:public-statistics']}
 basis={'schema':'wls.quantity-basis.v2','kind':'public-statistic','dimensions':dict(zip(BASIS_FIELDS,['mass','kg','HS','2022','Canada','World','2026-09','imports','net-dry','not-applicable','not-applicable','2026'])),
  'transformationEvidence':['fixture:declared-unit-normalization']}
 score={'schema':'wls.uncertainty.v2','kind':'model-score','value':.91,'unit':'1','method':'uncalibrated detector output','evidenceRefs':['fixture:geoai-output'],'covariance':None}
 supplier_basis={'schema':'wls.quantity-basis.v2','kind':'supplier-measurement','dimensions':{k:'not-applicable' for k in BASIS_FIELDS+SUPPLIER_FIELDS},'transformationEvidence':[cal_evidence]}
 supplier_basis['dimensions'].update(quantity='pressure',unit='Pa',period='2026-01-15T12:00:00Z',method='declared affine fixture',equipment='fixture:sensor',installation='fixture:installation',material='synthetic calibration medium',batch='fixture:batch')
 return {'schema':'wls.followup-fixture-declarations.v1','mode':'synthetic-author-owned','availableAt':T,'artifacts':artifacts,
  'artifactBytesHex':{k:json.dumps(v,allow_nan=False,separators=(',',':')).encode().hex() for k,v in artifacts.items()},'requests':requests,
  'contexts':{'publicTemporal':temporal,'quantityBasis':basis,'supplierBasis':supplier_basis,'geoaiUncertainty':score}}
if __name__=='__main__':print(json.dumps(declarations(),allow_nan=False,separators=(',',':')))
