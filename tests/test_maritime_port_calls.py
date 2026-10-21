"""Authored observation fixtures test mechanics, not genuine port-call accuracy."""
from copy import deepcopy
from pathlib import Path
import sys
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.maritime import port_call_candidates


def request():
    def observation(i, minute, point, vessel='fixture:vessel:a', available=None):
        timestamp = f'2026-10-21T00:{minute:02}:00Z'
        return {'id': f'fixture:obs:{i}', 'sourceRef': 'fixture:ais-receiver',
                'vesselRef': vessel, 'observedAt': timestamp,
                'availableAt': available or timestamp, 'positionE7': point}
    return {'schema': 'wls.maritime.port-call-request.v1', 'inputRef': 'fixture:ais-bundle',
            'cutoff': '2026-10-21T01:00:00Z',
            'port': {'id': 'fixture:port', 'geometryRef': 'fixture:port-boundary:v1',
                     'boundsE7': [0, 0, 100, 100]},
            'policy': {'id': 'fixture:visit-policy:v1', 'minObservations': 2,
                       'minDwellSeconds': 60, 'maxGapSeconds': 300},
            'observations': [observation(0, 0, [-1, 50]), observation(1, 1, [0, 50]),
                             observation(2, 3, [100, 50]), observation(3, 4, [101, 50])]}


def test_bracketed_candidate_preserves_evidence_and_does_not_assert_actual_call():
    p = request(); before = deepcopy(p); result = port_call_candidates(p)
    assert p == before
    c, = result['candidates']
    assert c['insideRefs'] == ['fixture:obs:1', 'fixture:obs:2']
    assert c['entryEvidenceRef'] == 'fixture:obs:0' and c['exitEvidenceRef'] == 'fixture:obs:3'
    assert c['observedSpanMilliseconds'] == 120000
    assert c['leftCensored'] is False and c['rightCensored'] is False
    assert c['classification'] == 'geofence-visit-candidate'
    assert result['coverage'] == 'observed-selected-scope'
    assert result['claims'] == {'verifiedPortCall': False, 'berthOccupancy': False,
                                'cargoActivity': False, 'completeAISCoverage': False}


def test_late_arrival_stays_out_of_earlier_knowledge_cutoff():
    p = request(); p['observations'][2]['availableAt'] = '2026-10-21T02:00:00Z'
    assert port_call_candidates(p)['candidates'] == []
    p['cutoff'] = '2026-10-21T02:00:00Z'
    assert len(port_call_candidates(p)['candidates']) == 1


def test_future_append_does_not_change_candidate_identity_or_support():
    p = request(); before = port_call_candidates(p)['candidates']
    row = deepcopy(p['observations'][0]); row.update(id='fixture:future', observedAt='2026-10-22T00:00:00Z', availableAt='2026-10-22T00:00:00Z')
    p['observations'].append(row)
    assert port_call_candidates(p)['candidates'] == before


def test_same_instant_retransmissions_do_not_inflate_dwell_sample_count():
    p = request(); duplicate = deepcopy(p['observations'][1]); duplicate['id'] = 'fixture:retransmission'
    p['observations'] = [p['observations'][0], p['observations'][1], duplicate, p['observations'][3]]
    assert port_call_candidates(p)['candidates'] == []


def test_observation_order_and_equivalent_offset_do_not_change_the_visit():
    p = request(); p['observations'][2]['observedAt'] = '2026-10-20T20:03:00-04:00'
    p['observations'][2]['availableAt'] = '2026-10-20T20:03:00-04:00'
    p['observations'].reverse(); c, = port_call_candidates(p)['candidates']
    assert c['lastInside']['observedAt'] == '2026-10-20T20:03:00-04:00'
    assert c['observedSpanMilliseconds'] == 120000


@pytest.mark.parametrize('break_kind', ['gap', 'missing-position'])
def test_gaps_never_bridge_disconnected_observations_into_dwell(break_kind):
    p = request()
    if break_kind == 'gap': p['policy']['maxGapSeconds'] = 60
    else:
        row = deepcopy(p['observations'][1]); row.update(id='fixture:missing', observedAt='2026-10-21T00:02:00Z', availableAt='2026-10-21T00:02:00Z', positionE7=None)
        p['observations'].append(row)
    result = port_call_candidates(p)
    assert result['candidates'] == [] and result['coverage'] == 'partial'


