"""Retained profile boundaries over actual native Bench/NCP results."""
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import threading

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.ncp import domain_recording, execute
from wls.runtime import bind_ncp
from wls.retained_execution import inspect_bench_occurrence, validate_bench_payload


@pytest.fixture(scope='module')
def fixture():
    return json.loads(subprocess.check_output(
        [sys.executable, str(ROOT / 'tests/support/bench_fixture.py')],
        cwd=ROOT, timeout=10, text=True))


def occurrence(payload, operation='bench.verify-replay.v1', *, cancelled=False):
    event = threading.Event()
    if cancelled:
        event.set()
    registry = bind_ncp(cancelled=event)
    run = domain_recording(payload, ['fixture:bench-input'], mode='recorded')
    execution, result = execute(registry, run,
                                {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]},
                                operation, payload)
    disposition = {'worker_cancelled': 'cancelled', 'worker_time-limited': 'time-limited',
                   'worker_failed': 'failed'}.get(
                       execution.get('refusal', {}).get('code'), execution['status'])
    return {'schema': 'wls.ncp-domain-occurrence.v1', 'recording': run,
            'execution': execution, 'result': result, 'disposition': disposition}


@pytest.mark.parametrize('payload', [
    None, {'bundle': {}, 'replay_results': {}}, {'bundle': {}, 'verifier_ref': 'subject'},
    {'bundle': []}, {'bundle': {'oversized': 'x' * 131072}},
])
def test_retained_replay_rejects_subject_execution_controls(payload):
    with pytest.raises(ValueError):
        validate_bench_payload('bench.verify-replay.v1', payload)


@pytest.mark.parametrize('changes', [
    {'samples': []}, {'samples': [{}] * 17}, {'model_ref': True}, {'model_ref': ''},
    {'samples': [{'result': {}, 'truth_components': []}]},
    {'samples': [{'result': {}, 'innovation': []}]},
    {'samples': [{'result': {}, 'authority': 'trusted'}]},
    {'another_operation': 'exec'},
])
def test_retained_evaluation_rejects_undeclared_or_unbounded_inputs(changes):
    payload = {'samples': [{'result': {}}], 'model_ref': 'model:declared'}
    payload.update(changes)
    with pytest.raises(ValueError):
        validate_bench_payload('bench.evaluate.v1', payload)


@pytest.mark.parametrize('cancelled,invalid', [(False, False), (True, False), (False, True)])
def test_read_preserves_native_terminal_outcome_without_dispatch(fixture, monkeypatch, cancelled, invalid):
    bundle = deepcopy(fixture['bundle'])
    if invalid:
        bundle['configuration']['prior'] = [999]
    value = occurrence({'bundle': bundle}, cancelled=cancelled)
    assert value['execution']['status'] == ('refused' if cancelled or invalid else 'completed')
    from wls.workers import WorkerHost
    monkeypatch.setattr(WorkerHost, 'execute', lambda *_a, **_k: pytest.fail('read dispatched a worker'))
    assert inspect_bench_occurrence(value) == value


def test_legacy_raw_replay_results_cannot_enter_retained_binding_profile(fixture):
    bundle = fixture['bundle']
    value = occurrence({'bundle': bundle,
                        'replay_results': {step['execution_id']: step['numerical_result']
                                           for step in bundle['steps']}})
    # These are authored subject outputs for a negative boundary test, never
    # independently executed outputs or acceptance evidence.
    assert value['result']['data']['nativeOutput']['outcome'] == 'passed'
    with pytest.raises(ValueError, match='retained-bench-binding-only'):
        inspect_bench_occurrence(value)


def test_resealed_verification_identity_and_authority_substitutions_fail(fixture, monkeypatch):
    value = occurrence({'bundle': fixture['bundle']})
    from ciw.operations.runner import seal
    from wls.workers import WorkerHost
    monkeypatch.setattr(WorkerHost, 'execute', lambda *_a, **_k: pytest.fail('read dispatched a worker'))
    for key, replacement in [('verification_id', 'sha256:' + 'a' * 64),
                             ('subject_ref', 'sha256:' + 'b' * 64),
                             ('verifier_ref', 'subject:verifier'),
                             ('created_at', '2026-09-20T12:00:05Z'),
                             ('independent', True)]:
        changed = deepcopy(value)
        data = changed['result']['data']
        output = data['nativeOutput']
        output[key] = replacement
        if key == 'independent':
            output['external_verifier_ref'] = 'subject:pretended-independent'
        if key != 'verification_id':
            body = {k: v for k, v in output.items() if k != 'verification_id'}
            canonical = json.dumps(body, sort_keys=True, ensure_ascii=False,
                                   allow_nan=False, separators=(',', ':')).encode()
            output['verification_id'] = 'sha256:' + hashlib.sha256(
                output['schema'].encode() + b'\0' + canonical).hexdigest()
        raw = json.dumps(output, ensure_ascii=False, allow_nan=False,
                         separators=(',', ':')).encode()
        data['worker'].update(output=deepcopy(output), nativeOutputBytesHex=raw.hex(),
                              nativeOutputDigest='sha256:' + hashlib.sha256(raw).hexdigest())
        seal(changed['execution'])
        seal(changed['result'])
        with pytest.raises(ValueError):
            inspect_bench_occurrence(changed)
