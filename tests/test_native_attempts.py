"""Actual pinned NCP attempts: durable retry, original artifacts and conservative recovery."""
from copy import deepcopy
from contextlib import closing
import base64
import hashlib
import json
import math
from pathlib import Path
import sys
import time

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
sys.path.insert(0, str(ROOT / 'adapters/vendor/ncp/src'))
from wls.codec import digest, loads, native_loads
from wls.native_attempts import NativeAttemptOwner, encode_native_attempt_reply
from wls.native_attempt_worker import _profile
from wls.runtime import host

OP = 'wls.geo.inspect-source.v1'
REFS = ['fixture:native-request', 'fixture:native-source']


def configuration(*, maximum=False, string_profile=None):
    features = [{
        'type': 'Feature', 'id': 'point-' + str(i),
        'geometry': {'type': 'Point', 'coordinates': [-0.0, i / 10]},
        'properties': {'label': 'été_日本', 'control': '\0\n\t', 'absent': None},
    } for i in range(16 if maximum else 1)]
    selected = ['label', 'control', 'absent', 'missing']
    if string_profile:
        features = features[:1]
        selected = [(str(i) + '-field-').ljust(32, 'x') for i in range(8)]
        features[0]['id'] = 'é' * 32
        features[0]['properties'] = {
            key: ('\0' * 64 if string_profile == 'controls' and i < 7 else '🌏' * 16)
            for i, key in enumerate(selected)
        }
    source = {'type': 'FeatureCollection', 'features': features}
    raw = json.dumps(source, ensure_ascii=False, separators=(',', ':')).encode()
    if maximum:
        assert len(raw) <= 4096
        raw += b' ' * (4096 - len(raw))
    payload = {'inputRef': REFS[1], 'crs': 'EPSG:4326', 'verticalDatum': None,
               'payload': {'source': loads(raw), 'bbox': [-1, -1, 1, 2],
                           'fields': selected}}
    scope = {'inputRef': REFS[0], 'sourceRef': REFS[1],
             'sourceDigest': 'sha256:' + hashlib.sha256(raw).hexdigest(),
             'product': 'corridor', 'purpose': 'fixture-native-point-inspection',
             'cutoff': '2020-01-01T01:00:00Z', 'inputClosureDigest': digest(REFS)}
    return {'payload': payload, 'artifact_refs': REFS, 'source_bytes': raw,
            'owner_scope': scope}


@pytest.fixture
def fixed():
    pins, limits = _profile()
    return host(limits), pins


def owner(root, fixed, config=None, *, resume=False, until=None):
    worker, pins = fixed
    return NativeAttemptOwner(worker, **(configuration() if config is None else config),
                              output_root=root, code_pins=pins,
                              authorization_valid_until=until or (time.time() + 120) * 1000,
                              resume=resume)


def raw_file(value):
    raw = base64.b64decode(value['bytesBase64'], validate=True)
    assert len(raw) == value['sizeBytes']
    assert value['sha256'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
    return raw


def test_actual_native_retry_and_restart_keep_original_bytes_without_provider(monkeypatch, tmp_path, fixed):
    worker, _ = fixed
    original = worker.execute
    calls = []
    def count(*args, **kwargs):
        calls.append(args[0])
        return original(*args, **kwargs)
    monkeypatch.setattr(worker, 'execute', count)
    root = tmp_path / 'native'
    with owner(root, fixed) as running:
        assert [item['operation_id'] for item in running._registry.operations.describe()] == [OP]
        first = running.execute('same_attempt')
        assert first['nativeState'] == 'finished'
        assert first['nativeResponse']['status'] == 'completed', first['nativeResponse']
        assert first['reusedResponse'] is False
        assert first['inspection']['retentionEligible'] is True
        assert first['inspection']['sessionId'] == first['nativeResponse']['session_id']
        assert first['inspection']['recordingFile'].startswith('recording-')
        assert first['inspection']['recordingFile'] != 'retained://caller-recording'
        monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('read/retry executed provider'))
        retry = running.execute('same_attempt')
        reopened = running.reopen('same_attempt')
    with owner(root, fixed, resume=True) as restored:
        again = restored.execute('same_attempt')
    assert calls == [OP]
    for retained in [retry, reopened, again]:
        assert retained['reusedResponse'] is True
        for key in first:
            if key != 'reusedResponse':
                assert digest(retained[key]) == digest(first[key]), key
    response = raw_file(first['responseFile'])
    assert response == (root / 'same_attempt/response.json').read_bytes()
    graph = native_loads(raw_file(first['artifacts']['graph-run']).decode())
    x = graph['nodes']['inspect']['result']['data']['nativeOutput']['nativeResult']['result']
    assert math.copysign(1, x['features'][0]['geometry']['coordinates'][0]) == -1


