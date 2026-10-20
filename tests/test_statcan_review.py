from pathlib import Path
import hashlib
import json
import sys
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_review import review_packet
from wls.statcan_review import coordinate_review

SERIES = (ROOT / 'fixtures/recorded-source/statcan-series.raw').read_bytes()
METADATA = (ROOT / 'fixtures/recorded-source/statcan-metadata.raw').read_bytes()


def mutated(change):
    document = json.loads(METADATA)
    change(document[0]['object'])
    return json.dumps(document, ensure_ascii=False).encode()


def test_retained_coordinate_joins_exact_source_members_without_promoting_qualification():
    result = coordinate_review(SERIES, METADATA)
    assert result['tableId'] == '12100175' and result['vectorId'] == '1567087949'
    dimensions = result['dimensions']
    assert [d['memberNameEn'] for d in dimensions] == ['Ontario', 'Import',
        'Basic and industrial chemical, plastic and rubber products', 'All countries']
    assert dimensions[0]['classificationCode'] == '35' and dimensions[0]['vintage'] == '2021'
    assert dimensions[1]['memberUomCode'] == '81' and dimensions[1]['unitLabel'] is None
    assert dimensions[2]['classificationCode'] == 'C15' and dimensions[2]['vintage'] is None
    assert result['scalarFactorCodes'] == ['3'] and result['decimals'] == ['0']
    assert all(result[key] is False for key in ('unitQualified', 'classificationQualified',
               'partnerBreakdownQualified', 'canonicalAdmission'))
    assert result['publicationInstant'] is None and result['metadataReleaseRepresentation'] == '2026-10-06T08:30'
    notes = result['footnotes']
    assert len([n for n in notes if n['footnoteId'] == '2']) == 2  # Different link scopes are distinct.
    assert any('province of clearance' in n['textEn'] for n in notes)
    assert any('NAPCS) 2022' in n['textEn'] for n in notes)


def test_every_locator_resolves_exact_utf8_bytes_and_json_value():
    result = coordinate_review(SERIES, METADATA)
    sources = {'sha256:' + hashlib.sha256(raw).hexdigest(): raw for raw in (SERIES, METADATA)}
    count = 0
    def check(value):
        nonlocal count
        if isinstance(value, dict):
            if 'byteStart' in value:
                raw = sources[value['artifactDigest']]
                span = raw[value['byteStart']:value['byteEnd']]
                assert span.decode() == value['exactText']
                assert 'sha256:' + hashlib.sha256(span).hexdigest() == value['spanDigest']
                target = json.loads(raw)
                for part in value['jsonPointer'].split('/')[1:]:
                    target = target[int(part)] if isinstance(target, list) else target[part.replace('~1', '/').replace('~0', '~')]
                assert json.loads(span) == target
                count += 1
            else:
                for child in value.values(): check(child)
        elif isinstance(value, list):
            for child in value: check(child)
    check(result)
    assert count >= 19


@pytest.mark.parametrize('change,reason', [
    (lambda m: m.update(productId='12100176'), 'table-coordinate'),
    (lambda m: m['dimension'][0].update(dimensionPositionId=2), 'dimension-identity'),
    (lambda m: m['dimension'][0]['member'].append(m['dimension'][0]['member'][0].copy()), 'member-identity'),
    (lambda m: m['dimension'][0]['member'][6].update(terminated=1), 'selected-member-unavailable'),
    (lambda m: m['dimension'][0]['member'][6].update(memberNameEn='Quebec'), 'scope-conflict'),
    (lambda m: m['dimension'][1].update(hasUom=False), 'unit-binding'),
    (lambda m: m.update(frequencyCode=7), 'frequency-mismatch'),
    (lambda m: m['footnote'].append(m['footnote'][0].copy()), 'footnote-link'),
    (lambda m: m['footnote'][0]['link'].update(footnoteId=99), 'footnote-link'),
    (lambda m: m['footnote'][0]['link'].update(dimensionPositionId=99), 'footnote-link'),
    (lambda m: m['footnote'][0]['link'].update(dimensionPositionId=1, memberId=99999), 'footnote-link'),
    (lambda m: m['dimension'][1]['member'][0].update(memberUomCode=True), 'metadata-code'),
])
def test_ambiguous_changed_or_inconsistent_metadata_refuses(change, reason):
    with pytest.raises(ValueError, match=reason):
        coordinate_review(SERIES, mutated(change))


def test_position_ids_resolve_members_even_when_dimension_array_is_reordered():
    result = coordinate_review(SERIES, mutated(lambda m: m['dimension'].reverse()))
    assert [d['position'] for d in result['dimensions']] == ['1', '2', '3', '4']
    assert result['dimensions'][0]['memberSupport']['jsonPointer'].startswith('/0/object/dimension/3/')


def test_duplicate_json_keys_wrong_coordinate_and_changed_capture_bytes_refuse():
    with pytest.raises(ValueError, match='duplicate-source-json-key'):
        coordinate_review(SERIES, METADATA.replace(b'"productId":', b'"productId":"12100175","productId":', 1))
    with pytest.raises(ValueError, match='table-coordinate'):
        coordinate_review(SERIES.replace(b'7.1.6.1.0.0.0.0.0.0', b'7.1.6.2.0.0.0.0.0.0'), METADATA)
    data = {key: (json.loads((ROOT / f'fixtures/recorded-source/{key}.capture.json').read_text()),
                  (ROOT / f'fixtures/recorded-source/{key}.raw').read_bytes())
            for key in ('statcan-series', 'statcan-metadata')}
    capture, raw = data['statcan-metadata']; data['statcan-metadata'] = (capture, raw + b' ')
    with pytest.raises(ValueError, match='capture-binding'):
        review_packet('statcan-series', data)
