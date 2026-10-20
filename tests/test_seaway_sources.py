"""Real retained index bytes and mutations; no navigation qualification."""
from pathlib import Path
import hashlib
import sys
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_normalizers import normalize


def run(raw):
    return normalize(raw, {'sourceId': 'seaway-notices', 'receivedAt': '2026-10-19T23:45:00Z',
                          'url': 'https://greatlakes-seaway.com/en/news-and-information/notices/seaway-notices/',
                          'artifactDigest': 'sha256:' + hashlib.sha256(raw).hexdigest()})


def fixture():
    return (ROOT / 'fixtures/recorded-source/seaway-notices.raw').read_bytes()


def test_genuine_index_preserves_dates_seasons_revisions_and_exact_byte_anchors():
    raw = fixture(); rows = run(raw)
    assert len(rows) == 30 and rows[0]['identity']['providerKey'] == '2026:8'
    revised = next(r for r in rows if r['identity']['providerKey'] == '2026:4')
    assert 'Revised 2026/04/02' in revised['title']
    assert revised['indexDate']['date'] == '2026-03-23' and revised['indexDate']['timezone'] is None
    assert revised['publisherPublishedAt'] is None and revised['eventAt'] is None
    assert revised['supersedes'] is None and revised['effectiveFrom'] is None
    assert revised['routeNodes'] == [] and not revised['noticeContentRetained']
    assert all(r['pagination']['hasMore'] and not r['canonicalAdmission'] for r in rows)
    for row in rows:
        s = row['support'][0]
        assert raw[s['byteStart']:s['byteEnd']].decode() == s['exactText']
        assert s['byteEnd'] - s['byteStart'] < 8192


@pytest.mark.parametrize('old,new,reason', [
    (b'post-block-singlerow', b'new-source-schema', 'structure'),
    (b'July 14, 2026', b'July 44, 2026', 'day'),
    (b'July 14, 2026', b'2026-07-14T00:00:00Z', 'date'),
    (b'https://greatlakes-seaway.com/wp-content/uploads/2026/07/', b'https://localhost/', 'reference-policy'),
    (b'notice20260714_en.pdf', b'notice20260714_en.pdf?token=secret', 'reference-policy'),
])
def test_schema_drift_unsafe_reference_and_invalid_date_refuse(old, new, reason):
    with pytest.raises(ValueError, match=reason): run(fixture().replace(old, new))


def test_missing_date_and_conflicting_season_number_are_not_silently_dropped():
    raw = fixture()
    with pytest.raises(ValueError, match='ambiguous-or-missing'):
        run(raw.replace(b'<p class="date">July 14, 2026</p>', b''))
    with pytest.raises(ValueError, match='conflict'):
        run(raw.replace(b'2026 &#8211; #7 New', b'2026 &#8211; #8 New'))
    with pytest.raises(ValueError, match='byte-budget'): run(b'x' * 262145)