def test_open_window_is_censored_and_vessels_are_never_combined():
    p = request(); p['observations'] = p['observations'][1:3]
    c, = port_call_candidates(p)['candidates']
    assert c['leftCensored'] and c['rightCensored']
    assert c['entryEvidenceRef'] is None and c['exitEvidenceRef'] is None
    p['observations'][1]['vesselRef'] = 'fixture:vessel:b'
    assert port_call_candidates(p)['candidates'] == []


def test_dateline_geofence_uses_explicit_wrap_not_world_spanning_box():
    p = request(); p['port']['boundsE7'] = [1790000000, -100, -1790000000, 100]
    for row, point in zip(p['observations'], [[0, 0], [1795000000, 0], [-1795000000, 0], [0, 0]]):
        row['positionE7'] = point
    assert len(port_call_candidates(p)['candidates']) == 1


@pytest.mark.parametrize('change', [
    lambda p: p.update(extra=True), lambda p: p.update(schema='unknown'),
    lambda p: p.update(cutoff='2026-10-21'), lambda p: p.update(inputRef=' '),
    lambda p: p['port'].update(extra='authority'),
    lambda p: p['port'].update(boundsE7=[0, 1, 0, 2]),
    lambda p: p['port'].update(boundsE7=[0, 2, 1, 1]),
    lambda p: p['policy'].update(minObservations=True),
    lambda p: p['policy'].update(maxGapSeconds=0),
    lambda p: p['observations'][0].update(positionE7=[True, 0]),
    lambda p: p['observations'][0].update(positionE7=[0.5, 0]),
    lambda p: p['observations'][0].update(positionE7=[1800000001, 0]),
    lambda p: p['observations'][0].update(observedAt='2026-10-21T00:00:00'),
    lambda p: p.update(cutoff='2026-10-21T01:00:00+00:60'),
    lambda p: p['observations'][1].update(availableAt='2026-10-20T00:00:00Z'),
    lambda p: p['observations'].append(deepcopy(p['observations'][0])),
    lambda p: p.update(observations=p['observations'] * 129),
])
def test_closed_bounded_profile_refuses_ambiguous_or_coerced_inputs(change):
    p = request(); change(p)
    with pytest.raises(ValueError): port_call_candidates(p)


def test_conflicting_position_at_same_instant_is_refused():
    p = request(); row = deepcopy(p['observations'][1]); row.update(id='fixture:conflict', positionE7=[101, 50]); p['observations'].append(row)
    with pytest.raises(ValueError, match='conflicting-position'): port_call_candidates(p)


def test_native_worker_occurrence_and_read_only_reopen_preserve_exact_bytes():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording, execute, reopen
    p = request(); registry = bind_ncp()
    recording = domain_recording(p, [p['inputRef']], mode='synthetic-main')
    e, r = execute(registry, recording, {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]}, 'wls.maritime.port-call-candidates.v1', p)
    assert e['status'] == 'completed', e
    assert len(r['data']['nativeOutput']['candidates']) == 1
    original = r['result_id']; restored = reopen(e, r)
    assert restored['result_id'] == original
    assert restored['data']['worker']['nativeOutputBytesHex'] == r['data']['worker']['nativeOutputBytesHex']


def test_pipeline_dispatches_only_explicit_operation_and_native_refusal_survives():
    from wls.pipeline_worker import invoke
    p = request(); p['policy']['maxGapSeconds'] = 0
    result = invoke({'action': 'analyze', 'operation': 'wls.maritime.port-call-candidates.v1', 'inputRefs': [p['inputRef']], 'payload': p})
    assert result['execution']['status'] == 'refused' and result['result'] is None