@pytest.mark.parametrize('string_profile', [None, 'controls', 'multibyte'])
def test_maximum_original_source_qualifies_nested_native_limits(tmp_path, fixed, string_profile):
    config = configuration(maximum=True, string_profile=string_profile)
    assert len(config['source_bytes']) == 4096
    with owner(tmp_path / 'maximum', fixed, config) as running:
        value = running.execute('maximum')
    assert value['nativeResponse']['status'] == 'completed', value['nativeResponse']
    assert len(encode_native_attempt_reply(value)) <= 1048576
    largest = 0
    def visit(v, depth=0):
        nonlocal largest
        assert depth <= 24
        if isinstance(v, str):
            largest = max(largest, len(v))
            assert len(v) <= 65536
        elif isinstance(v, list):
            for x in v: visit(x, depth + 1)
        elif isinstance(v, dict):
            for k, x in v.items(): visit(k, depth + 1); visit(x, depth + 1)
    for item in [*value['inputs'].values(), *value['artifacts'].values()]:
        raw = raw_file(item)
        assert len(raw) <= 1048576
        visit(native_loads(raw.decode()))
    assert largest > 0


def test_4097_refuses_before_any_native_store(tmp_path, fixed, monkeypatch):
    config = configuration(maximum=True)
    config['source_bytes'] += b' '
    import ciw.agent_api as api
    import ciw.agent_recovery as recovery
    monkeypatch.setattr(api, 'AgentHost', lambda *a, **k: pytest.fail('constructed host'))
    monkeypatch.setattr(recovery, 'RecoveryStore', lambda *a, **k: pytest.fail('constructed store'))
    with pytest.raises(ValueError, match='native-attempt-source-4k-bound'):
        owner(tmp_path / 'never-created', fixed, config)
    assert not (tmp_path / 'never-created').exists()


@pytest.mark.parametrize('when', ['before-provider', 'after-provider'])
def test_interrupted_claim_is_unknown_and_never_automatically_replayed(
        tmp_path, fixed, monkeypatch, when):
    worker, _ = fixed
    original = worker.execute
    calls = []
    def interrupt(*args, **kwargs):
        if when == 'after-provider':
            original(*args, **kwargs)
            calls.append(OP)
        raise KeyboardInterrupt('authored interruption boundary')
    root = tmp_path / when
    with owner(root, fixed) as running:
        monkeypatch.setattr(worker, 'execute', interrupt)
        with pytest.raises(KeyboardInterrupt): running.execute('interrupted')
        with pytest.raises(ValueError, match='native-owner-retired'): running.reopen('interrupted')
    monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('unknown attempt re-executed'))
    with owner(root, fixed, resume=True) as restored:
        reopened = restored.reopen('interrupted')
        retry = restored.execute('interrupted')
    assert calls == ([OP] if when == 'after-provider' else [])
    for value in [reopened, retry]:
        assert value['nativeState'] == 'claimed'
        assert value['nativeResponse']['execution_outcome'] == 'unknown'
        assert value['inspection'] is None and value['responseFile'] is None
        assert value['artifacts'] == {}


def test_failed_final_checkpoint_retires_owner_and_ignores_terminal_file(
        tmp_path, fixed, monkeypatch):
    import ciw.agent_recovery as recovery
    root = tmp_path / 'checkpoint-failure'
    original = recovery.RecoveryStore.save
    def fail_finished(store, state, artifacts):
        if any(item['state'] == 'finished' for item in state['attempts'].values()):
            raise OSError('authored final checkpoint failure')
        return original(store, state, artifacts)
    with owner(root, fixed) as running:
        monkeypatch.setattr(recovery.RecoveryStore, 'save', fail_finished)
        with pytest.raises(OSError, match='authored final checkpoint'): running.execute('one')
        assert (root / 'one/response.json').exists()
        with pytest.raises(ValueError, match='native-owner-retired'): running.execute('one')
    monkeypatch.setattr(recovery.RecoveryStore, 'save', original)
    monkeypatch.setattr(fixed[0], 'execute', lambda *a, **k: pytest.fail('recovery executed provider'))
    with owner(root, fixed, resume=True) as restored:
        result = restored.reopen('one')
        assert result['nativeState'] == 'claimed' and result['responseFile'] is None
        assert result['nativeResponse']['execution_outcome'] == 'unknown'


