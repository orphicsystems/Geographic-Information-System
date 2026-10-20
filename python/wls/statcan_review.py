"""Resolve the retained fixed StatCan coordinate for review, without qualification."""
from decimal import Decimal
import json

TABLE = '12100175'
COORDINATE = '7.1.6.1.0.0.0.0.0.0'


def _code(value, *, nullable=False):
    if nullable and value is None:
        return None
    if type(value) is Decimal and value == value.to_integral_value() and 0 <= value <= 10**12:
        return str(int(value))
    if type(value) is str and value.isascii() and value.isdecimal() and 1 <= len(value) <= 12:
        return value
    raise ValueError('statcan-metadata-code')


def _text(value, *, nullable=False, limit=4096):
    if nullable and value is None:
        return None
    if type(value) is not str or not value.strip() or len(value) > limit:
        raise ValueError('statcan-metadata-text')
    return value


def _spans(raw):
    """Locate validated JSON values structurally; offsets are UTF-8 bytes."""
    text = raw.decode('utf-8'); decoder = json.JSONDecoder(); spans = {}; offsets = [0]
    for char in text:
        offsets.append(offsets[-1] + len(char.encode('utf-8')))

    def skip(pos):
        while pos < len(text) and text[pos] in ' \t\r\n':
            pos += 1
        return pos

    def walk(pos, path, depth):
        if depth > 24 or len(spans) > 8192:
            raise ValueError('statcan-metadata-structure-budget')
        pos = skip(pos); start = pos
        if text[pos] in '[{':
            opening = text[pos]; closing = ']' if opening == '[' else '}'
            pos = skip(pos + 1); index = 0
            while text[pos] != closing:
                if opening == '{':
                    key, pos = decoder.raw_decode(text, pos)
                    pos = skip(pos)
                    if text[pos] != ':':
                        raise ValueError('statcan-metadata-json-structure')
                    pos += 1; segment = key.replace('~', '~0').replace('/', '~1')
                else:
                    segment = str(index)
                pos = skip(walk(pos, path + '/' + segment, depth + 1)); index += 1
                if text[pos] == closing:
                    break
                if text[pos] != ',':
                    raise ValueError('statcan-metadata-json-structure')
                pos = skip(pos + 1)
            pos += 1
        else:
            _, pos = decoder.raw_decode(text, pos)
        spans[path] = (offsets[start], offsets[pos])
        return pos

    if skip(walk(0, '', 0)) != len(text):
        raise ValueError('statcan-metadata-json-structure')
    return spans