def test_empty_and_future_only_scope_are_unavailable_not_negative_evidence():
    p = request(); p['observations'] = []
    assert port_call_candidates(p)['coverage'] == 'unavailable'
    p = request(); p['cutoff'] = '2026-10-20T00:00:00Z'
    r = port_call_candidates(p)
    assert r['eligibleRefs'] == r['candidates'] == [] and r['coverage'] == 'unavailable'


def test_original_recording_must_bind_the_same_owner_prepared_bundle():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording, execute
    p = request(); registry = bind_ncp()
    recording = domain_recording(p, ['fixture:substituted-bundle'], mode='synthetic-main')
    e, r = execute(registry, recording, {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]}, 'wls.maritime.port-call-candidates.v1', p)
    assert e['status'] == 'refused' and r is None
    assert e['refusal']['code'] == 'maritime_input_binding'


def test_vessel_limit_is_checked_before_any_evidence_is_dropped():
    p = request(); p['observations'] = []
    for n in range(33):
        p['observations'].append({'id': f'fixture:observation:{n}', 'sourceRef': 'fixture:receiver',
            'vesselRef': f'fixture:vessel:{n}', 'observedAt': '2026-10-21T00:00:00Z',
            'availableAt': '2026-10-21T00:00:00Z', 'positionE7': [50, 50]})
    with pytest.raises(ValueError, match='vessel-limit'): port_call_candidates(p)


def test_published_structural_contract_and_actual_owner_pipeline_cli():
    import json
    import os
    import subprocess
    from jsonschema import Draft202012Validator, FormatChecker
    schema = json.loads((ROOT/'contracts/json-schema/maritime-port-call-request.v1.json').read_text())
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    p = request(); validator.validate(p)
    invalid = deepcopy(p); invalid['port']['shell'] = 'not-an-interface'
    assert list(validator.iter_errors(invalid))
    envelope = {'action': 'analyze', 'operation': 'wls.maritime.port-call-candidates.v1', 'inputRefs': [p['inputRef']], 'payload': p}
    result = subprocess.run([sys.executable, '-m', 'wls.pipeline_worker', '--owner-pid', str(os.getpid())],
        input=json.dumps(envelope), capture_output=True, text=True,
        env={**os.environ, 'PYTHONPATH': str(ROOT/'python')}, timeout=20)
    assert result.returncode == 0, result.stderr
    occurrence = json.loads(result.stdout)
    assert occurrence['execution']['status'] == 'completed'
    assert occurrence['result']['data']['nativeOutput']['candidates'][0]['observedSpanMilliseconds'] == 120000


def test_demonstrator_starts_without_prior_registry_imports():
    import json
    import subprocess
    r = subprocess.run([sys.executable, str(ROOT/'tools/maritime_demo.py')],
                       capture_output=True, text=True, timeout=20)
    assert r.returncode == 0, r.stderr
    demo = json.loads(r.stdout)
    assert demo['reopenedSameResult'] is True
    assert len(demo['output']['candidates']) == 1


def test_maximum_bounded_profile_fits_actual_sealed_pipeline_transport():
    import json
    from wls.pipeline_worker import invoke
    p = request(); p['port']['id'] = 'p:' + 'p' * 254
    p['port']['geometryRef'] = 'g:' + 'g' * 254; p['policy']['id'] = 'q:' + 'q' * 254
    p['inputRef'] = 'b:' + 'b' * 254; p['observations'] = []
    for vessel in range(32):
        for minute in [0, 1, 2, 3]:
            p['observations'].append({'id': f'o:{vessel:02}:{minute}:' + 'x' * 249,
                'sourceRef': 's:' + 's' * 254, 'vesselRef': f'v:{vessel:02}:' + 'v' * 251,
                'observedAt': f'2026-10-21T00:0{minute}:00Z',
                'availableAt': f'2026-10-21T00:0{minute}:00Z', 'positionE7': [50, 50]})
    r = invoke({'action': 'analyze', 'operation': 'wls.maritime.port-call-candidates.v1', 'inputRefs': [p['inputRef']], 'payload': p})
    assert r['execution']['status'] == 'completed', r['execution']
    assert len(r['result']['data']['nativeOutput']['candidates']) == 32
    assert len(json.dumps(r, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()) <= 1048576