def test_corrupt_original_blob_or_response_refuses_without_provider(tmp_path, fixed, monkeypatch):
    for role in ['blob', 'response']:
        root = tmp_path / role
        with owner(root, fixed) as running:
            first = running.execute('one')
        if role == 'blob':
            key = first['artifacts']['graph-run']['binding']['artifact_id']
            path = root / '.agent-state/artifacts' / (key + '.json')
        else:
            path = root / 'one/response.json'
        path.write_bytes(path.read_bytes() + b'changed')
        with monkeypatch.context() as patch:
            patch.setattr(fixed[0], 'execute', lambda *a, **k: pytest.fail('tamper inspection executed'))
            with pytest.raises((ValueError, UnicodeError)):
                owner(root, fixed, resume=True)


def test_changed_scope_policy_and_source_refuse_resume(tmp_path, fixed):
    root = tmp_path / 'frozen'
    config = configuration()
    with owner(root, fixed, config) as running: running.execute('one')
    changed = deepcopy(config)
    changed['owner_scope']['purpose'] = 'different-purpose'
    with pytest.raises(ValueError): owner(root, fixed, changed, resume=True)
    changed = deepcopy(config)
    changed['source_bytes'] += b' '
    changed['owner_scope']['sourceDigest'] = 'sha256:' + hashlib.sha256(changed['source_bytes']).hexdigest()
    with pytest.raises(ValueError): owner(root, fixed, changed, resume=True)
    from dataclasses import replace
    changed_worker = host(replace(fixed[0].limits, cpu_seconds=11))
    with pytest.raises(ValueError, match='native-state-policy'):
        owner(root, (changed_worker, fixed[1]), config, resume=True)


def test_native_writer_lock_and_replaced_root_refuse(tmp_path, fixed):
    from ciw.agent_recovery import RecoveryStore
    root = tmp_path / 'lock'
    with owner(root, fixed) as running:
        with closing(RecoveryStore(root, resume=True)):
            with pytest.raises(ValueError, match='active writer'): running.reopen('missing')
    root = tmp_path / 'replaced'
    with owner(root, fixed) as running:
        root.rename(tmp_path / 'original')
        root.mkdir()
        with pytest.raises(ValueError, match='native-root-replaced'): running.execute('one')
    alias = tmp_path / 'symlinked-root'
    alias.symlink_to(tmp_path / 'original', target_is_directory=True)
    with pytest.raises(ValueError, match='native-root-symlink'): owner(alias, fixed, resume=True)


def test_expired_authorization_never_constructs_native_state(tmp_path, fixed):
    root = tmp_path / 'expired'
    with pytest.raises(ValueError, match='native-authorization-expired'):
        owner(root, fixed, until=(time.time() - 1) * 1000)
    assert not root.exists()


def test_native_capacity_refuses_ninth_claim_without_provider(tmp_path, fixed, monkeypatch):
    worker, _ = fixed
    original = worker.execute
    calls = []
    def counted(*args, **kwargs):
        calls.append(OP)
        return original(*args, **kwargs)
    monkeypatch.setattr(worker, 'execute', counted)
    root = tmp_path / 'capacity'
    with owner(root, fixed) as running:
        values = [running.execute('attempt_' + str(i)) for i in range(8)]
        assert len({v['inspection']['executionId'] for v in values}) == 8
        with pytest.raises(ValueError, match='native-attempt-capacity'):
            running.execute('ninth')
    assert len(calls) == 8
    checkpoint = json.loads((root / '.agent-state/checkpoint.json').read_text())
    assert len(checkpoint['state']['attempts']) == 8
    assert 'ninth' not in checkpoint['state']['attempts']


