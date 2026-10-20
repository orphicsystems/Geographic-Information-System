"""Genuine retained portal bytes plus author-created adversarial mutations."""
from pathlib import Path
import hashlib
import json
import sys
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_normalizers import normalize


def run(raw):
    return normalize(raw, {'sourceId': 'stb-service', 'receivedAt': '2026-10-19T23:45:00Z',
                          'url': 'https://opendata.stb.gov/test',
                          'artifactDigest': 'sha256:' + hashlib.sha256(raw).hexdigest()})


def source():
    return json.loads((ROOT / 'fixtures/recorded-source/stb-service.raw').read_bytes())


def test_genuine_stb_response_has_no_midnight_publication_route_or_zero_missingness():
    raw = (ROOT / 'fixtures/recorded-source/stb-service.raw').read_bytes()
    rows = run(raw)
    assert len(rows) == 3
    assert all(r['identity']['providerKey'] == 'CN' for r in rows)
    for row in rows:
        assert row['publisherPublishedAt'] is None and row['eventAt'] is None
        assert row['availableAt'] is None and row['admittedAt'] is None
        assert row['routeNodes'] == [] and row['modes'] == ['rail-context']
        assert row['reportedPeriod']['timezone'] is None
        assert row['effectiveFrom'] is None and not row['canonicalAdmission']
        assert row['pagination']['hasMore'] and not row['unitQualified']
        s = row['support'][0]
        assert raw[s['byteStart']:s['byteEnd']].decode() == s['exactText']


@pytest.mark.parametrize('value', [None, '', 'nan', 'N/A', 'null'])
def test_missing_markers_remain_missing_even_when_analytics_contains_zero(value):
    d = source(); d['results'][0]['fact_value'] = value; d['results'][0]['fact_value_analytics'] = 0
    row = run(json.dumps(d).encode())[0]
    assert row['value'] is None and row['missing'] and row['analyticsAgrees'] is None


def test_exact_source_decimal_is_not_replaced_by_rounded_analytics_or_scale():
    d = source(); p = d['results'][0]
    p.update(fact_value='12.123456789123456789', fact_value_analytics=12.12, measure_scale=1000)
    row = run(json.dumps(d).encode())[0]
    assert row['value'] == '12.123456789123456789'
    assert row['sourceMeasureScale'] == '1000' and row['analyticsAgrees'] is False
    assert not row['unitQualified']


@pytest.mark.parametrize('field,value,reason', [
    ('measure_confidentiality', 'Confidential', 'scope'),
    ('report_regulation', 'other', 'scope'),
    ('report_period_end_date', '1900-01-01', 'interval'),
    ('report_period_start_date', '2026-10-01T00:00:00Z', 'date'),
    ('measure_scale', True, 'scale'), ('measure_scale', 1.5, 'scale'),
    ('fact_value', True, 'original-value'), ('fact_value', '-1', 'negative'),
    ('fact_value', 'Infinity', 'unrecognized'), ('fact_value', '1,000', 'unrecognized'),
    ('fact_value_analytics', '0', 'analytics-value'),
])
def test_unqualified_schema_and_numeric_mutations_refuse(field, value, reason):
    d = source(); d['results'][0][field] = value
    with pytest.raises(ValueError, match=reason):
        run(json.dumps(d).encode())


def test_duplicate_pages_counts_schema_and_bounds_never_become_empty_success():
    d = source(); d['results'].append(d['results'][0])
    with pytest.raises(ValueError, match='duplicate'): run(json.dumps(d).encode())
    for mutate in [lambda d: d.update(total_count=True), lambda d: d.update(results=[]),
                   lambda d: d.update(total_count=1), lambda d: d.update(results=d['results'] * 6)]:
        d = source(); mutate(d)
        with pytest.raises(ValueError): run(json.dumps(d).encode())
    with pytest.raises(ValueError, match='byte-budget'): run(b' ' * 32769)
    with pytest.raises(ValueError, match='duplicate-source-json-key'):
        run(b'{"total_count":1,"total_count":2,"results":[]}')
