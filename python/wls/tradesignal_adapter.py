"""TradeSignal feed admission. Not Ledger admission and not a transmission.

External corridor, hub, border-site and parcel layers attach by NS-ID or a
normalised CBSA/CBP office code. Geometries are refused so this path cannot
exceed the existing 16-point / 16-feature spatial caps in
adapters/framemapper/scenes-core.ts and python/wls/retained_spatial.py.
"""
import re
from .codec import digest
from .validate import instant

ADAPTER = 'wls-tradesignal-adapter.v1'
SCHEMA_OBSERVATION = 'wls.tradesignal-observation.v1'
SCHEMA_JOIN = 'wls.tradesignal-asset-join.v1'
SCHEMA_FEED = 'wls.tradesignal-feed.v1'
SPATIAL_POINT_LIMIT = 16
EVIDENCE_TAGS = ('VERIFIED', 'INFERRED', 'ASSUMED', 'DERIVED')
ASSET_CLASSES = ('corridor', 'hub', 'border-site', 'windsor-parcel', 'lane-observation')
JOIN_CLASSES = ('corridor', 'hub', 'border-site', 'windsor-parcel')
AGENCIES = ('CBSA', 'CBP')
FLAG_FIELDS = (
    ('unusualPrice', 'unusual-price'),
    ('unusualVolume', 'unusual-volume'),
    ('unusualRouting', 'unusual-routing'),
)
# Chairman-stated layer sizes from the 2026-10-21 directive. Not a census.
# An earlier status used 27 hubs and 29 corridors; those figures are not applied.
SUPPLIED_TARGETS = {'corridor': 28, 'hub': 23, 'border-site': 10552, 'windsor-parcel': None}
OBSERVATION_FIELDS = (
    'schema', 'recordId', 'evidenceTag', 'sourceRef', 'sourceDigest', 'assetClass',
    'nsId', 'agency', 'officeCode', 'period', 'unusualPrice', 'unusualVolume',
    'unusualRouting', 'reproduceRef',
)
JOIN_FIELDS = ('schema', 'assetClass', 'rows')
JOIN_ROW_FIELDS = (
    'externalId', 'nsId', 'agency', 'officeCode', 'evidenceTag', 'sourceRef', 'sourceDigest',
)
REPRODUCE_FIELDS = ('scriptId', 'inputDigests')
FEED_FIELDS = (
    'schema', 'adapter', 'period', 'generatedAt', 'distribution', 'externalDelivery',
    'canonicalAdmission', 'baseline', 'riskScoreIncluded', 'spatialAttachment',
    'spatialPointLimit', 'suppliedTargets', 'admittedCounts', 'lanes', 'inputDigest',
    'joinDigest', 'limitations', 'feedDigest',
)
LIMITATIONS = [
    'Feed admission is not Ledger admission, source truth, or a release permit.',
    'Distribution is internal-only. This module does not transmit the feed.',
    'Asset attachment is by NS-ID or normalised office code. Geometries are refused so the 16-point spatial cap is not used as a feature store.',
    'Flags are copied from explicit source booleans. No risk score is computed or exported. Observation count is the baseline.',
    'Evidence tags are not upgraded.',
    'Supplied layer targets are chairman-stated sizes, not a measured census.',
]
_DIGEST = re.compile(r'sha256:[0-9a-f]{64}')
_PERIOD = re.compile(r'\d{4}-(0[1-9]|1[0-2])')
_NS_ID = re.compile(r'NS-[A-Z0-9](?:[A-Z0-9-]{0,62}[A-Z0-9])?')
_OFFICE = re.compile(r'[A-Z0-9]{2,8}')
_TOKEN = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}')
_EMAIL = re.compile(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', re.I)
_PHONE = re.compile(r'(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b')
_PERSON_KEYS = {
    'person', 'personname', 'individual', 'individualname', 'contact', 'contactname',
    'email', 'emailaddress', 'phone', 'phonenumber', 'telephone', 'mobile', 'fax',
    'sin', 'ssn', 'passport', 'passportnumber', 'driverlicence', 'driverlicense',
    'dateofbirth', 'dob', 'firstname', 'lastname', 'givenname', 'surname', 'fullname',
    'personalidentifier', 'personid', 'contactid',
}
_SCORE_KEYS = {'riskscore', 'weightedscore', 'score', 'tradesignalscore'}
_GEOMETRY_KEYS = {'geometry', 'coordinates', 'geom', 'wkt', 'geojson'}


def _key(name):
    return re.sub(r'[^a-z0-9]', '', str(name).lower())


def _walk(value):
    if type(value) is dict:
        for key, item in value.items():
            yield key, item
            yield from _walk(item)
    elif type(value) is list:
        for item in value:
            yield from _walk(item)


def _reject_people_and_scores(value):
    for key, item in _walk(value):
        folded = _key(key)
        if folded in _PERSON_KEYS or folded.startswith('person') or folded.startswith('contact'):
            raise ValueError('individual-rejected')
        if folded in _SCORE_KEYS:
            raise ValueError('risk-score-not-exportable')
        if folded in _GEOMETRY_KEYS:
            raise ValueError('spatial-attachment-refused')
        if type(item) is str and _EMAIL.search(item):
            raise ValueError('individual-rejected')
        if type(item) is str and not item.startswith('sha256:') and _PHONE.search(item):
            raise ValueError('individual-rejected')


def _text(value, limit, code):
    if type(value) is not str or not value.strip() or len(value) > limit:
        raise ValueError(code)
    return value.strip()


def _digest_field(value):
    if type(value) is not str or not _DIGEST.fullmatch(value):
        raise ValueError('source-digest')
    return value


def normalise_office_code(value):
    if value is None:
        return None
    text = _text(value, 16, 'office-code').upper().replace(' ', '')
    if text.isdigit():
        if len(text) > 4:
            raise ValueError('office-code')
        text = text.zfill(4)
    if not _OFFICE.fullmatch(text):
        raise ValueError('office-code')
    return text


def normalise_ns_id(value):
    if value is None:
        return None
    text = _text(value, 80, 'ns-id').upper()
    if not _NS_ID.fullmatch(text):
        raise ValueError('ns-id')
    return text


def _lane_key(ns_id, agency, office_code):
    if ns_id:
        return ns_id
    if agency and office_code:
        return agency + ':' + office_code
    raise ValueError('asset-key-required')


def _evidence(value):
    if value not in EVIDENCE_TAGS:
        raise ValueError('evidence-tag')
    return value


def _reproduce(tag, value):
    if tag != 'DERIVED':
        if value is not None:
            raise ValueError('reproduce-ref')
        return None
    if type(value) is not dict or set(value) != set(REPRODUCE_FIELDS):
        raise ValueError('reproduce-ref')
    script = _text(value['scriptId'], 128, 'reproduce-ref')
    digests = value['inputDigests']
    if type(digests) is not list or not digests or any(not _DIGEST.fullmatch(item) for item in digests if type(item) is str) or any(type(item) is not str for item in digests):
        raise ValueError('reproduce-ref')
    return {'scriptId': script, 'inputDigests': list(digests)}


def _identity(ns_id, agency, office_code):
    ns_id = normalise_ns_id(ns_id)
    office_code = normalise_office_code(office_code)
    if agency is None:
        if office_code is not None:
            raise ValueError('agency')
    elif agency not in AGENCIES:
        raise ValueError('agency')
    elif office_code is None:
        raise ValueError('office-code')
    _lane_key(ns_id, agency, office_code)
    return ns_id, agency, office_code


def admit_observation(record):
    """Accept one feed record. Refuses people, scores, and geometries first."""
    if type(record) is not dict:
        raise ValueError('observation-fields')
    _reject_people_and_scores(record)
    if set(record) != set(OBSERVATION_FIELDS) or record.get('schema') != SCHEMA_OBSERVATION:
        raise ValueError('observation-fields')
    tag = _evidence(record['evidenceTag'])
    asset = record['assetClass']
    if asset not in ASSET_CLASSES:
        raise ValueError('asset-class')
    period = record['period']
    if type(period) is not str or not _PERIOD.fullmatch(period):
        raise ValueError('period')
    flags = []
    for name, _kind in FLAG_FIELDS:
        if type(record[name]) is not bool:
            raise ValueError('flag-boolean')
        flags.append(record[name])
    ns_id, agency, office_code = _identity(record['nsId'], record['agency'], record['officeCode'])
    admitted = {
        'schema': SCHEMA_OBSERVATION,
        'recordId': _text(record['recordId'], 256, 'record-id'),
        'evidenceTag': tag,
        'sourceRef': _text(record['sourceRef'], 512, 'source-ref'),
        'sourceDigest': _digest_field(record['sourceDigest']),
        'assetClass': asset,
        'nsId': ns_id,
        'agency': agency,
        'officeCode': office_code,
        'period': period,
        'unusualPrice': flags[0],
        'unusualVolume': flags[1],
        'unusualRouting': flags[2],
        'reproduceRef': _reproduce(tag, record['reproduceRef']),
        'canonicalAdmission': False,
    }
    if not _TOKEN.fullmatch(admitted['recordId']):
        raise ValueError('record-id')
    admitted['recordDigest'] = digest({k: v for k, v in admitted.items() if k != 'recordDigest'})
    return admitted


def admit_join_table(table):
    if type(table) is not dict or set(table) != set(JOIN_FIELDS) or table.get('schema') != SCHEMA_JOIN:
        raise ValueError('join-fields')
    asset = table['assetClass']
    if asset not in JOIN_CLASSES:
        raise ValueError('asset-class')
    rows = table['rows']
    if type(rows) is not list:
        raise ValueError('join-fields')
    admitted = []
    seen = set()
    for row in rows:
        if type(row) is not dict:
            raise ValueError('join-row')
        _reject_people_and_scores(row)
        if set(row) != set(JOIN_ROW_FIELDS):
            raise ValueError('join-row')
        ns_id, agency, office_code = _identity(row['nsId'], row['agency'], row['officeCode'])
        external = _text(row['externalId'], 128, 'external-id')
        if external in seen:
            raise ValueError('duplicate-external-id')
        seen.add(external)
        admitted.append({
            'externalId': external,
            'nsId': ns_id,
            'agency': agency,
            'officeCode': office_code,
            'evidenceTag': _evidence(row['evidenceTag']),
            'sourceRef': _text(row['sourceRef'], 512, 'source-ref'),
            'sourceDigest': _digest_field(row['sourceDigest']),
            'assetClass': asset,
            'canonicalAdmission': False,
        })
    return {
        'schema': SCHEMA_JOIN,
        'assetClass': asset,
        'rows': admitted,
        'rowCount': len(admitted),
        'spatialFeatureCount': 0,
        'canonicalAdmission': False,
    }


def spatial_feature_count(features):
    """Guard for a caller that still tries to push geometries at the spatial worker."""
    if type(features) is not list:
        raise ValueError('spatial-feature-limit')
    if len(features) > SPATIAL_POINT_LIMIT:
        raise ValueError('spatial-feature-limit')
    for feature in features:
        geometry = feature.get('geometry') if type(feature) is dict else feature
        count = _point_count(geometry)
        if count > SPATIAL_POINT_LIMIT:
            raise ValueError('spatial-point-limit')
    return len(features)


def _point_count(geometry):
    if type(geometry) is not dict:
        raise ValueError('spatial-point-limit')
    kind = geometry.get('type')
    coordinates = geometry.get('coordinates')
    if kind == 'Point':
        return 1
    if kind == 'LineString' and type(coordinates) is list:
        return len(coordinates)
    if kind == 'Polygon' and type(coordinates) is list and len(coordinates) == 1 and type(coordinates[0]) is list:
        return len(coordinates[0])
    raise ValueError('spatial-point-limit')


def monthly_export(observations, joins, *, period, generated_at):
    if type(period) is not str or not _PERIOD.fullmatch(period):
        raise ValueError('period')
    if instant(generated_at).tzinfo is None or 'T' not in generated_at:
        raise ValueError('generated-at')
    if type(observations) is not list or type(joins) is not list:
        raise ValueError('export-inputs')
    admitted = [admit_observation(row) for row in observations]
    if any(row['period'] != period for row in admitted):
        raise ValueError('period-mismatch')
    ids = [row['recordId'] for row in admitted]
    if len(ids) != len(set(ids)):
        raise ValueError('duplicate-record-id')
    admitted_joins = [admit_join_table(table) for table in joins]
    classes = [table['assetClass'] for table in admitted_joins]
    if len(classes) != len(set(classes)):
        raise ValueError('duplicate-join-class')
    counts = {name: 0 for name in JOIN_CLASSES}
    for table in admitted_joins:
        counts[table['assetClass']] = table['rowCount']
    lanes = {}
    for row in admitted:
        key = _lane_key(row['nsId'], row['agency'], row['officeCode'])
        lane = lanes.setdefault(key, {
            'laneId': key,
            'nsId': row['nsId'],
            'agency': row['agency'],
            'officeCode': row['officeCode'],
            'observationCount': 0,
            'flags': [],
            'sourceDigests': [],
        })
        lane['observationCount'] += 1
        lane['sourceDigests'].append(row['sourceDigest'])
        for name, kind in FLAG_FIELDS:
            if row[name]:
                lane['flags'].append({
                    'kind': kind,
                    'evidenceTag': row['evidenceTag'],
                    'sourceRecordId': row['recordId'],
                    'sourceDigest': row['sourceDigest'],
                    'recordDigest': row['recordDigest'],
                })
    lane_rows = []
    for lane in lanes.values():
        lane['sourceDigests'] = sorted(set(lane['sourceDigests']))
        lane['flags'] = sorted(lane['flags'], key=lambda item: (item['kind'], item['sourceRecordId']))
        lane_rows.append(lane)
    body = {
        'schema': SCHEMA_FEED,
        'adapter': ADAPTER,
        'period': period,
        'generatedAt': generated_at,
        'distribution': 'internal-only',
        'externalDelivery': False,
        'canonicalAdmission': False,
        'baseline': 'observation-count',
        'riskScoreIncluded': False,
        'spatialAttachment': 'asset-id-only',
        'spatialPointLimit': SPATIAL_POINT_LIMIT,
        'suppliedTargets': dict(SUPPLIED_TARGETS),
        'admittedCounts': counts,
        'lanes': sorted(lane_rows, key=lambda item: item['laneId']),
        'inputDigest': digest(admitted),
        'joinDigest': digest(admitted_joins),
        'limitations': list(LIMITATIONS),
    }
    if set(body) != set(FEED_FIELDS) - {'feedDigest'}:
        raise ValueError('feed-fields')
    body['feedDigest'] = digest(body)
    return body
