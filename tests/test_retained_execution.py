from copy import deepcopy
from pathlib import Path
import sys
import threading
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'python'))
from wls.runtime import bind_ncp
from wls.ncp import domain_recording, execute
from wls.retained_execution import inspect_product_occurrence

def occurrence(*, cancelled=False, invalid=False):
    event=threading.Event()
    if cancelled:event.set()
    registry=bind_ncp(cancelled=event)
    payload={'records':[], 'cutoff':'2026-10-19T00:00:00Z', 'capabilities':['polymer']}
    if invalid:payload['unknown_parameter']=True
    run=domain_recording(payload,['fixture:retained-input'],mode='recorded')
    execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},
                             'wls.procurement-revisions.v1',payload)
    disposition={'worker_cancelled':'cancelled','worker_time-limited':'time-limited','worker_failed':'failed'}.get(execution.get('refusal',{}).get('code'),execution['status'])
    return {'schema':'wls.ncp-domain-occurrence.v1','recording':run,'execution':execution,'result':result,'disposition':disposition}

@pytest.mark.parametrize('cancelled,invalid,status',[(False,False,'completed'),(False,True,'failed'),(True,False,'cancelled')])
def test_inspection_preserves_actual_terminal_outcome_without_execution(monkeypatch,cancelled,invalid,status):
    value=occurrence(cancelled=cancelled,invalid=invalid)
    assert value['disposition']==status
    from wls.workers import WorkerHost
    monkeypatch.setattr(WorkerHost,'execute',lambda *a,**k:pytest.fail('inspection executed a worker'))
    inspected=inspect_product_occurrence(value)
    assert inspected==value and inspected is not value
    if status!='completed':
        assert inspected['result'] is None
        assert inspected['execution']['refusal']['code']=='worker_'+status

def test_native_binding_validation_refuses_resealed_substitutions():
    from ciw.operations.runner import seal
    value=occurrence()
    mutations=[
        lambda x:x['result'].__setitem__('evidence_id','sha256:'+'a'*64),
        lambda x:x['result'].__setitem__('run_id','fixture:other-run'),
        lambda x:x['result'].__setitem__('recording_file','external://replacement'),
        lambda x:x['result']['data']['worker'].__setitem__('codeDigest','sha256:'+'b'*64),
        lambda x:x['result']['data']['worker'].__setitem__('inputDigest','sha256:'+'b'*64),
        lambda x:x['result']['data']['worker'].__setitem__('nativeOutputDigest','sha256:'+'b'*64),
        lambda x:(x['result']['data'].__setitem__('nativeOutput',{'changed':True}),x['result']['data']['worker'].__setitem__('output',{'changed':True})),
        lambda x:(x['result'].__setitem__('result_id','unqualified'),x['execution'].__setitem__('result_id','unqualified')),
        lambda x:x['result']['data']['worker']['resourcePolicy'].__setitem__('cpu_seconds',True),
        lambda x:x['result']['data']['worker']['resourcePolicy'].__setitem__('input_bytes',1),
        lambda x:(x['execution']['runtime'].__setitem__('operationId','wls.corridor-evidence.v1'),x['result']['runtime'].__setitem__('operationId','wls.corridor-evidence.v1')),
        lambda x:(x['execution']['runtime'].__setitem__('provider','unqualified'),x['result']['runtime'].__setitem__('provider','unqualified')),
        lambda x:x['result']['data']['worker'].__setitem__('exitCode',1),
        lambda x:x['result']['data']['worker'].__setitem__('elapsedSeconds',-1),
        lambda x:x['recording']['metadata']['provenance'].__setitem__('artifactRefs',['fixture:other-input']),
        lambda x:x.__setitem__('disposition','cancelled'),
        lambda x:x['execution'].__setitem__('status','running'),
        lambda x:x['execution']['parameters']['payload'].__setitem__('cutoff','2026-10-18T00:00:00Z'),
    ]
    for mutate in mutations:
        changed=deepcopy(value);mutate(changed);seal(changed['execution']);seal(changed['result'])
        with pytest.raises((ValueError,KeyError)):inspect_product_occurrence(changed)
