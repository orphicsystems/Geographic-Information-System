"""Original native failures, durable partial captures, retries and bounded reads."""
from copy import deepcopy
from pathlib import Path
import base64
import json
import os
import signal
import sys
import time

import pytest

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/ncp/src'),str(ROOT/'tests')]
from test_native_attempts import configuration, raw_file
from wls.codec import digest, native_loads
from wls.native_attempt_worker import _load_profile
from wls.native_diagnostic_attempts import DIAGNOSTIC_REQUIRED_CODE, NativeDiagnosticAttemptOwner
from wls.native_worker_diagnostics import PART_SCHEMA, RECEIPT_SCHEMA, sha, unwrap_native, inspect_receipt
from wls.runtime import host
from wls.workers import Worker, Limits

OP='wls.geo.inspect-source.v1'


def worker(code=None, *, limits=None, args=()):
    pins,policy=_load_profile('native-diagnostic-attempt-owner-profile.json',DIAGNOSTIC_REQUIRED_CODE)
    h=host(limits or policy)
    if code is not None:
        original=h.workers[OP]
        # Explicit trusted technical fixture; request data still cannot select code.
        h.workers[OP]=Worker((sys.executable,'-c',code,*map(str,args)),sha(code.encode()),
                             original.pythonpath,original.code_files)
    return h,pins


def owner(root,fixed,*,config=None,emit=None,**kwargs):
    h,pins=fixed
    return NativeDiagnosticAttemptOwner(
        h,**(configuration() if config is None else config),output_root=root,code_pins=pins,
        authorization_valid_until=kwargs.pop('authorization_valid_until',(time.time()+180)*1000),
        emit=emit or (lambda _:None),**kwargs)


@pytest.mark.parametrize('status,code',[
    ('failed','import os;os.write(1,b"bad\\x00\\xff");os.write(2,b"stderr\\xff");raise SystemExit(7)'),
    ('invalid-output','import os;os.write(1,b"{invalid");os.write(2,b"stderr")'),
    ('failed','raise SystemExit(7)'),
])
def test_original_terminal_refusal_and_same_attempt_restart_never_execute(tmp_path,monkeypatch,status,code):
    fixed=worker(code);events=[]
    root=tmp_path/'native'
    with owner(root,fixed,emit=events.append) as active:
        first=active.execute('one')
        info=first['diagnostics']
        assert info['state']=='bound' and info['workerStatus']==status
        assert first['nativeResponse']['status']=='incomplete'
        assert first['inspection']['resultId'] is None
        assert first['inspection']['retentionEligible'] is False
        receipt_reply=active.read_artifact('one',info['receipt']['artifact_id'])
        receipt_raw=raw_file(receipt_reply['artifact'])
        receipt=unwrap_native(native_loads(receipt_raw.decode()),
                              context=active._context('one'),runtime=active._runtime)
        parts={}
        for stream in info['streams'].values():
            for binding in stream['parts']:
                reply=active.read_artifact('one',binding['artifact_id'])
                parts[binding['artifact_id']]=raw_file(reply['artifact'])
        streams=inspect_receipt(receipt,context=active._context('one'),runtime=active._runtime,
                                resolve_part=parts.__getitem__)
        assert streams['stderr']==(b'' if code=='raise SystemExit(7)' else b'stderr\xff' if status=='failed' else b'stderr')
        graph=native_loads(raw_file(first['artifacts']['graph-run']).decode())
        execution=graph['nodes']['inspect']['execution']
        assert execution['refusal']['reason_code']=='native-diagnostic:'+info['receipt']['artifact_id']
        monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('reexecuted'))
        retry=active.execute('one')
        assert retry['reusedResponse'] is True
    with owner(root,fixed,resume=True) as restored:
        again=restored.execute('one')
        assert again['reusedResponse'] is True
        assert raw_file(restored.read_artifact('one',info['receipt']['artifact_id'])['artifact'])==receipt_raw
    for value in [retry,again]:
        assert digest({k:v for k,v in value.items() if k!='reusedResponse'})==digest({k:v for k,v in first.items() if k!='reusedResponse'})
    assert [e['schema'] for e in events]==['wls.native-attempt-accepted.v1','wls.native-attempt-provider-dispatch.v1']


def test_success_keeps_original_completed_result_and_no_diagnostic_artifacts(tmp_path):
    with owner(tmp_path/'success',worker()) as active:
        reply=active.execute('success')
        assert reply['nativeResponse']['status']=='completed'
        assert reply['inspection']['retentionEligible'] is True
        assert reply['diagnostics']['state']=='unavailable'
        state,artifacts,_=active._snapshot()
        assert len(artifacts)<=5
        with pytest.raises(ValueError,match='replay-not-enabled'):active.replay('other')


@pytest.mark.parametrize('stop',['cancelled','time-limited'])
def test_real_stopped_worker_bytes_have_original_terminal_binding(tmp_path,stop):
    ready=tmp_path/'ready'
    code='import os,sys,time;from pathlib import Path;os.write(1,b"before");os.write(2,b"stop");Path(sys.argv[1]).write_text(str(os.getpid()));time.sleep(30)'
    class Cancel:
        def is_set(self):return stop=='cancelled' and ready.exists()
    fixed=worker(code,limits=Limits(wall_seconds=.3),args=[ready])
    with owner(tmp_path/'native',fixed,cancelled=Cancel()) as active:
        reply=active.execute('stopped')
        assert reply['diagnostics']['state']=='bound'
        assert reply['diagnostics']['workerStatus']==stop
        assert reply['diagnostics']['exitCode']==-signal.SIGKILL
        assert reply['diagnostics']['streams']['stdout']['sha256']==sha(b'before')
    with pytest.raises(ChildProcessError):os.waitpid(int(ready.read_text()),os.WNOHANG)


