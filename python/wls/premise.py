"""Charter-bound investigation. Not a release and not a source capture."""
from .material_profiles import load_profiles
from .products import corridor, exposure, procurement

ROUTE = ('Detroit, Michigan', 'Windsor, Ontario', 'Highway 401', 'Brampton, Ontario')
NOT_ESTABLISHED = (
    'resin grade',
    'supplier stock',
    'border clearance',
    'dispatch recommendation',
    'win probability',
)

def _codes(profile):
    return {(edition, item['cmdCode']) for edition, block in profile['editions'].items() for item in block['codes']}

def _materials(profile, records, cutoff):
    if any(row.get('cmdCode') == '390210' or str(row.get('materialId', '')).startswith('polypropylene') for row in records):
        raise ValueError('premise-historical-not-relabeled')
    admitted = _codes(profile)
    selected = []
    aggregate = []
    for row in records:
        if row.get('productProfileId') != profile['id'] or row.get('gradeOrStockClaim'):
            raise ValueError('grade-or-stock-claim-refused' if row.get('gradeOrStockClaim') else 'premise-profile')
        key = (row.get('edition'), row.get('cmdCode'))
        if key not in admitted or row.get('unit') != profile['units']['primaryValue']['unit']:
            raise ValueError('premise-classification' if key not in admitted else 'premise-unit')
        if row.get('partnerCode') not in profile['partners']['admittedCodes']:
            raise ValueError('premise-partner-unqualified')
        if row.get('reporterCode') != profile['reporterCode'] or row.get('flowCode') != profile['flowCode']:
            raise ValueError('premise-reporter-or-flow')
        if row.get('partnerCode') == profile['partners']['worldAggregateCode'] or row.get('region') in ('0', 'world'):
            aggregate.append(row['id'])
            continue
        selected.append({**row, 'material': 'polyethylene', 'classification': row['edition'] + ':' + row['cmdCode']})
    groups = {}
    for row in selected:
        groups.setdefault((row['classification'], row['period']), []).append(row)
    exposures = [exposure(rows, cutoff, material='polyethylene', classification=classification, period=period, unit='USD')
                 for (classification, period), rows in sorted(groups.items())]
    return {'schema': 'wls.premise-materials.v1', 'profileId': profile['id'], 'observedTotal': None if not exposures else exposures[0]['observedTotal'],
            'exposures': exposures, 'worldAggregateRefs': aggregate, 'worldAggregateIsConcentrationDenominator': False,
            'gradeOrStockClaimPermitted': False}

def _corridor(records, cutoff, dispatch_at):
    if any('dispatchRecommendation' in row or row.get('clearanceEstablished') for row in records):
        raise ValueError('premise-dispatch-refused')
    result = corridor(records, cutoff, route_nodes=list(ROUTE), direction='northbound', mode='road', dispatch_at=dispatch_at)
    return {**result, 'route': list(ROUTE), 'dispatchRecommendation': None, 'clearanceEstablished': False,
            'limitations': result['limitations'] + ['Seaway and rail context are not restrictions on the selected road movement.']}

def _procurement(records, cutoff, capabilities):
    if any('winProbability' in row for row in records):
        raise ValueError('premise-win-probability-refused')
    result = procurement(records, cutoff, capabilities=list(capabilities))
    return {**result, 'winProbability': None}

def investigate(cutoff, *, materials=(), corridor_records=(), procurement_records=(), capabilities=(), dispatch_at=None):
    document = load_profiles()
    profile = document['profiles'][document['activePilotProfileId']]
    if profile['id'] != 'tradewind-polyethylene':
        raise ValueError('premise-pilot')
    return {'schema': 'wls.premise-investigation.v1', 'pilot': 'TRADEWIND', 'profileId': profile['id'],
            'profileVersion': document['profileVersion'], 'release': 'no-go',
            'products': {'materials': _materials(profile, list(materials), cutoff),
                         'corridor': _corridor(list(corridor_records), cutoff, dispatch_at or cutoff),
                         'procurement': _procurement(list(procurement_records), cutoff, capabilities)},
            'notEstablished': list(NOT_ESTABLISHED)}
