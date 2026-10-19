from pathlib import Path
import sys,json,hashlib,threading
from copy import deepcopy
import pytest
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'tools'),str(ROOT/'adapters/vendor/ncp/src'),str(ROOT/'adapters/vendor/bench')]+[str(ROOT/'adapters/vendor'/n/'src') for n in ('clocksync','calibration','metrology','surface')]
from wls import measurement as m
from wls.scientific_worker import invoke,calibration_objects
from wls.scientific import LedgerResolver,prepare,runtime,register
from wls.codec import digest,native_loads
from wls.ncp import domain_recording,execute,reopen
from followup_fixtures import declarations

@pytest.fixture(scope='module')
def declared():return declarations()

def request_payload(d,label):return d['artifacts'][d['requests'][label]['bindings']['request']]

def resolver(d):
 # Unit fixture only; actual canonical admission/readback tested by the Node Ledger integration.
 def read(ref):
  if ref not in d['artifacts']:return None
  raw=json.dumps(d['artifacts'][ref],allow_nan=False).encode()
  candidate={'recordId':ref,'rightsDecision':'PERMITTED','assertion':{'availableAt':d['availableAt'],'transformLineage':[]},'provenance':{'artifactDigest':'sha256:'+hashlib.sha256(raw).hexdigest()}}
  return {'row':{'recordId':ref,'data':{'candidate':candidate,'ruling':{'outcome':'ADMITTED_WITH_CONDITIONS'}}},'bytes':raw}
 return LedgerResolver(read)

def test_native_clock_delta_large_origin_and_ordered_replay(declared):
 p=request_payload(declared,'clock');out=invoke({'operation':'tbrt.affine-clock-reconcile.v1','payload':p})
 assert out['native']['event_time_delta']==6.5 and out['native']['variance']==21.75
 assert out['native']['jacobian']==[2.,3.,1.] or out['native']['jacobian']==(2.,3.,1.)
 assert out['native']['reference_origin']==1e15
 p=deepcopy(p);p['observation']['device_time']=p['model']['valid_device_interval'][1]
 invoke({'operation':'tbrt.affine-clock-reconcile.v1','payload':p}) # inclusive endpoint
 p['observation']['device_time']+=1
 with pytest.raises(ValueError):invoke({'operation':'tbrt.affine-clock-reconcile.v1','payload':p})

@pytest.mark.parametrize('mutation',['skew','reference','evidence','reboot','model','late'])
def test_clock_binding_refusals(declared,mutation):
 d=deepcopy(declared);p=d['requests']['clock'];refs=p['bindings'];raw=d['artifacts'][refs['request']]
 if mutation=='skew':raw['model']['skew']=0
 if mutation=='reference':d['artifacts'][refs['policy']]['expectedReference']['time_scale']='TAI'
 if mutation=='evidence':p['dependencyRefs']=[]
 if mutation=='reboot':d['artifacts'][refs['policy']]['observationRebootDomain']='boot-2'
 if mutation=='model':d['artifacts'][refs['model']]['offset']=3
 if mutation=='late':p['cutoff']='2026-10-18T09:00:00Z'
 with pytest.raises(ValueError):
  req,_,_=prepare(p,resolver(d));invoke({'operation':p['operation'],'payload':req})

def test_public_time_quantity_uncertainty_and_legacy_migration(declared):
 t=m.temporal(declared['contexts']['publicTemporal']);assert t['eventAt'].endswith('07:00:00Z')
 d=[{'id':'stats','availableAt':t['availableAt']}]
 assert m.select_dependencies(d,'2026-10-18T09:00:00Z')['status']=='excluded'
 assert m.select_dependencies(d,'2026-10-18T09:10:00Z')['status']=='eligible'
 bad=deepcopy(t);bad['availableAt']='2026-10-18T08:00:00Z'
 with pytest.raises(ValueError):m.temporal(bad)
 t['eventAt']=None;assert m.temporal(t)['eventAt'] is None
 basis=declared['contexts']['quantityBasis'];wet=deepcopy(basis);wet['dimensions']['massBasis']='gross-wet'
 assert m.comparable(basis,wet)['status']=='non-comparable'
 missing=deepcopy(basis);missing['dimensions']['classificationEdition']=None
 assert m.comparable(basis,missing)['status']=='non-comparable'
 score=m.uncertainty(declared['contexts']['geoaiUncertainty']);assert score['value']==.91 and score['kind']=='model-score'
 unknown={**score,'kind':'unknown','value':None};m.uncertainty(unknown)
 with pytest.raises(ValueError):m.uncertainty({**unknown,'value':0})
 old=json.loads((ROOT/'fixtures/offline-dossiers/materials.json').read_text());before=digest(old)
 new=m.enrich_legacy(old,{'quantityBasis':basis,'uncertainty':unknown})
 assert digest(old)==before==new['legacyDigest'] and new['assertionId']!=before
 assert new['original']==old