def coordinate_review(series_raw, metadata_raw):
    from .source_normalizers import _json, support
    if any(type(raw) is not bytes or not 1 <= len(raw) <= 262144 for raw in (series_raw, metadata_raw)):
        raise ValueError('statcan-metadata-byte-budget')
    series, metadata = _json(series_raw), _json(metadata_raw)
    for document in (series, metadata):
        if (type(document) is not list or len(document) != 1 or type(document[0]) is not dict
                or document[0].get('status') != 'SUCCESS' or type(document[0].get('object')) is not dict
                or type(document[0]['object'].get('responseStatusCode')) is not Decimal
                or document[0]['object']['responseStatusCode'] != 0):
            raise ValueError('statcan-metadata-response-profile')
    series, metadata = series[0]['object'], metadata[0]['object']
    if (_code(series.get('productId')) != TABLE or _code(metadata.get('productId')) != TABLE
            or series.get('coordinate') != COORDINATE):
        raise ValueError('statcan-metadata-table-coordinate-binding')
    dimensions = metadata.get('dimension')
    if type(dimensions) is not list or len(dimensions) != 4:
        raise ValueError('statcan-metadata-dimension-profile')
    spans = _spans(metadata_raw)

    def locator(path):
        start, end = spans[path]
        return support(metadata_raw, start, end, pointer=path)

    selections = COORDINATE.split('.')[:4]; resolved = []; seen_positions = set(); dimension_members = {}
    for index, dimension in enumerate(dimensions):
        if type(dimension) is not dict:
            raise ValueError('statcan-metadata-dimension-profile')
        position = _code(dimension.get('dimensionPositionId'))
        if position not in ('1', '2', '3', '4') or position in seen_positions:
            raise ValueError('statcan-metadata-dimension-identity')
        seen_positions.add(position); members = dimension.get('member')
        if type(dimension.get('hasUom')) is not bool or type(members) is not list or not 1 <= len(members) <= 1024:
            raise ValueError('statcan-metadata-member-budget')
        ids = set(); selected = None
        for member_index, member in enumerate(members):
            if type(member) is not dict:
                raise ValueError('statcan-metadata-member-profile')
            identity = _code(member.get('memberId'))
            if identity == '0' or identity in ids:
                raise ValueError('statcan-metadata-member-identity')
            ids.add(identity)
            if identity == selections[int(position) - 1]:
                selected = (member, member_index)
        dimension_members[position] = ids
        if selected is None or _code(selected[0].get('terminated')) != '0':
            raise ValueError('statcan-metadata-selected-member-unavailable')
        member, member_index = selected
        unit = _code(member.get('memberUomCode'), nullable=True)
        if dimension['hasUom'] != (unit is not None):
            raise ValueError('statcan-metadata-unit-binding')
        prefix = '/0/object/dimension/' + str(index)
        resolved.append({'position': position, 'nameEn': _text(dimension.get('dimensionNameEn')),
                         'nameFr': _text(dimension.get('dimensionNameFr')), 'hasUom': dimension['hasUom'],
                         'memberId': selections[int(position) - 1],
                         'memberNameEn': _text(member.get('memberNameEn')),
                         'memberNameFr': _text(member.get('memberNameFr')),
                         'classificationCode': _text(member.get('classificationCode'), nullable=True),
                         'classificationTypeCode': _code(member.get('classificationTypeCode'), nullable=True),
                         'vintage': _code(member.get('vintage'), nullable=True),
                         'memberUomCode': unit, 'unitLabel': None,
                         'dimensionNameSupport': locator(prefix + '/dimensionNameEn'),
                         'memberSupport': locator(prefix + '/member/' + str(member_index))})
    resolved.sort(key=lambda item: int(item['position']))
    if [item['memberNameEn'] for item in resolved] != ['Ontario', 'Import',
            'Basic and industrial chemical, plastic and rubber products', 'All countries']:
        raise ValueError('statcan-metadata-fixed-coordinate-scope-conflict')
    footnotes = metadata.get('footnote')
    if type(footnotes) is not list or len(footnotes) > 128:
        raise ValueError('statcan-metadata-footnote-budget')
    notes = []; seen_notes = set()
    for index, note in enumerate(footnotes):
        if type(note) is not dict or type(note.get('link')) is not dict:
            raise ValueError('statcan-metadata-footnote-profile')
        link = note['link']; identity = _code(note.get('footnoteId'))
        position, member = _code(link.get('dimensionPositionId')), _code(link.get('memberId'))
        key = (identity, position, member)
        if (_code(link.get('footnoteId')) != identity or key in seen_notes
                or (position == '0' and member != '0')
                or (position != '0' and (position not in dimension_members
                    or (member != '0' and member not in dimension_members[position])))):
            raise ValueError('statcan-metadata-footnote-link')
        seen_notes.add(key)
        if position == '0' or member in ('0', selections[int(position) - 1]):
            notes.append({'footnoteId': identity, 'dimensionPositionId': position, 'memberId': member,
                          'textEn': _text(note.get('footnotesEn')), 'textFr': _text(note.get('footnotesFr')),
                          'support': locator('/0/object/footnote/' + str(index)),
                          'rendering': 'inert-source-text-no-link-following'})
    points = series.get('vectorDataPoint')
    if type(points) is not list or not 1 <= len(points) <= 100:
        raise ValueError('statcan-metadata-point-budget')
    frequency = _code(metadata.get('frequencyCode'))
    if any(type(point) is not dict or _code(point.get('frequencyCode')) != frequency for point in points):
        raise ValueError('statcan-metadata-frequency-mismatch')
    series_spans = _spans(series_raw)
    return {'kind': 'statcan-coordinate-metadata', 'tableId': TABLE, 'coordinate': COORDINATE,
            'vectorId': _code(series.get('vectorId')), 'dimensions': resolved, 'footnotes': notes,
            'seriesIdentitySupport': [support(series_raw, *series_spans['/0/object/' + key],
                                             pointer='/0/object/' + key)
                                      for key in ('productId', 'coordinate', 'vectorId')],
            'metadataTableSupport': locator('/0/object/productId'),
            'frequencyCode': frequency, 'scalarFactorCodes': sorted({_code(p.get('scalarFactorCode')) for p in points}),
            'decimals': sorted({_code(p.get('decimals')) for p in points}),
            'metadataReleaseRepresentation': _text(metadata.get('releaseTime')),
            'metadataReleaseSupport': locator('/0/object/releaseTime'),
            'publicationInstant': None, 'unitQualified': False, 'classificationQualified': False,
            'partnerBreakdownQualified': False, 'canonicalAdmission': False,
            'scope': 'retained-source-declarations-only; no-unit-map-crosswalk-partner-analysis-or-rights-grant'}
