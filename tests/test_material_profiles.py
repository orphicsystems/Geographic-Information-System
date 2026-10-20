"""TRADEWIND material profiles. Historical polypropylene rows keep their meaning."""
from pathlib import Path
import json
import sys
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.material_profiles import (GRADE_OR_STOCK, build_comtrade_preview_endpoint,
    historical_comtrade_preview_url, load_profiles)
from wls.source_normalizers import comtrade, normalize
from wls.source_transport import ENDPOINTS, capture

PROFILES = ROOT / 'contracts/materials/product-profiles.v1.json'
CAPTURE = json.loads((ROOT / 'fixtures/recorded-source/comtrade-preview.capture.json').read_text())
RAW = (ROOT / 'fixtures/recorded-source/comtrade-preview.raw').read_bytes()


def receipt(raw, source):
    import hashlib
    return {'sourceId': source, 'receivedAt': '2026-10-19T01:07:33.676Z',
            'url': 'https://example.invalid/test-fixture',
            'artifactDigest': 'sha256:' + hashlib.sha256(raw).hexdigest()}


def trade(cmd, **overrides):
    row = {'flowCode': 'M', 'reporterCode': 124, 'primaryValue': 10, 'classificationCode': 'H6',
           'cmdCode': cmd, 'period': '2024', 'freqCode': 'A', 'partnerCode': 0, 'netWgt': None,
           'isAggregate': cmd == '3901', 'isReported': True}
    row.update(overrides)
    raw = json.dumps(row and {'data': [row]}).encode()
    return raw


def test_pilot_decision_is_the_chairman_not_an_audit_inference():
    document = load_profiles()
    decision = document['pilotDecision']
    assert decision['authority'] == 'Chairman, Notation Systems'
    assert decision['decidedOn'] == '2026-10-20'
    assert decision['pilot'] == 'TRADEWIND'
    assert decision['statement'] == 'The TRADEWIND pilot is polyethylene, HS 3901, for imports into Canada.'
    assert decision['basis'] == 'Chairman decision. Not an audit inference.'
    assert document['activePilotProfileId'] == 'tradewind-polyethylene'
    assert document['profileVersion'] == '2026-10-20.1'
    assert document['gradeOrStockClaimPermitted'] is False


def test_edition_maps_keep_390140_out_of_hs2012_and_leave_concordance_unverified():
    polyethylene = load_profiles()['profiles']['tradewind-polyethylene']
    editions = polyethylene['editions']
    assert set(editions) == {'H4', 'H5', 'H6'}
    assert editions['H4']['nomenclature'] == 'HS 2012'
    assert editions['H5']['nomenclature'] == 'HS 2017'
    assert editions['H6']['nomenclature'] == 'HS 2022'
    def codes(edition):
        return {item['cmdCode'] for item in editions[edition]['codes']}
    assert codes('H4') == {'3901', '390110', '390120', '390130', '390190'}
    assert codes('H5') == codes('H4') | {'390140'}
    assert codes('H6') == codes('H5')
    assert polyethylene['concordance'] == 'UNVERIFIED'
    assert polyethylene['reporterCode'] == '124'
    assert polyethylene['flowCode'] == 'M'
    assert polyethylene['partners']['admittedCodes'] == ['0']
    assert polyethylene['partners']['worldAggregateIsConcentrationDenominator'] is False
    assert polyethylene['frequencyCode'] == 'A'
    assert polyethylene['units']['primaryValue']['unit'] == 'USD'
    assert polyethylene['units']['netWeight']['unit'] == 'kg'
    assert polyethylene['units']['netWeight']['estimatedIsQualifiedMass'] is False


def test_historical_capture_stays_on_the_polypropylene_profile_and_url():
    document = load_profiles()
    assert document['sourceBindings']['comtrade-preview'] == 'polypropylene-historical'
    assert '390210' not in (ROOT / 'python/wls/source_transport.py').read_text()
    assert '390210' not in (ROOT / 'python/wls/source_normalizers.py').read_text()
    assert historical_comtrade_preview_url() == CAPTURE['url']
    assert ENDPOINTS['comtrade-preview'].url == CAPTURE['url']
    assert 'cmdCode=390210' in ENDPOINTS['comtrade-preview'].url
    assert 'cmdCode=3901&' not in ENDPOINTS['comtrade-preview'].url
    row = normalize(RAW, CAPTURE)[0]
    assert row['material'] == 'polypropylene-base-polymer'
    assert row['classification'] == 'H6:390210'
    assert row['period'] == '2024' and row['unit'] == 'USD' and row['value'] == '406850962.995'
    assert row['region'] is None and row['partnerCode'] == '0' and row['reporterCode'] == '124'
    assert row['summary'] == 'Canada imports, H6 390210, 2024: 406850962.995 USD'
    assert row['limitations'] == [
        'World total is not a regional breakdown or concentration denominator.',
        'HS base polymer is not reinforced-compound grade or supplier capability.',
        'Preview coverage and publisher publication time remain unqualified.']
    assert row['netWeight'] == {'value': '256573772.984', 'unit': 'kg', 'estimated': True}
    assert 'polyethylene' not in row['material'] and 'productProfileId' not in row
    polypropylene = document['profiles']['polypropylene-historical']
    assert polypropylene['role'] == 'historical-capture'
    assert polypropylene['gradeOrStockClaimPermitted'] is False


