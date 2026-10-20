"""Original native claims with owned lifecycle observations, not a second journal."""
from contextlib import closing
from copy import deepcopy
from datetime import datetime, timezone
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import Event
import time

import pytest
from test_native_attempts import configuration, raw_file
from wls.native_async_attempts import (
    ASYNC_PROFILE, ASYNC_PROVIDER, ASYNC_REQUIRED_CODE,
    NativeAsyncAttemptOwner, observable_host_type,
)
from wls.native_attempt_worker import _load_profile
from wls.native_async_attempt_worker import Frames
from wls.native_attempts import NativeAttemptOwner, encode_native_attempt_reply, _bytes_descriptor
from wls.runtime import host, ROOT
from wls.codec import native_loads, digest


@pytest.fixture
def fixed_async():
    pins, limits = _load_profile('native-async-attempt-owner-profile.json', ASYNC_REQUIRED_CODE)
    return host(limits), pins


def owner(root, fixed, emit, *, config=None, cancelled=None, resume=False, until=None):
    worker, pins = fixed
    return NativeAsyncAttemptOwner(
        worker, **(configuration() if config is None else config), emit=emit,
        output_root=root, code_pins=pins, cancelled=cancelled, resume=resume,
        authorization_valid_until=until or int(time.time() * 1000) + 90000,
    )


def test_observer_inherits_original_native_execution_replay_and_dispatch():
    from ciw.agent_api import AgentHost
    observed = observable_host_type()
    assert issubclass(observed, AgentHost)
    for name in ['execute', 'replay', 'call', 'validate_plan']:
        assert getattr(observed, name) is getattr(AgentHost, name)
    assert observed._checkpoint is not AgentHost._checkpoint


def replay_control(original, config, *, mutate=None):
    # Authored standalone control bytes. Actual Ledger admission is a separate
    # Node owner boundary; this fixture never claims to have admitted anything.
    time.sleep(.002)
    inspected = original['inspection']
    body = {
        'schema': 'wls.native-replay-intent.v1', 'profile': 'wls.native-replay-point-4k.v1',
        'requestId': 'replay-request-' + '1' * 32,
        'at': datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
        'authority': 'fixture:replay-owner', 'conditions': ['Authored native replay fixture only.'],
        'operation': 'wls.geo.inspect-source.v1',
        'ownerScopeDigest': original['ownerScopeDigest'],
        'hostPolicyDigest': original['hostPolicyDigest'],
        'originalRetentionRef': 'wls:ncp-attempt:' + inspected['executionId'],
        'sourceRefs': config['artifact_refs'],
        'original': {'attempt': original['attempt'], 'sessionId': inspected['sessionId'],
                     'executionId': inspected['executionId'], 'resultId': inspected['resultId'],
                     'responseDigest': original['responseFile']['sha256']},
        'limitation': 'Explicit owner replay intent; not an upstream native lineage field, recovery, or a new source-truth claim.',
    }
    if mutate:
        mutate(body)
    attempt = 'replay_' + digest(body)[7:]
    return attempt, {'intent_ref': 'wls:ncp-replay-intent:' + attempt,
                     'intent_file': _bytes_descriptor(json.dumps(body, ensure_ascii=False, separators=(',', ':')).encode())}


def test_explicit_native_replay_creates_new_identity_and_retry_only_reopens(tmp_path, fixed_async, monkeypatch):
    config = configuration(); events = []; worker = fixed_async[0]
    execute = worker.execute; calls = []
    def counted(*args, **kwargs):
        calls.append(args[0]); return execute(*args, **kwargs)
    monkeypatch.setattr(worker, 'execute', counted)
    with owner(tmp_path / 'replay', fixed_async, events.append, config=config) as running:
        original = running.execute('one')
        attempt, control = replay_control(original, config)
        events.clear()
        replayed = running.replay(attempt, **control)
        assert replayed['nativeResponse']['status'] == 'completed'
        for key in ['sessionId', 'executionId', 'resultId']:
            assert replayed['inspection'][key] != original['inspection'][key]
        assert [e['schema'] for e in events] == ['wls.native-attempt-accepted.v1', 'wls.native-attempt-provider-dispatch.v1']
        assert all(e['attempt'] == attempt for e in events)
        assert len(calls) == 2
        events.clear()
        monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('Replay transport retry executed'))
        again = running.replay(attempt, **control)
        assert again['reusedResponse'] is True and again['artifacts'] == replayed['artifacts']
        assert running.reopen('one')['artifacts'] == original['artifacts']
        assert not events
        with pytest.raises(ValueError, match='reserved-attempt'):
            running.execute(attempt)
        assert running.reopen(attempt)['inspection'] == replayed['inspection']


