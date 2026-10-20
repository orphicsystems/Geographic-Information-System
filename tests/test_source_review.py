from pathlib import Path
import copy
import json
import sys
import stat
import subprocess
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_review import PROFILES, review_packet
from wls.rights import evaluate, ACTIONS


def inputs(source):
    return {key: (json.loads((ROOT / f'fixtures/recorded-source/{key}.capture.json').read_text()),
                  (ROOT / f'fixtures/recorded-source/{key}.raw').read_bytes()) for key in [source, *PROFILES[source]]}


@pytest.mark.parametrize('source', list(PROFILES))
def test_official_evidence_draft_never_self_authorizes_or_admits(source):
    packet = review_packet(source, inputs(source))
    assert packet['status'] == 'evidence-prepared-not-adjudicated' and not packet['canonicalAdmission']
    assert packet['candidateCount'] == {'stb-service': 3, 'seaway-notices': 30, 'statcan-series': 2}[source]
    assert set(packet['qualificationDraft']['gates']) == ACTIONS
    assert all(g['state'] == 'unknown' and g['reviewer'] is None for g in packet['qualificationDraft']['gates'].values())
    for action in ACTIONS:
        assert not evaluate(packet['qualificationDraft'], action, 'corridor', '2026-10-20T00:00:00Z')['allowed']
    if source == 'stb-service':
        assert packet['findings'][0]['declaredLicense'] is None
    elif source == 'seaway-notices':
        raw = inputs(source)['seaway-terms'][1]; anchor = packet['findings'][0]['locator']
        assert raw[anchor['byteStart']:anchor['byteEnd']].decode() == anchor['exactText']


@pytest.mark.parametrize('key,value', [('status', 'failed'), ('sourceId', 'other'),
    ('url', 'https://untrusted.example.com/terms'), ('artifactDigest', 'sha256:' + '0' * 64),
    ('canonicalAdmission', True), ('byteLength', 0), ('receivedAt', '1900-01-01T00:00:00Z')])
def test_forged_failed_or_misbound_source_evidence_refuses(key, value):
    data = inputs('stb-service'); capture, raw = data['stb-metadata']; capture[key] = value
    with pytest.raises(ValueError): review_packet('stb-service', data)


def test_wrong_missing_or_extra_evidence_never_generates_a_review():
    data = inputs('stb-service'); data['extra'] = data['stb-metadata']
    with pytest.raises(ValueError): review_packet('stb-service', data)
    data = inputs('stb-service'); capture, raw = data['stb-metadata']; data['stb-metadata'] = (capture, raw + b' ')
    with pytest.raises(ValueError, match='capture-binding'): review_packet('stb-service', data)


def test_review_cli_writes_private_draft_once_and_preserves_existing_bytes(tmp_path):
    output = tmp_path / 'review.json'
    command = [sys.executable, 'tools/prepare_source_review.py', 'stb-service', '--output', str(output)]
    first = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=5)
    assert first.returncode == 0 and stat.S_IMODE(output.stat().st_mode) == 0o600
    original = output.read_bytes()
    second = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=5)
    assert second.returncode != 0 and output.read_bytes() == original