@pytest.mark.parametrize('mutation',['expired','quantity','unit','sensor','range','environment','cross','block','order'])
def test_scalar_native_applicability_refusals(declared,mutation):
 p=deepcopy(request_payload(declared,'scalar'))
 if mutation=='expired':p['observation']['acquired_at']=p['profile']['valid_until']
 if mutation=='quantity':p['observation']['quantity_id']='mass'
 if mutation=='unit':p['observation']['unit']='kPa'
 if mutation=='sensor':p['observation']['sensor_id']='other'
 if mutation=='range':p['observation']['indicated_value']=11
 if mutation=='environment':p['observation']['environment'][0]['value']=310
 if mutation=='cross':p['joint']['cross_covariance_policy']='unknown'
 if mutation=='block':p['joint']['values'][2][2]=2.
 if mutation=='order':p['joint']['order']=['g','x','b']
 with pytest.raises(ValueError):invoke({'operation':'mcur.affine-first-order.v1','payload':p})

def test_scalar_budget_and_separate_serving_policy(declared):
 p=request_payload(declared,'scalar');r=invoke({'operation':'mcur.affine-first-order.v1','payload':p})
 assert r['corrected_value']==7 and r['variance']==pytest.approx(22.35) and len(r['uncertainty_budget'])==6
 d=deepcopy(declared);req=d['requests']['scalar'];req['operational']=True
 for key in ('request','serving'):
  v=d['artifacts'][req['bindings'][key]]
  (v['serving'] if key=='request' else v)['state']='withdrawn'
 with pytest.raises(ValueError,match='serving'):prepare(req,resolver(d))
 req['operational']=False;payload,_,_=prepare(req,resolver(d));assert invoke({'operation':req['operation'],'payload':payload})['corrected_value']==7

@pytest.mark.parametrize('worker',['mcur','clock','surface'])
@pytest.mark.parametrize('case',['singular','asymmetric','zero-diagonal','mixed-indefinite'])
def test_native_numerical_policies_never_repaired(worker,case):
 import numpy as np
 from mcur.core import _covariance as mc
 from tbrt.clock import _covariance as ck
 from geodesic_testbed.engine.transfer import _validated_covariance as sf
 size=3 if worker=='clock' else 2
 C=np.eye(size)
 if case=='singular':C[:2,:2]=1
 if case=='asymmetric':C[0,1]=1e-16
 if case=='zero-diagonal':C[0,0]=0;C[0,1]=C[1,0]=1e-30
 if case=='mixed-indefinite':C[0,0]=1e20;C[1,1]=1e-20;C[0,1]=C[1,0]=2
 saved=C.copy();call=lambda:mc(C.tolist(),size,'fixture') if worker=='mcur' else ck(C.tolist()) if worker=='clock' else sf(C.tolist(),size=size)
 if case=='singular':call()
 elif case=='asymmetric' and worker=='surface':call() # native tolerance admits the declaration, no repair by WLS
 else:
  with pytest.raises(ValueError):call()
 assert np.array_equal(C,saved)

def test_batch_v2_raw_binding_and_shared_zero_not_divided_by_n(declared):
 from instrument_chain.ciw_adapter import handle_request
 from ciw_calibration import request
 p=deepcopy(request_payload(declared,'batch-v2'));r=handle_request(p)
 assert r['status']=='ok' and r['data']['uncertainty']['covariance_coverage']['completeness_claimed'] is False
 assert r['data']['records'][0]['raw_record_b64']==p['inputs']['records'][0]['raw_record_b64']
 p['inputs']['records'].append(deepcopy(p['inputs']['records'][0]))
 assert handle_request(p)['status']=='refused'
 assembly=request_payload(declared,'batch-v1')['inputs']['assembly_toml']
 p=request(assembly,[100.]*100,'synthetic-shared-zero')
 p['inputs']['calibration']['parameter_covariance']=[[0.,0.],[0.,.25]]
 p['inputs']['raw_covariance']=[[0. for _ in range(100)] for _ in range(100)]
 r=handle_request(p);assert r['status']=='ok'
 from instrument_chain.manifest import loads
 C=r['data']['uncertainty']['output_covariance'];scale=loads(assembly).calibration.theta[0]
 mean_var=sum(sum(row) for row in C)/100**2
 assert mean_var>=scale**2*.25
 assert C[0][1]==pytest.approx(scale**2*.25)
 assert C[0][0]>C[0][1] # residual remains independent