def test_lost_replay_claim_ack_remains_unknown_and_original_stays_literal(tmp_path, fixed_async, monkeypatch):
    config = configuration(); broken = False; root = tmp_path / 'replay-loss'
    def emit(frame):
        if broken:
            raise BrokenPipeError('authored replay claim delivery loss')
    with owner(root, fixed_async, emit, config=config) as running:
        original = running.execute('one'); attempt, control = replay_control(original, config)
        broken = True
        monkeypatch.setattr(fixed_async[0], 'execute', lambda *a, **k: pytest.fail('Unacknowledged replay dispatched'))
        with pytest.raises(BrokenPipeError):
            running.replay(attempt, **control)
    with owner(root, fixed_async, lambda f: pytest.fail('Read/retry emitted new claim'), config=config, resume=True) as restored:
        unknown = restored.replay(attempt, **control)
        assert unknown['nativeState'] == 'claimed'
        assert unknown['nativeResponse']['execution_outcome'] == 'unknown'
        assert unknown['inspection'] is None
        assert restored.reopen('one')['artifacts'] == original['artifacts']


def test_replay_rejects_a_redigested_intent_that_names_different_original_bytes(tmp_path, fixed_async, monkeypatch):
    config = configuration(); root = tmp_path / 'forged-replay'
    with owner(root, fixed_async, lambda f: None, config=config) as running:
        original = running.execute('one')
        attempt, control = replay_control(original, config, mutate=lambda body: body['original'].update(responseDigest='sha256:' + '0' * 64))
        monkeypatch.setattr(fixed_async[0], 'execute', lambda *a, **k: pytest.fail('Forged replay dispatched'))
        with pytest.raises(ValueError, match='original-binding'):
            running.replay(attempt, **control)
    with owner(root, fixed_async, lambda f: None, config=config, resume=True) as restored:
        assert restored.reopen('one')['artifacts'] == original['artifacts']
        with pytest.raises(ValueError, match='not-found'):
            restored.reopen(attempt)


def test_original_claim_precedes_provider_and_retries_emit_no_new_acceptance(tmp_path, fixed_async, monkeypatch):
    worker, _ = fixed_async
    calls, observations = [], []
    original = worker.execute
    root = tmp_path / 'native'
    def execute(*args, **kwargs):
        calls.append(args[0])
        return original(*args, **kwargs)
    monkeypatch.setattr(worker, 'execute', execute)
    def emit(frame):
        observations.append(deepcopy(frame))
        assert calls == []
        if frame['schema'] == 'wls.native-attempt-accepted.v1':
            assert not (root / 'one').exists(), 'Claim observation must precede Session construction'
            checkpoint = raw_file(frame['checkpointFile'])
            assert checkpoint == (root / '.agent-state/checkpoint.json').read_bytes()
            state = native_loads(checkpoint.decode())['state']
            assert state['attempts']['one']['state'] == 'claimed'
            assert state['attempts']['one']['response'] == frame['nativeResponse']
            assert frame['nativeResponse']['execution_outcome'] == 'unknown'
            assert frame['nativeResponse']['reused_response'] is False
            assert frame['runtime']['provider'] == ASYNC_PROVIDER
            assert hashlib.sha256(raw_file(frame['nativePolicyFile'])).hexdigest() == frame['hostPolicyDigest'][7:]
            assert state['aliases'] == {k: v['artifact_id'] for k, v in frame['inputs'].items()}
            from ciw.agent_recovery import RecoveryStore
            with pytest.raises(ValueError, match='active writer'):
                RecoveryStore(root, resume=True)
        else:
            assert frame['schema'] == 'wls.native-attempt-provider-dispatch.v1'
            assert frame['acceptedCheckpointDigest'] == observations[0]['checkpointFile']['sha256']
    with owner(root, fixed_async, emit) as running:
        first = running.execute('one')
        assert first['nativeResponse']['status'] == 'completed'
        assert first['runtime']['provider'] == ASYNC_PROVIDER
        assert running._graph['model_id'] == ASYNC_PROFILE
        assert calls == ['wls.geo.inspect-source.v1']
        assert len(observations) == 2
        monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('Transport retry executed'))
        again = running.execute('one')
        assert again['inspection'] == first['inspection']
        assert again['artifacts'] == first['artifacts']
        assert again['reusedResponse'] is True
        assert len(observations) == 2
    with owner(root, fixed_async, lambda f: pytest.fail('Read emitted a fresh claim'), resume=True) as restored:
        assert restored.reopen('one')['inspection'] == first['inspection']


def test_failed_claim_delivery_keeps_unknown_native_claim_without_provider(tmp_path, fixed_async, monkeypatch):
    worker, _ = fixed_async
    monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('Undelivered claim dispatched'))
    root = tmp_path / 'broken-ack'
    def broken(frame):
        assert frame['schema'] == 'wls.native-attempt-accepted.v1'
        raise BrokenPipeError('authored acknowledgment consumer loss')
    with owner(root, fixed_async, broken) as running:
        with pytest.raises(BrokenPipeError): running.execute('one')
        with pytest.raises(ValueError, match='native-owner-retired'): running.reopen('one')
    assert not (root / 'one').exists()
    with owner(root, fixed_async, lambda f: pytest.fail('Recovered claim emitted new acceptance'), resume=True) as restored:
        for value in [restored.reopen('one'), restored.execute('one')]:
            assert value['nativeState'] == 'claimed'
            assert value['nativeResponse']['execution_outcome'] == 'unknown'
            assert value['responseFile'] is None and value['inspection'] is None