@pytest.mark.parametrize('boundary',['part','receipt','terminal'])
def test_interrupted_native_checkpoint_keeps_claim_unknown_and_capture_unbound(tmp_path,monkeypatch,boundary):
    import ciw.agent_recovery as recovery
    fixed=worker('import os;os.write(1,b"before");os.write(2,b"stop");raise SystemExit(7)')
    original=recovery.RecoveryStore.save
    fired=[]
    def interrupt(store,state,artifacts):
        result=original(store,state,artifacts)
        values=[native_loads(raw.decode()) for raw in artifacts.values()]
        metadata=[v.get('metadata',{}).get('diagnostic',{}) for v in values if v.get('schema')=='ciw.artifact.v1']
        trigger=(boundary=='part' and any(v.get('schema')==PART_SCHEMA for v in metadata)
                 or boundary=='receipt' and any(v.get('schema')==RECEIPT_SCHEMA for v in metadata))
        if not fired and trigger:
            fired.append(True);raise KeyboardInterrupt('authored-after-checkpoint')
        return result
    def fail_terminal(store,state,artifacts):
        if any(v['state']=='finished' for v in state['attempts'].values()):
            fired.append(True);raise KeyboardInterrupt('authored-before-terminal-checkpoint')
        return original(store,state,artifacts)
    root=tmp_path/'native'
    with owner(root,fixed) as active:
        monkeypatch.setattr(recovery.RecoveryStore,'save',fail_terminal if boundary=='terminal' else interrupt)
        with pytest.raises(KeyboardInterrupt):active.execute('interrupted')
    assert fired
    monkeypatch.setattr(recovery.RecoveryStore,'save',original)
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('reexecuted'))
    with owner(root,fixed,resume=True) as restored:
        reply=restored.execute('interrupted')
        assert reply['nativeState']=='claimed'
        assert reply['nativeResponse']['execution_outcome']=='unknown'
        assert reply['inspection'] is None and reply['responseFile'] is None
        assert reply['diagnostics']['state']=='unbound'
        with pytest.raises(ValueError,match='unbound-read'):restored.read_artifact('interrupted','any')


def test_changed_scope_source_runtime_and_expired_permit_refuse(tmp_path):
    fixed=worker('raise SystemExit(7)');root=tmp_path/'native'
    with owner(root,fixed) as active:
        reply=active.execute('one');key=reply['diagnostics']['receipt']['artifact_id']
        with pytest.raises(ValueError,match='artifact-scope'):active.read_artifact('one','a-'+'0'*64)
        active._valid_until=0
        with pytest.raises(ValueError,match='authorization-expired'):active.read_artifact('one',key)
    changed=configuration();changed['owner_scope']['purpose']='changed'
    with pytest.raises(ValueError):owner(root,fixed,config=changed,resume=True)
    changed=configuration();changed['source_bytes']+=b' ';changed['owner_scope']['sourceDigest']=sha(changed['source_bytes'])
    with pytest.raises(ValueError):owner(root,fixed,config=changed,resume=True)
    h,pins=fixed;h.limits=Limits(wall_seconds=14)
    with pytest.raises(ValueError):owner(root,fixed,resume=True)


def test_maximum_both_streams_and_original_native_recovery(tmp_path,monkeypatch):
    fixed=worker('import os;raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(9)')
    root=tmp_path/'native'
    with owner(root,fixed) as active:
        reply=active.execute('maximum')
        assert reply['diagnostics']['state']=='bound'
        assert sum(len(s['parts']) for s in reply['diagnostics']['streams'].values())==4
        assert all(s['sizeBytes']==1048576 for s in reply['diagnostics']['streams'].values())
        for stream in reply['diagnostics']['streams'].values():
            for binding in stream['parts']:
                part=active.read_artifact('maximum',binding['artifact_id'])
                assert len(raw_file(part['artifact']))<1048576
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('reexecuted'))
    with owner(root,fixed,resume=True) as restored:
        assert restored.reopen('maximum')['diagnostics']==reply['diagnostics']


def test_part_retention_failure_is_a_native_refusal_with_unbound_capture(tmp_path,monkeypatch):
    fixed=worker('import os;os.write(1,b"before");os.write(2,b"stop");raise SystemExit(7)')
    root=tmp_path/'native'
    with owner(root,fixed) as active:
        original=active._retain_value;calls=[]
        def fail_second(*args):
            calls.append(True)
            if len(calls)==2:raise OSError('authored second part retention failure')
            return original(*args)
        monkeypatch.setattr(active,'_retain_value',fail_second)
        reply=active.execute('partial')
        assert reply['nativeState']=='finished'
        assert reply['nativeResponse']['status']=='incomplete'
        assert reply['inspection']['resultId'] is None
        assert reply['diagnostics']['state']=='unbound'
        assert reply['diagnostics']['partCount']==1
        with pytest.raises(ValueError,match='unbound-read'):active.read_artifact('partial','any')
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('reexecuted'))
    with owner(root,fixed,resume=True) as restored:
        assert restored.execute('partial')['diagnostics']==reply['diagnostics']


def test_original_diagnostic_blob_corruption_refuses_before_recovery_execution(tmp_path,monkeypatch):
    fixed=worker('import os;os.write(1,b"before");raise SystemExit(7)')
    root=tmp_path/'native'
    with owner(root,fixed) as active:
        reply=active.execute('one')
    key=reply['diagnostics']['streams']['stdout']['parts'][0]['artifact_id']
    path=root/'.agent-state/artifacts'/(key+'.json')
    path.write_bytes(path.read_bytes()+b' ')
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('reexecuted'))
    with pytest.raises(ValueError):owner(root,fixed,resume=True)