def test_basis_changes_identity_double_counting_and_transform(declared):
 basis={'components':[{'id':'fit','kind':'fitting','status':'included','sources':['reference'],'representedBy':None,'evidenceRefs':['fixture:basis'],'reason':'fit includes reference'}],
        'independenceEvidence':[],'completenessClaimed':False}
 m.coverage_basis(basis);other=deepcopy(basis);other['components'][0]['reason']='same number, different stated coverage'
 assert digest(basis)!=digest(other)
 bad=deepcopy(basis);bad['components'].append({**bad['components'][0],'id':'extra'})
 with pytest.raises(ValueError,match='double-counted'):m.coverage_basis(bad)
 out=m.rci_to_mcur(2,3,[[.04,0],[0,.25]],raw_cross=[0,0])
 assert out['gain']*10+out['offset']==14
 C=out['coefficient_covariance'];assert C[0][1]==pytest.approx(-.12) and C[1][1]==pytest.approx(1.36)
 assert 100*C[0][0]+20*C[0][1]+C[1][1]==pytest.approx(2.96)
 with pytest.raises(ValueError):m.no_double_correction([{'correctionId':'profile-1'}],'profile-1')
 for kwargs in ({'has_residual':True},{'batch_size':2}):
  with pytest.raises(ValueError):m.rci_to_mcur(2,3,[[.04,0],[0,.25]],raw_cross=[0,0],**kwargs)

def test_aggregation_and_budget_declaration_gates(declared):
 p=request_payload(declared,'scalar');_,profile,_,_=calibration_objects(p)
 assert m.aggregate_mean([7,9],None,same_profile=True,profile=profile)['variance'] is None
 assert m.aggregate_mean([7,9],[[4,4],[4,4]],same_profile=True,profile=profile)['variance']==4
 with pytest.raises(ValueError):m.aggregate_mean([7,9],None,same_profile=False,profile=profile)
 with pytest.raises(ValueError):m.aggregate_mean([7,9],None,same_profile=True,profile=profile,is_rate=True)
 budget=deepcopy(request_payload(declared,'budget')['record']);out=m.budget_from_declarations(budget,monte_carlo_draws=256)
 assert out['u_c']>2 and out['U'] is not None
 budget['u_c']=10000;assert m.budget_from_declarations(budget)['u_c']==out['u_c']
 budget['correlations']=[]
 with pytest.raises(ValueError,match='off-diagonal'):m.budget_from_declarations(budget)
 budget['correlations']=[{'a':'fixture:a','b':'fixture:b','r':.2}]
 out=m.budget_from_declarations(budget);assert out['U'] is None and out['dof_eff'] is None
 with pytest.raises(ValueError):m.budget_from_declarations(budget,monte_carlo_draws=256)
 budget['components']=[];budget['correlations']=[]
 with pytest.raises(ValueError):m.budget_from_declarations(budget)

def test_surface_replay_refuses_rehashed_metrics_or_substituted_expectation(declared):
 from geodesic_testbed.inspection import verify,digest as nd
 req=declared['requests']['verification'];report=declared['artifacts'][req['bindings']['report']];expected=declared['artifacts'][req['bindings']['expectedRequest']]
 one=verify(report,expected);two=verify(report,expected)
 assert one['verification_id']!=two['verification_id'] and one['may_authorize'] is False
 bad=deepcopy(report);bad['results'][0]['values']['cross_track_m']=0
 bad['report_digest']=nd({k:v for k,v in bad.items() if k!='report_digest'})
 with pytest.raises(ValueError):verify(bad,expected)
 changed=deepcopy(expected);changed['limits']['cross_track_m']*=2
 changed['request_digest']=nd({k:v for k,v in changed.items() if k!='request_digest'})
 with pytest.raises(ValueError):verify(report,changed)