def test_cancel_after_original_claim_retains_native_refusal_without_provider(tmp_path, fixed_async, monkeypatch):
    cancelled = Event(); observations = []
    monkeypatch.setattr(fixed_async[0], 'execute', lambda *a, **k: pytest.fail('Cancelled claim dispatched'))
    def emit(frame):
        observations.append(frame)
        cancelled.set()
    with owner(tmp_path / 'cancelled', fixed_async, emit, cancelled=cancelled) as running:
        value = running.execute('one')
    assert len(observations) == 1
    assert observations[0]['schema'] == 'wls.native-attempt-accepted.v1'
    assert value['nativeState'] == 'finished'
    assert value['nativeResponse']['status'] == 'incomplete'
    assert value['inspection']['disposition'] == 'cancelled'
    assert value['inspection']['retentionEligible'] is False


@pytest.mark.parametrize('string_profile', [None, 'controls', 'multibyte'])
def test_maximum_original_content_fits_complete_framed_transport(tmp_path, fixed_async, string_profile):
    output = io.BytesIO(); frames = Frames(output)
    with owner(tmp_path / 'maximum', fixed_async, frames.emit,
               config=configuration(maximum=True, string_profile=string_profile)) as running:
        reply = running.execute('maximum')
    original = encode_native_attempt_reply(reply)
    assert len(original) <= 524288
    frames.emit({'schema': 'wls.native-attempt-terminal.v1', 'reply': _bytes_descriptor(original)})
    wire = output.getvalue()
    assert len(wire) <= 1048576
    values = [native_loads(line.decode()) for line in wire.splitlines()]
    assert len(values) == 3
    assert len(raw_file(values[0]['checkpointFile'])) <= 65536
    assert len(raw_file(values[0]['nativePolicyFile'])) <= 16384
    assert raw_file(values[-1]['reply']) == original
    assert native_loads(original.decode())['nativeResponse']['status'] == 'completed'


def test_sync_owner_cannot_resume_async_policy_even_with_async_code_pins(tmp_path, fixed_async):
    root = tmp_path / 'profile'
    with owner(root, fixed_async, lambda f: None) as running:
        running.execute('one')
    worker, pins = fixed_async
    with pytest.raises(ValueError, match='native-state-policy'):
        NativeAttemptOwner(worker, **configuration(), output_root=root, code_pins=pins,
                           authorization_valid_until=int(time.time() * 1000) + 90000, resume=True)


def test_framed_writer_refuses_duplicate_or_out_of_order_observations():
    for first, second in [
        (None, 'wls.native-attempt-provider-dispatch.v1'),
        ('wls.native-attempt-accepted.v1', 'wls.native-attempt-accepted.v1'),
        ('wls.native-attempt-terminal.v1', 'wls.native-attempt-accepted.v1'),
        ('wls.native-attempt-terminal.v1', 'wls.native-attempt-terminal.v1'),
    ]:
        frames = Frames(io.BytesIO())
        if first: frames.emit({'schema': first})
        with pytest.raises(ValueError): frames.emit({'schema': second})


def test_actual_fixed_async_cli_preserves_terminal_reply_bytes_and_retry(tmp_path):
    config = configuration()
    request = {'schema': 'wls.native-async-attempt-request.v1', 'action': 'execute',
               'attempt': 'one', 'authorizationValidUntil': int(time.time() * 1000) + 90000,
               'configuration': {'scope': config['owner_scope'], 'payload': config['payload'],
                                 'artifactRefs': config['artifact_refs'],
                                 'sourceBytesBase64': base64.b64encode(config['source_bytes']).decode()}}
    def call(mode):
        result = subprocess.run([sys.executable, '-m', 'wls.native_async_attempt_worker',
                                 '--owner-pid', str(os.getpid()), '--output-root', str(tmp_path / 'cli'),
                                 '--mode', mode],input=json.dumps(request).encode(),capture_output=True,
                                cwd=ROOT,env={**os.environ,'PYTHONPATH':str(ROOT/'python')},timeout=25)
        assert result.returncode == 0, result.stderr
        assert result.stderr == b'WLS_NATIVE_ASYNC_ATTEMPT_READY\n'
        return [native_loads(line.decode()) for line in result.stdout.splitlines()]
    initial = call('initialize')
    assert [v['schema'] for v in initial] == ['wls.native-attempt-accepted.v1', 'wls.native-attempt-provider-dispatch.v1', 'wls.native-attempt-terminal.v1']
    retry = call('resume')
    assert len(retry) == 1
    first = native_loads(raw_file(initial[-1]['reply']).decode())
    second = native_loads(raw_file(retry[-1]['reply']).decode())
    assert first['inspection'] == second['inspection']
    assert first['artifacts'] == second['artifacts']
    assert second['reusedResponse'] is True
