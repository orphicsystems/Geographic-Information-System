"""Original NCP replay, diagnostic binding and read-only recovery boundaries."""
from threading import Event

import pytest

from test_native_attempts import configuration, raw_file
from test_native_async_attempts import replay_control
from test_native_diagnostic_attempts import owner, worker
from wls.native_worker_diagnostics import PART_SCHEMA, RECEIPT_SCHEMA, sha
from wls.workers import Limits


def control(original, config, *, mutate=None):
    def select(body):
        body['profile']='wls.native-replay-point-4k-diagnostics.v1'
        body['originalRetentionRef']='wls:ncp-diagnostic-attempt:'+body['original']['executionId']
        if mutate:
            mutate(body)
    return replay_control(original,config,mutate=select)


def replay_worker(marker, *, maximum=False, timeout=False):
    """One real successful worker, then authored failure using identical code."""
    fixed=worker()
    argv=list(fixed[0].workers['wls.geo.inspect-source.v1'].argv)
    code=("import os,time;from pathlib import Path\n"
          f"marker=Path({str(marker)!r});argv={argv!r}\n"
          "if not marker.exists():\n"
          " marker.write_text('first-dispatch');os.execv(argv[0],argv)\n"
          +('raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(9)'
            if maximum else 'os.write(1,b"before\\x00\\xff");os.write(2,b"stop\\xff");'
            +('time.sleep(30)' if timeout else 'raise SystemExit(7)')))
    return worker(code,limits=Limits(wall_seconds=2) if timeout else None),code


def test_diagnostic_replay_fresh_identity_and_retry_restart_are_read_only(tmp_path,monkeypatch):
    fixed=worker();config=configuration();root=tmp_path/'native';events=[]
    with owner(root,fixed,config=config,emit=events.append) as active:
        original=active.execute('original');attempt,intent=control(original,config)
        events.clear();replayed=active.replay(attempt,**intent)
        assert replayed['nativeResponse']['status']=='completed'
        assert replayed['diagnostics']['state']=='unavailable'
        assert all(replayed['inspection'][k]!=original['inspection'][k]
                   for k in ['sessionId','executionId','resultId'])
        assert [e['schema'] for e in events]==[
            'wls.native-attempt-accepted.v1','wls.native-attempt-provider-dispatch.v1']
        assert all(e['attempt']==attempt for e in events)
        monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('Retry dispatched'))
        events.clear();again=active.replay(attempt,**intent)
        assert again['reusedResponse'] is True and again['artifacts']==replayed['artifacts']
        assert not events
        assert active.reopen('original')['artifacts']==original['artifacts']
    with owner(root,fixed,config=config,resume=True) as active:
        assert active.replay(attempt,**intent)['artifacts']==replayed['artifacts']
        assert active.reopen(attempt)['inspection']==replayed['inspection']


def test_diagnostic_replay_cancelled_at_original_dispatch_has_bound_receipt(tmp_path,monkeypatch):
    fixed=worker();config=configuration();root=tmp_path/'native';cancelled=Event()
    def emit(frame):
        if frame['attempt'].startswith('replay_') and frame['schema']=='wls.native-attempt-provider-dispatch.v1':
            cancelled.set()
    with owner(root,fixed,config=config,emit=emit,cancelled=cancelled) as active:
        original=active.execute('original');attempt,intent=control(original,config)
        reply=active.replay(attempt,**intent)
        assert reply['nativeResponse']['status']=='incomplete'
        assert reply['inspection']['resultId'] is None
        assert reply['diagnostics']['workerStatus']=='cancelled'
        receipt=reply['diagnostics']['receipt']['artifact_id']
        raw=raw_file(active.read_artifact(attempt,receipt)['artifact'])
        assert active.reopen('original')['artifacts']==original['artifacts']
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('Restart dispatched'))
    with owner(root,fixed,config=config,resume=True) as active:
        assert active.replay(attempt,**intent)['diagnostics']==reply['diagnostics']
        assert raw_file(active.read_artifact(attempt,receipt)['artifact'])==raw