@pytest.mark.parametrize('surface,start,chart',[('plane',(0,0),[-2,2]),('sphere',(1.,0),[.2,2.]),('cylinder',(0,0),[-2,2]),('pseudosphere',(.7,0),[.2,2]),('saddle',(0,0),[-2,2]),('torus',(0,0),[-2,2])])
def test_all_six_builtins_use_guarded_local_charts(declared,surface,start,chart):
 p=deepcopy(request_payload(declared,'surface'));p['surface']=surface;p['start'].update(u0=start[0],v0=start[1]);p['length']=.1
 p['chart']={'u':chart,'v':[-2,2]};p['refinementTolerance']=1e-6
 r=invoke({'operation':'wls.surface-integrate.v1','payload':p})
 assert r['refinement']['status']=='met' and r['record']['domain']=='parametric-surface'
 assert len(r['propagatedCovariance'])==17 and r['sampledAssessment']['feasible']
 p['constraints']['min_boundary_clearance']=0
 with pytest.raises(ValueError,match='boundary_clearance'):invoke({'operation':'wls.surface-integrate.v1','payload':p})
 p['start']['u0']=100
 with pytest.raises(ValueError):invoke({'operation':'wls.surface-integrate.v1','payload':p})

@pytest.mark.parametrize('raw',[b'{"x":1,"x":2}',b'\xff',b'{"n":NaN}',b'['*35+b']'*35,b' '*1048577])
def test_strict_bounded_ingress(raw):
 with pytest.raises((ValueError,UnicodeError)):native_loads(raw)

def test_registered_ncp_workers_new_occurrence_same_input_and_cancel(declared):
 h=runtime();p=declared['requests']['clock'];reg=register(resolver(declared),h)
 run=domain_recording(p,list(p['bindings'].values()),mode='synthetic-main');s={'revision':0,'channel':'event','interval_s':[0,1]}
 e,r=execute(reg,run,s,p['operation'],p);assert e['status']=='completed',e
 e2,r2=execute(reg,run,s,p['operation'],p);assert e2['status']=='completed',e2
 assert e['execution_id']!=e2['execution_id'] and r['result_id']!=r2['result_id']
 assert r['data']['requestDigest']==r2['data']['requestDigest'];assert reopen(e,r)==r
 assert r['data']['availableAt']>=r['data']['completedAt']
 cancel=threading.Event();cancel.set();reg=register(resolver(declared),h,cancelled=cancel)
 e,r=execute(reg,run,s,p['operation'],p);assert e['status']=='refused' and r is None and e['refusal']['code']=='worker_cancelled'

@pytest.mark.parametrize('label',['scalar','batch-v1','batch-v2','surface','inspection','verification','budget'])
def test_each_optional_kernel_runs_in_pinned_bounded_process(declared,label):
 p=declared['requests'][label];req,_,_=prepare(p,resolver(declared))
 r=runtime().execute(p['operation'],{'operation':p['operation'],'payload':req})
 assert r['status']=='completed',r
 assert hashlib.sha256(bytes.fromhex(r['nativeOutputBytesHex'])).hexdigest()==r['nativeOutputDigest'][7:]

@pytest.mark.parametrize('namespace',['tbrt','mcur'])
def test_both_native_exports_snapshot_and_distinct_execution(namespace,declared):
 import importlib
 export=importlib.import_module(namespace+'.exchange').export_result
 covariance={'status':'reported','variables':['fixture'],'units':['Pa'],'matrix':[[1.]],'frame':{'id':'fixture:frame','semantics':'tangent','basis':['fixture'],'evaluation_point':[0.]},
  'method':'declared synthetic fixture','source_refs':['fixture:input'],'calibration_refs':[]}
 p={'operation_id':'fixture.calculation.v1','execution_ref':'execution:a','source_revision':'a'*40,'created_at':'2026-10-18T12:00:00Z','input_refs':['fixture:input'],
  'input_payload':{'x':3.},'numerical_result':{'value':7.},'components':[{'name':'fixture','value':7.,'unit':'Pa'}],'covariance':covariance,'applicability':'synthetic contract-compatibility probe'}
 one=export(**p);p['input_payload']['x']=4.;assert one['computation']['inputs']['x']==3.
 p['input_payload']['x']=3.;p['execution_ref']='execution:b';two=export(**p)
 assert one['result_id']!=two['result_id'] and one['computation']['input_digest']==two['computation']['input_digest']
 assert one['verification_refs']==[] and one['computation']['source_revision_status']=='caller_supplied_unattested'

