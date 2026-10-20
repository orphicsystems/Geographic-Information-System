"""Authored structural eForms vectors, not genuine attachment qualification."""
from pathlib import Path
import hashlib
import sys
import pytest
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.source_normalizers import normalize
from test_source_normalizers import notice_fixture


def run(raw, source='ted-notice-documents'):
    return normalize(raw, {'sourceId': source, 'receivedAt': '2026-10-19T23:45:00Z',
                          'url': 'https://example.invalid/fixture',
                          'artifactDigest': 'sha256:' + hashlib.sha256(raw).hexdigest()})[0]


def reference(uri='https://procurement.example.org/specification.pdf', extra='', identity='DOC-1'):
    return f'''<cac:CallForTendersDocumentReference><cbc:ID>{identity}</cbc:ID>
    <cbc:DocumentType>restricted-document</cbc:DocumentType>{extra}
    <cac:Attachment><cac:ExternalReference><cbc:URI>{uri}</cbc:URI></cac:ExternalReference></cac:Attachment>
    </cac:CallForTendersDocumentReference>'''.encode()


def fixture(refs):
    return notice_fixture('update-add').replace(b'<cac:TenderingProcess>',
           b'<cac:TenderingTerms>' + refs + b'</cac:TenderingTerms><cac:TenderingProcess>')


def test_additive_profile_preserves_exact_notice_and_never_licenses_or_fetches_documents():
    raw = fixture(reference())
    legacy = run(raw, 'ted-notice'); current = run(raw)
    assert 'documentReferences' not in legacy
    assert legacy['id'] != current['id'] and current['specification'] == legacy['specification']
    assert not current['canonicalAdmission'] and current['supersedes'] is None
    d = current['documentReferences'][0]
    assert d['noticeId'] == current['noticeId'] and d['lotId'] == 'LOT-0001'
    assert d['sourceRestrictionDeclared'] and d['collectionState'] == 'not-collected'
    assert not d['retrievalAuthorized'] and d['attachmentDigest'] is None
    assert d['displayUri'] == 'https://procurement.example.org/specification.pdf'
    assert 'not-authorized' in d['uriStatus']
    s = current['support'][0]
    assert raw[s['byteStart']:s['byteEnd']].decode() == s['exactText']


@pytest.mark.parametrize('uri', ['http://host.example.org/a', 'file:///etc/passwd',
    'https://127.0.0.1/a', 'https://127.1/a', 'https://[::1]/a', 'https://service.local/a',
    'https://user:secret@host.example.org/a', 'https://host.example.org/a?token=secret',
    'https://host.example.org/a#secret', 'https://host.example.org:444/a',
    'https://host.example.org\\@127.0.0.1/a', 'https://host.example.org/a\nsecret'])
def test_unsafe_or_credential_bearing_uris_are_inert_retained_source_only(uri):
    d = run(fixture(reference(uri)))['documentReferences'][0]
    assert d['displayUri'] is None and not d['retrievalAuthorized']


def test_duplicate_identity_ambiguous_uri_and_embedded_payload_quarantine():
    for refs, reason in [(reference() + reference(), 'identity-conflict'),
        (reference().replace(b'</cbc:URI>', b'</cbc:URI><cbc:URI>https://other.example.org/a</cbc:URI>'), 'ambiguous'),
        (reference(extra='<cbc:EmbeddedDocumentBinaryObject>UEs=</cbc:EmbeddedDocumentBinaryObject>'), 'quarantined')]:
        with pytest.raises(ValueError, match=reason): run(fixture(refs))
    with pytest.raises(ValueError, match='budget'):
        run(fixture(b''.join(reference(identity='DOC-' + str(i)) for i in range(33))))


def test_missing_reference_uri_and_languages_are_explicit_without_inheritance():
    extra='''<ext:UBLExtensions><ext:UBLExtension><ext:ExtensionContent><efext:EformsExtension>
    <efac:OfficialLanguages><cac:Language><cbc:ID>FRA</cbc:ID></cac:Language></efac:OfficialLanguages>
    <efac:NonOfficialLanguages><cac:Language><cbc:ID>ENG</cbc:ID></cac:Language></efac:NonOfficialLanguages>
    </efext:EformsExtension></ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions>'''
    row = run(fixture(reference(extra=extra).replace(b'<cbc:URI>https://procurement.example.org/specification.pdf</cbc:URI>', b'')))
    d = row['documentReferences'][0]
    assert d['displayUri'] is None and d['uriStatus'] == 'missing-source-uri'
    assert d['languages'] == {'official': ['FRA'], 'unofficial': ['ENG']}
    assert run(notice_fixture())['documentReferences'] == []