def test_expiry_during_provider_withholds_reply_but_preserves_native_completion(
        tmp_path, fixed, monkeypatch):
    from types import SimpleNamespace
    import wls.native_attempts as bridge
    clock = {'ms': 1000}
    monkeypatch.setattr(bridge, 'time', SimpleNamespace(time_ns=lambda: clock['ms'] * 1000000))
    worker, _ = fixed
    original = worker.execute
    def completed_then_expired(*args, **kwargs):
        value = original(*args, **kwargs)
        clock['ms'] = 6000
        return value
    root = tmp_path / 'expired-after-provider'
    with owner(root, fixed, until=5000) as running:
        monkeypatch.setattr(worker, 'execute', completed_then_expired)
        with pytest.raises(ValueError, match='native-authorization-expired'):
            running.execute('one')
    checkpoint = json.loads((root / '.agent-state/checkpoint.json').read_text())
    assert checkpoint['state']['attempts']['one']['state'] == 'finished'
    assert checkpoint['state']['attempts']['one']['response']['status'] == 'completed'
    monkeypatch.setattr(worker, 'execute', lambda *a, **k: pytest.fail('expiry recovery executed'))
    clock['ms'] = 1000
    with owner(root, fixed, resume=True, until=5000) as restored:
        result = restored.reopen('one')
        assert result['nativeState'] == 'finished'
        assert result['nativeResponse']['status'] == 'completed'


def test_rehashed_native_workspace_selection_substitution_is_independently_refused(
        tmp_path, fixed, monkeypatch):
    from ciw.agent_recovery import RecoveryStore
    root = tmp_path / 'resealed-workspace'
    with owner(root, fixed) as running:
        first = running.execute('one')
    old_key = first['artifacts']['workspace']['binding']['artifact_id']
    workspace = native_loads(raw_file(first['artifacts']['workspace']).decode())
    workspace['selection']['interval_s'] = [0, 0.5]
    changed_raw = (json.dumps(workspace, indent=2) + '\n').encode()
    new_key = 'a-' + hashlib.sha256(changed_raw).hexdigest()
    with closing(RecoveryStore(root, resume=True)) as store:
        state, artifacts = store.load()
        artifacts.pop(old_key)
        artifacts[new_key] = changed_raw
        state['artifacts'].pop(old_key)
        state['artifacts'][new_key] = len(changed_raw)
        state['generated'] = sorted(new_key if key == old_key else key for key in state['generated'])
        response = state['attempts']['one']['response']
        response['artifacts']['workspace'] = {
            'artifact_id': new_key, 'sha256': 'sha256:' + new_key[2:],
            'schema': 'workspace', 'size_bytes': len(changed_raw),
        }
        (root / 'one/response.json').write_text(json.dumps(response, indent=2) + '\n')
        store.save(state, artifacts)
    monkeypatch.setattr(fixed[0], 'execute', lambda *a, **k: pytest.fail('tampered recovery executed'))
    with pytest.raises(ValueError, match='native-workspace-selection'):
        owner(root, fixed, resume=True)


@pytest.mark.parametrize('mutation', ['artifact-size', 'artifact-count', 'aggregate-bytes', 'attempt-count', 'checkpoint-size'])
def test_recovery_budget_refuses_before_native_blob_reader(tmp_path, fixed, monkeypatch, mutation):
    from ciw.agent_recovery import RecoveryStore
    root = tmp_path / 'preflight'
    with owner(root, fixed):
        pass
    with closing(RecoveryStore(root, resume=True)) as store:
        state, artifacts = store.load()
        if mutation == 'artifact-size':
            state['artifacts'][next(iter(state['artifacts']))] = 1048577
        elif mutation == 'artifact-count':
            state['artifacts'].update({'a-' + format(i, '064x'): 1 for i in range(27)})
        elif mutation == 'aggregate-bytes':
            state['artifacts'] = {'a-' + format(i, '064x'): 1048576 for i in range(9)}
        elif mutation == 'attempt-count':
            state['attempts'] = {'fixture_' + str(i): {} for i in range(9)}
        store.save(state, artifacts)
    if mutation == 'checkpoint-size':
        (root / '.agent-state/checkpoint.json').write_bytes(b' ' * 1048577)
    monkeypatch.setattr(RecoveryStore, 'load', lambda *a, **k: pytest.fail('Over-budget preflight reached native blob reader'))
    with pytest.raises(ValueError, match='native-(checkpoint-preflight-budget|file-bound)'):
        owner(root, fixed, resume=True)
