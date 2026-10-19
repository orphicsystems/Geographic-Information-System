from pathlib import Path
import copy
import hashlib
import json
import sys
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.source_normalizers import normalize,cbsa,comtrade
from wls.source_transport import capture

def receipt(raw,source):return {'sourceId':source,'receivedAt':'2026-10-19T01:07:33.676Z','url':'https://example.invalid/test-fixture','artifactDigest':'sha256:'+hashlib.sha256(raw).hexdigest()}

def test_retained_genuine_eccc_bytes_keep_missing_publication_and_datum():
    raw=(ROOT/'fixtures/recorded-source/eccc-water.json').read_bytes();rows=normalize(raw,receipt(raw,'eccc-water'))
    assert len(rows)==3
    assert all(r['publisherPublishedAt'] is None and r['availableAt'] is None and not r['canonicalAdmission'] for r in rows)
    assert all(r['verticalDatum'] is None and r['modes']==['context'] for r in rows)
    for row in rows:
        s=row['support'][0];assert raw[s['byteStart']:s['byteEnd']].decode()==s['exactText']
    changed=raw.replace(b'FeatureCollection',b'forgedCollection')
    with pytest.raises(ValueError):normalize(changed,receipt(raw,'eccc-water'))

def test_cbsa_unicode_byte_offsets_and_no_delay_is_reported_text():
    raw='é<meta name="dcterms.modified" content="2026-10-18T20:00:00-04:00"><tr><th><b>Ambassador Bridge</b></th><td>1 minute</td><td>No Delay</td><td><time datetime="2026-10-18T19:00:00-04:00">time</time></td></tr>'.encode()
    row=cbsa(raw,receipt(raw,'cbsa-waits'))[0];s=row['support'][0]
    assert raw[s['byteStart']:s['byteEnd']].startswith(b'<tr>')
    assert row['commercialWait']=='No Delay' and 'value' not in row
    assert row['publisherPublishedAt']!=row['receivedAt']

def test_trade_exact_decimals_and_world_total_exclusion():
    raw=b'{"data":[{"flowCode":"M","reporterCode":124,"primaryValue":123456789.123456789,"classificationCode":"H6","cmdCode":"390210","period":"2024","freqCode":"A","partnerCode":0,"netWgt":null}]}'
    row=comtrade(raw,receipt(raw,'comtrade-preview'))[0]
    assert row['value']=='123456789.123456789' and row['region'] is None
    assert row['classification']=='H6:390210' and row['period']=='2024' and row['unit']=='USD'

def test_unknown_source_and_failed_fetch_do_not_create_empty_success():
    with pytest.raises(ValueError):capture('https://localhost/admin')
    class Opener:
        def open(self,*a,**kw):raise TimeoutError('secret-proxy-url-must-not-leak')
    manifest,raw=capture('eccc-water',opener=Opener())
    assert manifest['status']=='failed' and raw is None and 'secret' not in json.dumps(manifest)

def test_genuine_ted_original_language_award_is_not_open_opportunity():
    raw=(ROOT/'fixtures/recorded-source/ted-notice.raw').read_bytes();row=normalize(raw,receipt(raw,'ted-notice'))[0]
    assert row['originalLanguage']=='LIT' and row['lotId']=='LOT-0001' and row['status']=='awarded'
    assert row['publisherPublishedAt'] is None and row['issuedAt']=='2026-09-30T09:37:00+03:00'
    assert row['specification']=='LABORATORINIAI REIKMENYS IŠ PLASTIKO-1'
    assert row['deadline'] is None and row['capabilities']==['polymers']
    with pytest.raises(ValueError,match='xml-entities'):
        normalize(b'<!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]>'+raw,receipt(raw,'ted-notice'))


def test_weather_receipt_is_not_vintage_and_qa_is_not_uncertainty():
    raw=(ROOT/'fixtures/recorded-source/eccc-weather.raw').read_bytes();rows=normalize(raw,receipt(raw,'eccc-weather'))
    assert len(rows)==3
    assert rows[0]['eventAt']=='2026-09-20T04:47:00.000Z' and rows[0]['forecast'] is False
    assert rows[0]['measurements']['air_temp']['value']=='14.8'
    assert rows[0]['sourceThirdOrdinate']=='181.912' and rows[0]['verticalDatum'] is None
    assert rows[0]['measurements']['air_temp']['sourceQualityCode']=='100'
    assert rows[0]['routeNodes']==[] and rows[0]['modes']==['context']


def test_ontario_documentation_sample_preserves_directions_recurrence_and_planned_end():
    raw=(ROOT/'fixtures/source-schema/ontario511-events.documentation-sample.json').read_bytes()
    rows=normalize(raw,receipt(raw,'ontario511-events'));assert len(rows)==2
    r=rows[0];assert r['roadway']=='HWY 401' and r['sourceDirection']=='Eastbound'
    assert r['plannedEndAt'] is not None and r['effectiveTo'] is None and r['effectiveEndKind']=='unknown'
    assert r['routeNodes']==[] and r['reportedFullClosure'] is False
    assert r['restrictions']['Weight']['value'] is None
    assert not r['canonicalAdmission']
    bad=json.loads(raw);bad[0]['DirectionOfTravel']='inbound-canada';changed=json.dumps(bad).encode()
    with pytest.raises(ValueError,match='direction'):normalize(changed,receipt(changed,'ontario511-events'))


def test_statcan_exact_value_keeps_scalar_and_unqualified_classification_separate():
    raw=(ROOT/'fixtures/recorded-source/statcan-series.raw').read_bytes();rows=normalize(raw,receipt(raw,'statcan-series'))
    assert len(rows)==2 and rows[1]['value']=='2709119.0'
    assert rows[1]['scalarFactorCode']=='3' and rows[1]['decimals']=='0'
    assert not rows[1]['unitQualified'] and rows[1]['publisherPublishedAt'] is None
    assert rows[1]['region'] is None and 'polypropylene' not in rows[1]['material']
    bad=json.loads(raw);bad[0]['object']['coordinate']='1.1.1';changed=json.dumps(bad).encode()
    with pytest.raises(ValueError):normalize(changed,receipt(changed,'statcan-series'))