def test_transitive_dependencies_late_model_and_cycle_refuse(declared):
 base=resolver(declared);p=deepcopy(declared['requests']['clock']);model=p['bindings']['model'];sync=p['dependencyRefs'][0]
 class Late:
  def resolve(self,ref):
   d=base.resolve(ref)
   if ref==model:d['dependencyRefs']=[sync]
   if ref==sync:d['availableAt']='2026-10-20T00:00:00Z'
   return d
 with pytest.raises(ValueError,match='cutoff'):prepare(p,Late())
 class Cycle:
  def resolve(self,ref):
   d=base.resolve(ref);d['dependencyRefs']=[ref];return d
 with pytest.raises(ValueError,match='cyclic'):prepare(p,Cycle())

def test_disconnected_native_observation_never_zero_or_fresh_last_value(declared):
 from instrument_chain.observation import acquire_or_unavailable
 from instrument_chain.manifest import loads
 assembly=loads(request_payload(declared,'batch-v1')['inputs']['assembly_toml'])
 old=acquire_or_unavailable(assembly=assembly,session_id='fixture',sequence=0,device_ticks=0,raw=100.)
 missing=acquire_or_unavailable(assembly=assembly,session_id='fixture',sequence=1,device_ticks=1,raw=100.,connected=False)
 assert missing.raw is None and missing.indicated is None and missing.sigma is None
 assert missing.quality.acquisition=='unavailable' and old.raw==100.

def test_each_kernel_refuses_unknown_fields_noncoercive_and_partial_batch(declared):
 for label in ('clock','scalar','batch-v1','batch-v2','surface','budget'):
  p=deepcopy(request_payload(declared,label));p['unexpected']=True
  with pytest.raises((ValueError,KeyError,TypeError)):invoke({'operation':declared['requests'][label]['operation'],'payload':p})
 for invalid in (True,'3'):
  p=deepcopy(request_payload(declared,'scalar'));p['observation']['indicated_value']=invalid
  with pytest.raises(ValueError):invoke({'operation':'mcur.affine-first-order.v1','payload':p})
  p=deepcopy(request_payload(declared,'clock'));p['model']['skew']=invalid
  with pytest.raises(ValueError):invoke({'operation':'tbrt.affine-clock-reconcile.v1','payload':p})
 p=deepcopy(request_payload(declared,'batch-v2'));p['inputs']['records'][1]['raw_record_b64']='aW52YWxpZA=='
 with pytest.raises(ValueError):invoke({'operation':'rci.calibrate.v2','payload':p})
 p=deepcopy(request_payload(declared,'surface'));p['steps']=True
 with pytest.raises(ValueError):invoke({'operation':'wls.surface-integrate.v1','payload':p})

def test_surface_strict_evidence_and_rounded_diagnostics_are_separate():
 from geodesic_testbed.inspection import canonical
 from geodesic_testbed.engine.canonical import jsonable
 x={'value':1.234567890123456,'diagnostic':float('nan')}
 rounded=jsonable(x);assert rounded['value']!=x['value'] and rounded['diagnostic'] is None
 with pytest.raises(ValueError):canonical(x)
 assert canonical({'value':x['value']})!=canonical({'value':rounded['value']})

def test_type_a_monte_carlo_unqualified_and_interval_not_silently_standard_error(declared):
 budget={'schema':'uncertainty-budget-v2','measurand':'test','unit':'kg','components':[{'type':'A','source':'low-dof','s':1.,'n':2,'statistic':'mean','c':1.,'unit':'kg'}],'correlations':[]}
 with pytest.raises(ValueError,match='type-a'):m.budget_from_declarations(budget,monte_carlo_draws=256)
 u={'schema':'wls.uncertainty.v2','kind':'confidence-interval','value':[0.,2.],'unit':'kg','method':'unprovided sampling design','evidenceRefs':[],'covariance':None}
 with pytest.raises(ValueError):m.uncertainty(u)

