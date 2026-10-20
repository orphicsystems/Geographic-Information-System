from pathlib import Path
import hashlib
import json
import sys
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_normalizers import normalize


def raw(): return (ROOT / 'fixtures/recorded-source/echo-facilities.raw').read_bytes()
def run(data):
    return normalize(data, {'sourceId': 'echo-facilities', 'receivedAt': '2026-10-19T23:55:00Z',
                           'url': 'https://echodata.epa.gov/echo/echo_rest_services.get_facility_info',
                           'artifactDigest': 'sha256:' + hashlib.sha256(data).hexdigest()})


def test_genuine_facility_reports_preserve_registry_ids_without_identity_or_capability_promotion():
    data = raw(); rows = run(data)
    assert len(rows) == 48 and all(r['identity']['namespace'] == 'epa:frs-registry' for r in rows)
    assert len({r['identity']['providerKey'] for r in rows}) == 48
    assert rows[0]['identity']['providerKey'] == '110055526417'
    for r in rows:
        assert r['legalEntityRef'] is None and r['ownershipRef'] is None and r['capability'] is None
        assert r['latitude'] is None and r['horizontalCrs'] is None
        assert r['publisherPublishedAt'] is None and r['eventAt'] is None and not r['canonicalAdmission']
        s = r['support'][0]; fragment = data[s['byteStart']:s['byteEnd']]
        assert fragment.decode() == s['exactText']
        assert json.loads(fragment)['RegistryID'] == r['identity']['providerKey']


def test_unicode_offsets_and_transient_query_identity_do_not_change_facility_identity():
    d = json.loads(raw()); d['Results']['QueryID'] = '999'; d['Results']['Facilities'][0]['FacName'] = 'Équipement polymère'
    data = json.dumps(d, ensure_ascii=False).encode(); row = run(data)[1]
    assert row['sourceQueryId'] == '999'
    anchor = row['support'][0]
    assert json.loads(data[anchor['byteStart']:anchor['byteEnd']])['RegistryID'] == row['identity']['providerKey']


@pytest.mark.parametrize('mutate,reason', [
    (lambda r: r.update(Message='Error'), 'unavailable'),
    (lambda r: r.update(BadSystemIDs='invalid'), 'unavailable'),
    (lambda r: r.update(QueryRows='1'), 'coverage'),
    (lambda r: r.update(QueryRows=True), 'count'),
    (lambda r: r.update(Facilities=[]), 'coverage'),
    (lambda r: r.update(Facilities=r['Facilities'] * 2), 'budget'),
    (lambda r: r['QueryParameters'].pop(), 'query-scope'),
    (lambda r: r['QueryParameters'].append(r['QueryParameters'][0]), 'query-scope'),
    (lambda r: r['QueryParameters'][0].update(QV=[]), 'query-parameters'),
    (lambda r: r['Facilities'][0].update(RegistryID='invalid'), 'identity'),
    (lambda r: r['Facilities'][0].update(FacState='ON'), 'scope'),
    (lambda r: r['Facilities'][0].update(FacNAICSCodes=123), 'source-text'),
])
def test_failed_changed_or_overbroad_source_responses_refuse(mutate, reason):
    d = json.loads(raw()); mutate(d['Results'])
    with pytest.raises(ValueError, match=reason): run(json.dumps(d).encode())


def test_duplicate_facility_identity_and_source_keys_never_silently_win():
    d = json.loads(raw()); d['Results']['Facilities'][1]['RegistryID'] = d['Results']['Facilities'][0]['RegistryID']
    with pytest.raises(ValueError, match='identity-conflict'): run(json.dumps(d).encode())
    with pytest.raises(ValueError, match='duplicate-source-json-key'): run(b'{"Results":{},"Results":{}}')
    with pytest.raises(ValueError, match='byte-budget'): run(b' ' * 262145)