def test_historical_profile_still_accepts_a_partner_row_without_relabeling_it():
    raw = b'{"data":[{"flowCode":"M","reporterCode":124,"primaryValue":123456789.123456789,"classificationCode":"H6","cmdCode":"390210","period":"2024","freqCode":"A","partnerCode":1,"netWgt":null}]}'
    row = comtrade(raw, receipt(raw, 'comtrade-preview'))[0]
    assert row['material'] == 'polypropylene-base-polymer'
    assert row['classification'] == 'H6:390210' and row['value'] == '123456789.123456789'
    assert row['region'] == 'comtrade:partner:1'
    refused = trade('390110')
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        comtrade(refused, receipt(refused, 'comtrade-preview'))


def test_polyethylene_rows_state_classification_and_refuse_grade_or_stock_claims():
    raw = trade('390110')
    row = comtrade(raw, receipt(raw, 'comtrade-polyethylene'))[0]
    assert row['productProfileId'] == 'tradewind-polyethylene'
    assert row['productProfileVersion'] == '2026-10-20.1'
    assert row['material'] == 'tradewind:polyethylene:specific-gravity-below-0.94'
    assert row['materialRole'] == 'specific-gravity-band'
    assert row['gradeClaim'] is False and row['supplierStockClaim'] is False
    assert GRADE_OR_STOCK in row['limitations'] and GRADE_OR_STOCK in row['summary']
    assert row['region'] is None and row['unit'] == 'USD' and row['reporterCode'] == '124'
    heavy = comtrade(trade('390120'), receipt(trade('390120'), 'comtrade-polyethylene'))[0]
    assert heavy['material'] == 'tradewind:polyethylene:specific-gravity-at-least-0.94'
    assert heavy['gradeClaim'] is False
    eva = comtrade(trade('390130'), receipt(trade('390130'), 'comtrade-polyethylene'))[0]
    assert eva['material'] == 'tradewind:heading-3901:ethylene-vinyl-acetate-copolymer'
    assert 'polyethylene' not in eva['material'] and eva['gradeClaim'] is False
    other = comtrade(trade('390190'), receipt(trade('390190'), 'comtrade-polyethylene'))[0]
    assert other['materialRole'] == 'heading-member' and other['supplierStockClaim'] is False
    total = comtrade(trade('3901'), receipt(trade('3901'), 'comtrade-polyethylene'))[0]
    assert total['material'] == 'tradewind:heading-3901:aggregate'
    assert total['materialRole'] == 'heading-aggregate'
    assert 'polyethylene' not in total['material'] and total['gradeClaim'] is False and total['supplierStockClaim'] is False


def test_polyethylene_scope_limits_edition_partner_period_and_reporter():
    alpha = comtrade(trade('390140', classificationCode='H5'), receipt(trade('390140', classificationCode='H5'), 'comtrade-polyethylene'))[0]
    assert alpha['material'] == 'tradewind:heading-3901:ethylene-alpha-olefin-copolymer'
    assert alpha['classification'] == 'H5:390140'
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        comtrade(trade('390140', classificationCode='H4'), receipt(trade('390140', classificationCode='H4'), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        comtrade(trade('390210'), receipt(trade('390210'), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unreviewed-trade-partner'):
        comtrade(trade('390110', partnerCode=1), receipt(trade('390110', partnerCode=1), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unreviewed-trade-period'):
        comtrade(trade('390110', period='2024-01'), receipt(trade('390110', period='2024-01'), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        comtrade(trade('390110', reporterCode=842), receipt(trade('390110', reporterCode=842), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        comtrade(trade('390110', freqCode='M'), receipt(trade('390110', freqCode='M'), 'comtrade-polyethylene'))
    with pytest.raises(ValueError, match='unregistered-source'):
        capture('comtrade-polyethylene')


def test_preview_endpoint_is_built_from_the_selected_profile():
    endpoint = build_comtrade_preview_endpoint('tradewind-polyethylene', edition='H6', cmd_code='390110', period='2024', partner_code='0')
    assert endpoint.url.startswith('https://comtradeapi.un.org/public/v1/preview/C/A/HS?')
    assert 'reporterCode=124' in endpoint.url and 'flowCode=M' in endpoint.url
    assert 'cmdCode=390110' in endpoint.url and 'period=2024' in endpoint.url
    assert 'cmdCode=390210' not in endpoint.url
    assert endpoint.product == 'materials'
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        build_comtrade_preview_endpoint('tradewind-polyethylene', edition='H6', cmd_code='390210', period='2024', partner_code='0')
    with pytest.raises(ValueError, match='unreviewed-trade-scope'):
        build_comtrade_preview_endpoint('tradewind-polyethylene', edition='H4', cmd_code='390140', period='2024', partner_code='0')
    with pytest.raises(ValueError, match='unreviewed-trade-partner'):
        build_comtrade_preview_endpoint('tradewind-polyethylene', edition='H6', cmd_code='3901', period='2024', partner_code='156')
    with pytest.raises(ValueError, match='unreviewed-trade-period'):
        build_comtrade_preview_endpoint('polypropylene-historical', edition='H6', cmd_code='390210', period='2025', partner_code='0')


def test_profile_file_is_the_versioned_contract_the_loader_reads():
    document = json.loads(PROFILES.read_text())
    assert document['schema'] == 'wls.material-product-profiles.v1'
    assert load_profiles() == document
    assert GRADE_OR_STOCK in json.dumps(document)


def test_statcan_aggregate_is_not_polypropylene_polyethylene_grade_or_stock():
    raw = (ROOT / 'fixtures/recorded-source/statcan-series.raw').read_bytes()
    row = normalize(raw, receipt(raw, 'statcan-series'))[1]
    assert row['material'] == 'unmapped-chemical-plastic-rubber-aggregate'
    text = ' '.join(row['limitations'])
    assert 'not polypropylene' in text and 'not polyethylene' in text
    assert 'not a resin grade or supplier stock' in text
