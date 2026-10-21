import sys
from pathlib import Path
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
from wls.premise import investigate

CUTOFF = '2026-10-18T12:00:00Z'

def test_empty_premise_does_not_invent_trade_clearance_or_a_win():
    packet = investigate(CUTOFF)
    assert packet['schema'] == 'wls.premise-investigation.v1'
    assert packet['profileId'] == 'tradewind-polyethylene'
    assert packet['release'] == 'no-go'
    assert packet['products']['materials']['observedTotal'] is None
    assert packet['products']['corridor']['dispatchRecommendation'] is None
    assert packet['products']['corridor']['clearanceEstablished'] is False
    assert packet['products']['procurement']['winProbability'] is None
    assert 'resin grade' in packet['notEstablished']

def test_historical_polypropylene_cannot_enter_the_polyethylene_pilot():
    row = {'id': 'pp', 'availableAt': CUTOFF, 'productProfileId': 'tradewind-polyethylene',
           'edition': 'H6', 'cmdCode': '390210', 'period': '2024', 'unit': 'USD', 'region': 'CA', 'value': '1'}
    with pytest.raises(ValueError, match='premise-historical-not-relabeled'):
        investigate(CUTOFF, materials=[row])

def test_grade_claim_dispatch_and_win_probability_stay_refused():
    grade = {'id': 'g', 'availableAt': CUTOFF, 'productProfileId': 'tradewind-polyethylene',
             'edition': 'H6', 'cmdCode': '390110', 'period': '2024', 'unit': 'USD', 'region': 'CA',
             'value': '2', 'gradeOrStockClaim': True}
    with pytest.raises(ValueError, match='grade-or-stock-claim-refused'):
        investigate(CUTOFF, materials=[grade])
    with pytest.raises(ValueError, match='premise-dispatch-refused'):
        investigate(CUTOFF, corridor_records=[{'id': 'c', 'availableAt': CUTOFF, 'routeNodes': ['Windsor, Ontario'],
                                               'direction': 'northbound', 'modes': ['road'], 'dispatchRecommendation': 'send'}])
    with pytest.raises(ValueError, match='premise-win-probability-refused'):
        investigate(CUTOFF, procurement_records=[{'id': 'p', 'availableAt': CUTOFF, 'winProbability': 0.4}])

def test_world_aggregate_is_not_a_polyethylene_concentration():
    common = dict(availableAt=CUTOFF, productProfileId='tradewind-polyethylene', edition='H6', cmdCode='390110', period='2024', unit='USD', reporterCode='124', flowCode='M')
    world = {'id': 'world', 'partnerCode': '0', 'region': 'world', 'value': '9', **common}
    materials = investigate(CUTOFF, materials=[world])['products']['materials']
    assert materials['worldAggregateRefs'] == ['world']
    assert materials['worldAggregateIsConcentrationDenominator'] is False
    assert materials['observedTotal'] is None
    with pytest.raises(ValueError, match='premise-partner-unqualified'):
        investigate(CUTOFF, materials=[{**world, 'partnerCode': '842'}])
    for field, value in [('reporterCode', '842'), ('flowCode', 'X')]:
        with pytest.raises(ValueError, match='premise-reporter-or-flow'):
            investigate(CUTOFF, materials=[{**world, field: value}])
