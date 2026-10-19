from pathlib import Path
import hashlib
import sys
import threading
import pytest
ROOT=Path(__file__).resolve().parents[1];REF=ROOT/'adapters/vendor'
sys.path[:0]=[str(ROOT/'python'),str(REF/'ncp/src'),str(REF/'bench')]
from wls.workers import Worker,WorkerHost,Limits
from wls.ncp import OPERATIONS

def host(limits=Limits()):
    paths=(str(ROOT/'python'),str(REF/'bench'),str(REF/'recompiler/src'))
    code='sha256:'+hashlib.sha256((ROOT/'python/wls/instrument_worker.py').read_bytes()).hexdigest()
    pins=tuple((str(p),'sha256:'+hashlib.sha256(p.read_bytes()).hexdigest()) for p in (ROOT/'python/wls').glob('*.py'))
    worker=Worker((sys.executable,'-m','wls.instrument_worker'),code,paths,pins)
    return WorkerHost({op:worker for op in OPERATIONS},limits)

def affine():
    import json
    return json.loads((REF/'recompiler/examples/affine_exact.json').read_text())

def test_actual_recompiler_process_retains_native_receipt():
    result=host().execute('cbsr.affine-exact.v1',{'operation':'cbsr.affine-exact.v1','payload':affine()})
    assert result['status']=='completed',result
    assert result['output']['status']=='accepted'


def test_worker_timeout_and_cancel_are_not_empty_success():
    worker=Worker((sys.executable,'-c','while True: pass'),'fixture:spin')
    h=WorkerHost({'fixture.spin.v1':worker},Limits(wall_seconds=.05))
    assert h.execute('fixture.spin.v1',{})['status']=='time-limited'
    cancelled=threading.Event();cancelled.set()
    assert h.execute('fixture.spin.v1',{},cancelled)['status']=='cancelled'


def test_worker_output_limit_kills_writer():
    worker=Worker((sys.executable,'-c','import os;\nwhile True: os.write(1,b"x"*4096)'),'fixture:writer')
    result=WorkerHost({'fixture.output.v1':worker},Limits(output_bytes=8192)).execute('fixture.output.v1',{})
    assert result['status']=='failed' and result['output'] is None


def test_actual_ncp_occurrences_and_reopen_without_rerun():
    from ciw.adapters.oscillator import make_demo_run
    from wls.ncp import register,execute,reopen
    registry=register(host())
    payload=dict(records=[],cutoff='2026-10-18T10:00:00Z',capabilities=['polymer'])
    from wls.ncp import domain_recording
    run=domain_recording(payload,['fixture:artifact'],mode='synthetic-main')
    selection={'revision':0,'channel':'event','interval_s':[0,1]}
    e,r=execute(registry,run,selection,'wls.procurement-revisions.v1',payload)
    assert e['status']=='completed',e
    assert reopen(e,r)==r
    e2,r2=execute(registry,run,selection,'wls.procurement-revisions.v1',payload)
    assert e2['execution_id']!=e['execution_id'] and r2['result_id']!=r['result_id']
    r['data']['nativeOutput']['cutoff']='changed'
    with pytest.raises(ValueError):reopen(e,r)


def test_changed_pinned_worker_is_refused_before_execution(tmp_path):
    code=tmp_path/'worker.py';code.write_text('print(1)')
    pin='sha256:'+hashlib.sha256(code.read_bytes()).hexdigest()
    w=Worker((sys.executable,str(code)),pin,(),((str(code),pin),))
    code.write_text('print(2)')
    with pytest.raises(ValueError,match='pin-mismatch'):WorkerHost({'fixture.pinned.v1':w}).execute('fixture.pinned.v1',{})


def test_bench_native_declared_reference_and_unavailable_truth():
    import importlib.util
    import copy
    spec=importlib.util.spec_from_file_location('bench_test_contract_fixtures',REF/'bench/tests/test_contracts.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    result=module.result_artifact()
    truth=copy.deepcopy(result['components']);truth[0]['value']=0.0;truth[1]['value']=0.0
    result['covariance']['matrix']=[[4.0,0.0],[0.0,1.0]]
    p={'samples':[{'result':result,'truth_components':truth}],'model_ref':'model:constant-velocity-v1'}
    receipt=host().execute('bench.evaluate.v1',{'operation':'bench.evaluate.v1','payload':p})
    assert receipt['status']=='completed',receipt
    assert receipt['output']['bias']==[2.0,.5] and receipt['output']['nees']==pytest.approx([1.25])
    assert hashlib.sha256(bytes.fromhex(receipt['nativeOutputBytesHex'])).hexdigest()==receipt['nativeOutputDigest'][7:]
    p['samples'][0].pop('truth_components')
    receipt=host().execute('bench.evaluate.v1',{'operation':'bench.evaluate.v1','payload':p})
    assert receipt['output']['rmse'] is None and receipt['output']['nees']==[]


@pytest.mark.parametrize('case,expected',[('held','held'),('unknown-crosscov','refused'),('inconsistent','refused')])
def test_recompiler_native_nonacceptance_survives_wrapper(case,expected):
    p=affine()
    if case=='held':p['max_normalized_residual']=.01
    elif case=='unknown-crosscov':p['crosscov_policy']='unknown'
    else:p['constraints']['coefficients']=[[1,1],[1,1]];p['constraints']['rhs']=[100,101];p['constraints']['row_units']=['kg','kg']
    result=host().execute('cbsr.affine-exact.v1',{'operation':'cbsr.affine-exact.v1','payload':p})
    assert result['status']=='completed' and result['output']['status']==expected
    assert result['output']['candidate']['estimate']==[62.,41.]


def test_cancelled_native_occurrence_is_sealed_and_distinct():
    from wls.runtime import host
    from wls.ncp import register,domain_recording,execute
    from ciw.operations.runner import check_seal
    cancelled=threading.Event();cancelled.set()
    registry=register(host(),cancelled=cancelled)
    p={'records':[],'cutoff':'2026-10-18T12:00:00Z'}
    run=domain_recording(p,['fixture:input'],mode='synthetic-main')
    a,none=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.procurement-revisions.v1',p)
    check_seal(a);assert none is None and a['refusal']['code']=='worker_cancelled'
    b,none=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.procurement-revisions.v1',p)
    assert a['execution_id']!=b['execution_id']