def test_retained_packets_preserve_original_dossiers_exact_and_available_after_execution():
 for name in ('public','supplier','geoai','geometry'):
  packet=json.loads((ROOT/f'fixtures/followup/{name}.json').read_text());body={k:v for k,v in packet.items() if k!='packetDigest'}
  assert digest(body)==packet['packetDigest']
  for product,identity in packet['oldDossiers'].items():
   old=json.loads((ROOT/f'fixtures/offline-dossiers/{product}.json').read_text());assert old['packetDigest']==identity
  for occurrence in packet['occurrences'].values():
   e,r=occurrence['execution'],occurrence['result'];assert reopen(e,r)==r
   assert m.instant(r['data']['availableAt'])>=m.instant(r['data']['completedAt'])
   assert m.instant(packet['cutoff'])>=m.instant(r['data']['availableAt'])
   assert m.instant(r['data']['availableAt'])>m.instant(packet['inputCutoff'])

def test_map_common_protocol_is_read_only_and_does_not_change_f_scope():
 from wls.map_contract import event
 e={'schema':'wls.map-event.v1','requestId':'fixture:req','session':'fixture:session','generation':1,'capability':'view','origin':'web','action':'select','payload':{'domainId':'domain:one','projectionId':'projection:one'}}
 assert event(e)==e
 for patch in ({'capability':'execute'},{'action':'fetch'},{'generation':True},{'schema':'wls.map-event.v99'}):
  with pytest.raises(ValueError):event({**e,**patch})

def test_map_golden_events_use_existing_wls_canonicalization():
 from wls.map_contract import event
 for c in json.loads((ROOT/'fixtures/map-workbench/events.json').read_text()):
  value=native_loads(c['raw'])
  if c['valid']:assert digest(event(value))==c['digest']
  else:
   with pytest.raises(ValueError):event(value)

def test_every_optional_operation_refuses_unavailable_evidence_and_cancellation(declared):
 cancel=threading.Event();cancel.set();h=runtime()
 for label,p in declared['requests'].items():
  raw,_,_=prepare(p,resolver(declared));r=h.execute(p['operation'],{'operation':p['operation'],'payload':raw},cancelled=cancel)
  assert r['status']=='cancelled' and r['output'] is None,label
  missing=deepcopy(p);missing['bindings'][next(iter(missing['bindings']))]='fixture:absent'
  with pytest.raises(ValueError,match='unavailable'):prepare(missing,resolver(declared))

def test_worker_crash_and_memory_exhaustion_never_emit_success():
 from wls.workers import Worker,WorkerHost,Limits
 crash=Worker((sys.executable,'-c','import os;os._exit(17)'),'fixture:crash')
 r=WorkerHost({'fixture.crash.v1':crash}).execute('fixture.crash.v1',{})
 assert r['status']=='failed' and r['exitCode']==17 and r['output'] is None
 allocate=Worker((sys.executable,'-c','x=bytearray(200*1024*1024);print(1)'),'fixture:memory')
 r=WorkerHost({'fixture.memory.v1':allocate},Limits(memory_bytes=64*1024**2)).execute('fixture.memory.v1',{})
 assert r['status']=='failed' and r['output'] is None

def test_correction_cannot_be_renamed_or_lineage_rewritten_by_request(declared):
 for label in ('scalar','batch-v1','batch-v2'):
  p=deepcopy(declared['requests'][label]);p['correctionId']='same-correction-new-name'
  with pytest.raises(ValueError,match='renamed'):prepare(p,resolver(declared))
  p=deepcopy(declared['requests'][label]);p['lineage']=[{'correctionId':p['correctionId']}]
  with pytest.raises(ValueError,match='lineage'):prepare(p,resolver(declared))

def test_subsecond_delta_survives_when_large_epoch_convenience_sum_rounds(declared):
 p=deepcopy(request_payload(declared,'clock'));p['observation']['device_time']=p['model']['device_origin'];p['model']['offset']=.0003
 out=invoke({'operation':'tbrt.affine-clock-reconcile.v1','payload':p})['native']
 assert out['event_time_delta']==.0003 and out['event_time']==out['reference_origin']

def test_native_same_number_different_basis_keeps_distinct_identity(declared):
 from instrument_chain.ciw_adapter import handle_request
 p=deepcopy(request_payload(declared,'batch-v2'));one=handle_request(p)['data']
 p['inputs']['calibration']['covariance_basis']['independence']['reason']+='; retained alternative assumption wording'
 two=handle_request(p)['data']
 assert one['uncertainty']['output_covariance']==two['uncertainty']['output_covariance']
 assert one['covariance_basis_digest']!=two['covariance_basis_digest']
 assert one['records'][0]['derived_evidence_digest']!=two['records'][0]['derived_evidence_digest']
