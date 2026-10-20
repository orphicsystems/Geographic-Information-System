"""Authored original-kernel fixtures; serialized native identity stays intact."""
from copy import deepcopy
from pathlib import Path
import base64
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'adapters/vendor/recompiler/src'))
from cbsr import reconcile_affine_exact, ContractError

base = json.loads((ROOT / 'adapters/vendor/recompiler/examples/affine_exact.json').read_text())
base['evidence_refs'] = ['fixture:affine-observation', 'fixture:affine-constraint-evidence']
source = {'schema': 'fixture.source-result.v1', 'result_id': 'fixture:declared-source-result',
          'note': 'Authored declared estimate only.'}
source_bytes = json.dumps(source, ensure_ascii=False, separators=(',', ':')).encode()
cases = {}
for name in ['accepted', 'held', 'unknown', 'underflow', 'inconsistent',
             'malformed', 'unicode', 'bound', 'psd-policy']:
    value = deepcopy(base)
    if name == 'held':
        value['max_normalized_residual'] = .1
    elif name == 'unknown':
        value['crosscov_policy'] = 'unknown'
    elif name == 'underflow':
        value.update(estimate=[0, 0], covariance=[[1, 0], [0, 1]])
        value['constraints'].update(coefficients=[[1e-200, 0]], rhs=[0])
    elif name == 'inconsistent':
        value['constraints'].update(coefficients=[[1, 1], [1, 1]], rhs=[100, 101], row_units=['kg', 'kg'])
    elif name == 'malformed':
        value.update(estimate=[0] * 17,
                     covariance=[[int(i == j) for i in range(17)] for j in range(17)],
                     state_labels=[f'x{i}' for i in range(17)], state_units=['kg'] * 17)
        value['constraints']['coefficients'] = [[1] * 17]
    elif name == 'unicode':
        value.update(state_id='fixture:énergie-Δ', frame_ref='fixture:référence-Δ')
    elif name == 'bound':
        value.update(source_result_id=source['result_id'],
                     source_result_digest='sha256:' + hashlib.sha256(source_bytes).hexdigest())
    elif name == 'psd-policy':
        value.update(covariance=[[1, 1.0000000000000002], [1.0000000000000002, 1]],
                     crosscov_policy='declared')
    try:
        expected = reconcile_affine_exact(value)
    except ContractError:
        expected = None
    cases[name] = {'nativeJson': json.dumps(value, ensure_ascii=False, allow_nan=False,
                                          separators=(',', ':')), 'expected': expected}
print(json.dumps({'cases': cases, 'sourceResultBytesB64': base64.b64encode(source_bytes).decode()},
                 ensure_ascii=False, allow_nan=False, separators=(',', ':')))
