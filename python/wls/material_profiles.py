"""Versioned material scope. A profile is not a grade and not supplier stock."""
from dataclasses import dataclass
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[2]
PATH = ROOT / 'contracts' / 'materials' / 'product-profiles.v1.json'
GRADE_OR_STOCK = 'An HS heading or subheading is not proof of a resin grade or of supplier stock.'
_QUERY = ('period', 'reporterCode', 'cmdCode', 'flowCode', 'partnerCode', 'partner2Code', 'customsCode', 'motCode', 'maxRecords')


@dataclass(frozen=True)
class PreviewEndpoint:
    url: str
    product: str
    media: str = 'application/json'


def load_profiles():
    document = json.loads(PATH.read_text())
    if document.get('schema') != 'wls.material-product-profiles.v1':
        raise ValueError('material-profile-schema')
    if document.get('profileVersion') != '2026-10-20.1':
        raise ValueError('material-profile-version')
    if document.get('gradeOrStockClaimPermitted') is not False:
        raise ValueError('grade-or-stock-claim-refused')
    if document.get('gradeOrStockProhibition') != GRADE_OR_STOCK:
        raise ValueError('grade-or-stock-prohibition')
    pilot = document['profiles'][document['activePilotProfileId']]
    if pilot['id'] != 'tradewind-polyethylene' or pilot['concordance'] != 'UNVERIFIED':
        raise ValueError('material-profile-pilot')
    h4 = {item['cmdCode'] for item in pilot['editions']['H4']['codes']}
    if '390140' in h4 or not {'3901', '390110', '390120', '390130', '390190'} <= h4:
        raise ValueError('material-profile-edition')
    return document


def profile_for_source(source_id):
    document = load_profiles()
    try:
        profile_id = document['sourceBindings'][source_id]
    except KeyError:
        raise ValueError('unreviewed-trade-scope') from None
    profile = document['profiles'][profile_id]
    if profile.get('gradeOrStockClaimPermitted') is not False:
        raise ValueError('grade-or-stock-claim-refused')
    return document, profile


def _member(profile, edition, cmd_code):
    try:
        codes = profile['editions'][edition]['codes']
    except KeyError:
        raise ValueError('unreviewed-trade-scope') from None
    found = [item for item in codes if item['cmdCode'] == cmd_code]
    if len(found) != 1:
        raise ValueError('unreviewed-trade-scope')
    return found[0]


def _period(profile, period):
    if 'fetchPeriods' in profile:
        if period not in profile['fetchPeriods']:
            raise ValueError('unreviewed-trade-period')
        return
    if not re.fullmatch(profile['periodPattern'], period):
        raise ValueError('unreviewed-trade-period')


def build_comtrade_preview_endpoint(profile_id, *, edition, cmd_code, period, partner_code):
    document = load_profiles()
    try:
        profile = document['profiles'][profile_id]
    except KeyError:
        raise ValueError('unreviewed-trade-scope') from None
    _member(profile, edition, str(cmd_code))
    _period(profile, str(period))
    if str(partner_code) not in profile['partners']['admittedCodes']:
        raise ValueError('unreviewed-trade-partner')
    preview = document['comtradePreview']
    params = {
        'period': str(period), 'reporterCode': profile['reporterCode'], 'cmdCode': str(cmd_code),
        'flowCode': profile['flowCode'], 'partnerCode': str(partner_code),
        'partner2Code': preview['partner2Code'], 'customsCode': preview['customsCode'],
        'motCode': preview['motCode'], 'maxRecords': preview['maxRecords']}
    return PreviewEndpoint(preview['baseUrl'] + '?' + '&'.join(f'{key}={params[key]}' for key in _QUERY), 'materials')


def historical_comtrade_preview_url():
    document = load_profiles()
    retained = document['profiles']['polypropylene-historical']['retainedPreview']
    return build_comtrade_preview_endpoint(
        'polypropylene-historical', edition=retained['edition'], cmd_code=retained['cmdCode'],
        period=retained['period'], partner_code=retained['partnerCode']).url
