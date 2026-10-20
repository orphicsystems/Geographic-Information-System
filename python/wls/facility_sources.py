"""ECHO facility-report candidates; a registry hit never proves capability."""
import json
import re


def echo_facilities(raw, capture):
    from .source_normalizers import _json, base, support
    if len(raw) > 262144:
        raise ValueError('echo-source-byte-budget')
    document = _json(raw)
    if type(document) is not dict or set(document) != {'Results'} or type(document['Results']) is not dict:
        raise ValueError('echo-response-profile')
    result = document['Results']
    if result.get('Message') != 'Success' or result.get('BadSystemIDs') is not None:
        raise ValueError('echo-source-unavailable')
    parameters = result.get('QueryParameters')
    if type(parameters) is not list or any(type(p) is not dict or set(p) != {'QP', 'QV'}
            or type(p['QP']) is not str or type(p['QV']) is not str for p in parameters):
        raise ValueError('echo-query-parameters')
    pairs = [(p['QP'], p['QV']) for p in parameters]
    if len(pairs) != 3 or set(pairs) != {('output', 'JSON'), ('p_fn', 'BASF'), ('p_st', 'MI')}:
        raise ValueError('echo-unqualified-query-scope')
    count, query = result.get('QueryRows'), result.get('QueryID')
    if any(type(v) is not str or not re.fullmatch(r'[0-9]{1,12}', v) for v in (count, query)):
        raise ValueError('echo-query-count-or-id')
    facilities = result.get('Facilities')
    if type(facilities) is not list or not 1 <= len(facilities) <= 64 or int(count) < len(facilities):
        raise ValueError('echo-facility-budget-or-coverage')
    # Full strict parsing above rejects duplicates. The inspected response has
    # exactly one Facilities array. Decode only to locate original byte spans;
    # decoded numeric values here are never used as candidate data.
    text = raw.decode('utf-8')
    matches = list(re.finditer(r'"Facilities"\s*:\s*\[', text))
    if len(matches) != 1:
        raise ValueError('echo-facility-locator-ambiguity')
    position = matches[0].end(); spans = []; decoder = json.JSONDecoder()
    for _ in facilities:
        while position < len(text) and text[position] in ' \r\n\t': position += 1
        start = position
        _, position = decoder.raw_decode(text, position)
        spans.append((len(text[:start].encode('utf-8')), len(text[:position].encode('utf-8'))))
        while position < len(text) and text[position] in ' \r\n\t': position += 1
        if position < len(text) and text[position] == ',': position += 1
    rows, seen = [], set()
    for i, (p, (start, end)) in enumerate(zip(facilities, spans, strict=True)):
        if type(p) is not dict:
            raise ValueError('echo-facility-shape')
        identity = p.get('RegistryID')
        if type(identity) is not str or not re.fullmatch(r'[0-9]{12}', identity) or identity in seen:
            raise ValueError('echo-registry-identity-conflict')
        seen.add(identity)
        if p.get('FacState') != 'MI' or type(p.get('FacName')) is not str or not p['FacName'].strip():
            raise ValueError('echo-facility-scope')
        if end - start > 16384:
            raise ValueError('echo-facility-row-byte-budget')
        source = {k: p.get(k) for k in ('FacName', 'FacStreet', 'FacCity', 'FacState', 'FacZip',
                  'FacCounty', 'FacSICCodes', 'FacNAICSCodes', 'TRIIDs', 'FacAccuracyMeters')}
        if any(v is not None and (type(v) is not str or len(v) > 2048) for v in source.values()):
            raise ValueError('echo-facility-source-text')
        row = base(raw, capture, i)
        row.update(product='materials', kind='environmental-facility-report',
                   identity={'namespace': 'epa:frs-registry', 'providerKey': identity,
                             'resolution': 'provider-identified-facility'},
                   facilityName=p['FacName'], sourceFields=source,
                   sourceQueryId=query, sourceQueryIdRole='transient-query-not-a-facility-or-capture-id',
                   legalEntityRef=None, ownershipRef=None, materialRef=None, capability=None,
                   latitude=None, longitude=None, horizontalCrs=None, verticalDatum=None,
                   pagination={'reportedQueryRows': count, 'returnedCount': len(facilities),
                               'hasMore': int(count) > len(facilities),
                               'coverage': 'accepted-name-state-query-only'},
                   support=[support(raw, start, end, pointer='/Results/Facilities/' + str(i))],
                   summary=p['FacName'] + ' / EPA FRS ' + identity + ' / ' + (p.get('FacCity') or 'city unknown'),
                   limitations=['EPA registry identity and reported address are not an adjudicated legal-entity or ownership link.',
                                'A name-filter hit, NAICS/SIC or environmental record does not prove polymer grade, production capacity, current operation or inventory.',
                                'Query ID is transient; receipt does not establish publication, observation or source-vintage time.',
                                'Coordinates, datum, code editions, source rights and independent facility mapping remain unqualified.'])
        rows.append(row)
    return rows
