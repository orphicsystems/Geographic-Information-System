"""Original CBSR receipts under native NCP; read validation never reruns the solver."""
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
from wls.runtime import bind_ncp
from wls.ncp import domain_recording, execute
from wls import retained_execution as retained


def request():
    return json.loads((ROOT / 'adapters/vendor/recompiler/examples/affine_exact.json').read_text())


def occurrence(payload, cancelled=False):
    event = threading.Event()
    if cancelled:
        event.set()
    registry = bind_ncp(cancelled=event)
    run = domain_recording(payload, ['fixture:affine-request'], mode='recorded')
    execution, result = execute(registry, run,
                                {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]},
                                'cbsr.affine-exact.v1', payload)
    return {'schema': 'wls.ncp-domain-occurrence.v1', 'recording': run, 'execution': execution,
            'result': result, 'disposition': {
                'worker_cancelled': 'cancelled', 'worker_failed': 'failed',
                'worker_time-limited': 'time-limited'}.get(
                    execution.get('refusal', {}).get('code'), execution['status'])}


def prohibit_execution(monkeypatch):
    from wls.workers import WorkerHost
    def forbidden(*_a, **_k):
        pytest.fail('Read attempted native execution')
    monkeypatch.setattr(WorkerHost, 'execute', forbidden)
    kernel = retained._affine_read_contract()
    monkeypatch.setattr(kernel, 'reconcile_affine_exact', forbidden)
    monkeypatch.setattr(retained, '_affine_read_contract', lambda: kernel)
    return kernel


@pytest.mark.parametrize('case,scientific,disposition', [
    ('accepted', 'accepted', 'completed'), ('held', 'held', 'completed'),
    ('unknown', 'refused', 'completed'), ('underflow', 'refused', 'completed'),
    ('malformed', None, 'failed'), ('cancelled', None, 'cancelled'),
])
def test_native_scientific_and_worker_outcomes_remain_distinct(monkeypatch, case, scientific, disposition):
    payload = request()
    if case == 'held':
        payload['max_normalized_residual'] = .1
    elif case == 'unknown':
        payload['crosscov_policy'] = 'unknown'
    elif case == 'underflow':
        payload.update(estimate=[0, 0], covariance=[[1, 0], [0, 1]])
        payload['constraints'].update(coefficients=[[1e-200, 0]], rhs=[0])
    elif case == 'malformed':
        payload['estimate'] = [0] * 17
    value = occurrence(payload, cancelled=case == 'cancelled')
    assert value['disposition'] == disposition
    assert (value['result']['data']['nativeOutput']['status'] if value['result'] else None) == scientific
    prohibit_execution(monkeypatch)
    assert retained.inspect_affine_occurrence(value) == value


def test_resealed_receipt_and_claim_substitutions_fail(monkeypatch):
    value = occurrence(request())
    native = prohibit_execution(monkeypatch)
    from ciw.operations.runner import seal
    mutations = [
        lambda x: x.__setitem__('request_digest', 'a' * 64),
        lambda x: x.__setitem__('result_id', 'sha256:' + 'a' * 64),
        lambda x: x.__setitem__('numerical_result_id', 'sha256:' + 'b' * 64),
        lambda x: x.__setitem__('output_state_id', 'sha256:' + 'c' * 64),
        lambda x: x.__setitem__('execution_id', 'pretended:fresh-native-id'),
        lambda x: x.__setitem__('source_binding_verification', 'ledger-verified'),
        lambda x: x['claims'].__setitem__('evidence_admission', True),
        lambda x: x['candidate']['estimate'].__setitem__(0, 60.5),
        lambda x: x['reconciled']['estimate'].__setitem__(0, 61),
    ]
    for index, mutate in enumerate(mutations):
        changed = deepcopy(value)
        data = changed['result']['data']
        output = data['nativeOutput']
        mutate(output)
        if index != 1:
            output['result_id'] = 'sha256:' + native._digest(
                {k: v for k, v in output.items() if k != 'result_id'})
        raw = json.dumps(output, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
        data['worker'].update(output=deepcopy(output), nativeOutputBytesHex=raw.hex(),
                              nativeOutputDigest='sha256:' + hashlib.sha256(raw).hexdigest())
        seal(changed['execution'])
        seal(changed['result'])
        with pytest.raises(ValueError):
            retained.inspect_affine_occurrence(changed)


def test_actual_bench_tolerance_does_not_replace_recompiler_exact_psd_policy():
    sys.path.insert(0, str(ROOT / 'adapters/vendor/bench'))
    from state_estimation_testbed import validate_covariance
    fixture = json.loads(subprocess.check_output(
        [sys.executable, str(ROOT / 'tests/support/bench_fixture.py')], text=True, timeout=10))
    matrix = [[1, 1.0000000000000002], [1.0000000000000002, 1]]
    covariance = fixture['sample']['result']['covariance']
    covariance['matrix'] = matrix
    verdict = validate_covariance(covariance)
    assert verdict.effective_rank == 1
    payload = request()
    payload.update(covariance=matrix, crosscov_policy='declared')
    value = occurrence(payload)
    output = value['result']['data']['nativeOutput']
    assert output['status'] == 'refused'
    assert output['reason'] == 'covariance_not_positive_semidefinite'
    assert output['candidate']['covariance'] == matrix
