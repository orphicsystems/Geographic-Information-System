from pathlib import Path
import json
import subprocess
import sys
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.codec import digest
from wls.tradesignal_adapter import (
    SPATIAL_POINT_LIMIT, admit_join_table, admit_observation, monthly_export, spatial_feature_count,
)

DIGEST = 'sha256:' + 'ab' * 32
PERIOD = '2026-09'
WHEN = '2026-10-21T13:40:00Z'


def observation(**overrides):
    row = {
        'schema': 'wls.tradesignal-observation.v1',
        'recordId': 'lane-1',
        'evidenceTag': 'VERIFIED',
        'sourceRef': 'cbsa-release:halifax:2026-09',
        'sourceDigest': DIGEST,
        'assetClass': 'lane-observation',
        'nsId': 'NS-CORRIDOR-1',
        'agency': 'CBSA',
        'officeCode': '495',
        'period': PERIOD,
        'unusualPrice': False,
        'unusualVolume': True,
        'unusualRouting': False,
        'reproduceRef': None,
    }
    row.update(overrides)
    return row


def join_row(**overrides):
    row = {
        'externalId': 'ext-1',
        'nsId': 'NS-BORDER-1',
        'agency': 'CBP',
        'officeCode': '0701',
        'evidenceTag': 'INFERRED',
        'sourceRef': 'border-register:internal',
        'sourceDigest': DIGEST,
    }
    row.update(overrides)
    return row


def test_evidence_tag_is_required_and_not_upgraded():
    with pytest.raises(ValueError, match='evidence-tag'):
        admit_observation(observation(evidenceTag='UNVERIFIED'))
    admitted = admit_observation(observation(evidenceTag='INFERRED'))
    assert admitted['evidenceTag'] == 'INFERRED'
    assert admitted['canonicalAdmission'] is False
    assert admitted['officeCode'] == '0495'


def test_derived_requires_reproduce_script_and_person_or_score_never_enters():
    with pytest.raises(ValueError, match='reproduce-ref'):
        admit_observation(observation(evidenceTag='DERIVED', reproduceRef=None))
    derived = admit_observation(observation(
        evidenceTag='DERIVED',
        reproduceRef={'scriptId': 'services/tradesignal-adapter/export.py', 'inputDigests': [DIGEST]},
    ))
    assert derived['reproduceRef']['scriptId'].endswith('export.py')
    for extra in (
        {'email': 'a@example.com'},
        {'personName': 'Ada'},
        {'phone': '519-555-0100'},
        {'riskScore': 0.47},
        {'geometry': {'type': 'Point', 'coordinates': [0, 0]}},
    ):
        dirty = observation()
        dirty.update(extra)
        with pytest.raises(ValueError):
            admit_observation(dirty)


def test_join_is_by_asset_id_and_refuses_geometry_past_the_spatial_cap():
    table = admit_join_table({
        'schema': 'wls.tradesignal-asset-join.v1',
        'assetClass': 'border-site',
        'rows': [join_row(officeCode='701')],
    })
    assert table['rowCount'] == 1
    assert table['rows'][0]['officeCode'] == '0701'
    assert table['spatialFeatureCount'] == 0
    dirty = join_row()
    dirty['coordinates'] = [[0, 0]] * 17
    with pytest.raises(ValueError, match='spatial-attachment-refused'):
        admit_join_table({'schema': 'wls.tradesignal-asset-join.v1', 'assetClass': 'border-site', 'rows': [dirty]})
    assert spatial_feature_count([{'geometry': {'type': 'LineString', 'coordinates': [[0, 0]] * SPATIAL_POINT_LIMIT}}]) == 1
    with pytest.raises(ValueError, match='spatial-point-limit'):
        spatial_feature_count([{'geometry': {'type': 'LineString', 'coordinates': [[0, 0]] * (SPATIAL_POINT_LIMIT + 1)}}])
    with pytest.raises(ValueError, match='spatial-feature-limit'):
        spatial_feature_count([{'geometry': {'type': 'Point', 'coordinates': [0, 0]}}] * (SPATIAL_POINT_LIMIT + 1))


def test_monthly_feed_keeps_count_baseline_and_fingerprints_sources(tmp_path):
    second = observation(recordId='lane-2', evidenceTag='ASSUMED', unusualVolume=False, unusualRouting=True, nsId=None, agency='CBSA', officeCode='0001')
    feed = monthly_export(
        [observation(), second],
        [{'schema': 'wls.tradesignal-asset-join.v1', 'assetClass': 'corridor', 'rows': [join_row(externalId='c-1', nsId='NS-CORRIDOR-1', agency='CBSA', officeCode='0495', evidenceTag='VERIFIED')]}],
        period=PERIOD,
        generated_at=WHEN,
    )
    assert feed['externalDelivery'] is False
    assert feed['riskScoreIncluded'] is False
    assert feed['baseline'] == 'observation-count'
    assert feed['spatialPointLimit'] == 16
    assert feed['suppliedTargets']['border-site'] == 10552
    assert feed['admittedCounts']['corridor'] == 1
    assert feed['admittedCounts']['border-site'] == 0
    lane = next(item for item in feed['lanes'] if item['laneId'] == 'NS-CORRIDOR-1')
    assert lane['observationCount'] == 1
    assert lane['flags'] == [{
        'kind': 'unusual-volume',
        'evidenceTag': 'VERIFIED',
        'sourceRecordId': 'lane-1',
        'sourceDigest': DIGEST,
        'recordDigest': lane['flags'][0]['recordDigest'],
    }]
    assert feed['feedDigest'] == digest({k: v for k, v in feed.items() if k != 'feedDigest'})
    assert feed['riskScoreIncluded'] is False

    def keys(value):
        if type(value) is dict:
            yield from value
            for item in value.values():
                yield from keys(item)
        elif type(value) is list:
            for item in value:
                yield from keys(item)
    assert 'riskScore' not in set(keys(feed))
    records = tmp_path / 'records.json'
    joins = tmp_path / 'joins.json'
    out = tmp_path / 'feed.json'
    records.write_text(json.dumps([observation()]), encoding='utf-8')
    joins.write_text(json.dumps([]), encoding='utf-8')
    completed = subprocess.run(
        [sys.executable, str(ROOT / 'services/tradesignal-adapter/export.py'),
         '--records', str(records), '--joins', str(joins), '--period', PERIOD,
         '--generated-at', WHEN, '--out', str(out)],
        capture_output=True, text=True, check=False,
    )
    assert completed.returncode == 0
    written = json.loads(out.read_text(encoding='utf-8'))
    assert written['feedDigest'] == completed.stdout.strip()
    assert written['canonicalAdmission'] is False
