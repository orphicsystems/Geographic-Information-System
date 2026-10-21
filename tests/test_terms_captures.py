import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / 'fixtures' / 'recorded-source'


def test_retained_terms_bytes_match_receipts_and_grant_nothing():
    register = json.loads((ROOT / 'source-registry' / 'rights-register.json').read_text(encoding='utf-8'))
    by_id = {row['sourceId']: row for row in register['entries']}
    assert register['role'] == 'register-not-a-grant'
    for source_id in ('cbsa-terms', 'gleif-terms'):
        raw = (FIXTURES / f'{source_id}.raw').read_bytes()
        receipt = json.loads((FIXTURES / f'{source_id}.capture.json').read_text(encoding='utf-8'))
        assert receipt['status'] == 'captured'
        assert receipt['canonicalAdmission'] is False
        assert receipt['artifactDigest'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
        assert receipt['byteLength'] == len(raw)
        assert by_id[source_id]['reuseTerms'] == 'UNVERIFIED'
        assert by_id[source_id]['commercialUse'] == 'UNVERIFIED'
    for source_id in ('statcan-terms', 'ted-terms'):
        receipt = json.loads((FIXTURES / f'{source_id}.capture.json').read_text(encoding='utf-8'))
        assert receipt['status'] != 'captured'
        assert receipt['canonicalAdmission'] is False
        assert not (FIXTURES / f'{source_id}.raw').exists()
        assert by_id[source_id]['reuseTerms'] == 'UNVERIFIED'
        assert 'retainedBytes' not in by_id[source_id]