@pytest.mark.parametrize('boundary',['claim','part','receipt','terminal'])
def test_interrupted_diagnostic_replay_stays_unknown_without_reexecution(tmp_path,monkeypatch,boundary):
    import ciw.agent_recovery as recovery
    fixed=worker() if boundary!='part' else replay_worker(tmp_path/'first')[0]
    config=configuration();root=tmp_path/'native';cancelled=Event()
    save=recovery.RecoveryStore.save
    armed=False
    def emit(frame):
        if not armed:
            return
        if boundary=='claim':
            raise BrokenPipeError('Authored replay claim delivery loss')
        if boundary!='part' and frame['schema']=='wls.native-attempt-provider-dispatch.v1':
            cancelled.set()
    def interrupt(store,state,artifacts):
        replay=next((v for k,v in state['attempts'].items() if k.startswith('replay_')),None)
        if armed and boundary=='terminal' and replay and replay['state']=='finished':
            raise KeyboardInterrupt('Authored before replay terminal checkpoint')
        result=save(store,state,artifacts)
        schema=PART_SCHEMA if boundary=='part' else RECEIPT_SCHEMA
        if armed and boundary in {'part','receipt'} and any(schema.encode() in raw for raw in artifacts.values()):
            raise KeyboardInterrupt('Authored after replay diagnostic receipt checkpoint')
        return result
    with owner(root,fixed,config=config,emit=emit,cancelled=cancelled) as active:
        original=active.execute('original');attempt,intent=control(original,config)
        armed=True;monkeypatch.setattr(recovery.RecoveryStore,'save',interrupt)
        with pytest.raises((KeyboardInterrupt,BrokenPipeError)):
            active.replay(attempt,**intent)
    monkeypatch.setattr(recovery.RecoveryStore,'save',save)
    monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('Unknown replay dispatched'))
    with owner(root,fixed,config=config,resume=True) as active:
        unknown=active.replay(attempt,**intent)
        assert unknown['nativeState']=='claimed'
        assert unknown['nativeResponse']['execution_outcome']=='unknown'
        assert unknown['inspection'] is None
        assert unknown['diagnostics']['state']==('unavailable' if boundary=='claim' else 'unbound')
        assert active.reopen('original')['artifacts']==original['artifacts']


@pytest.mark.parametrize('timeout',[False,True])
def test_failed_and_timed_out_replay_capture_same_worker_bytes(tmp_path,timeout):
    fixed,_=replay_worker(tmp_path/'first',timeout=timeout);config=configuration()
    with owner(tmp_path/'native',fixed,config=config) as active:
        original=active.execute('original')
        assert original['nativeResponse']['status']=='completed'
        attempt,intent=control(original,config)
        reply=active.replay(attempt,**intent);d=reply['diagnostics']
        assert reply['inspection']['resultId'] is None
        assert d['state']=='bound' and d['workerStatus']==('time-limited' if timeout else 'failed')
        assert d['streams']['stdout']['sha256']==sha(b'before\x00\xff')
        assert d['streams']['stderr']['sha256']==sha(b'stop\xff')
        assert active.reopen('original')['artifacts']==original['artifacts']


def test_incomplete_original_cannot_be_replayed(tmp_path,monkeypatch):
    fixed=worker('raise SystemExit(7)');config=configuration()
    with owner(tmp_path/'native',fixed,config=config) as active:
        original=active.execute('failed');attempt,intent=control(original,config)
        monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('Failed original replayed'))
        with pytest.raises(ValueError,match='original-binding'):
            active.replay(attempt,**intent)


@pytest.mark.parametrize('field',['profile','retention','response','recursive'])
def test_redigested_wrong_diagnostic_replay_control_refuses_before_dispatch(tmp_path,monkeypatch,field):
    fixed=worker();config=configuration()
    with owner(tmp_path/'native',fixed,config=config) as active:
        original=active.execute('original')
        def corrupt(body):
            if field=='profile':body['profile']='wls.native-replay-point-4k.v1'
            elif field=='retention':body['originalRetentionRef']='wls:ncp-attempt:'+body['original']['executionId']
            elif field=='response':body['original']['responseDigest']='sha256:'+'0'*64
            else:body['original']['attempt']='replay_'+'0'*64
        attempt,intent=control(original,config,mutate=corrupt)
        monkeypatch.setattr(fixed[0],'execute_diagnostic',lambda *a,**k:pytest.fail('Forged replay dispatched'))
        with pytest.raises(ValueError):
            active.replay(attempt,**intent)
