"""Native DAF binary acquisition with fixture authority, not source permission."""
import base64
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import sys
import threading
import pytest

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/data-intake')]
from wls.attachment_capture import collect_attachment,validate_reference
from wls.source_transport import ENDPOINTS
from wls.intake import acquire,binary_source_binding
from daf.orchestration.source_registry import SourceDefinition

SOURCE='seaway-notice-2026-6';PURPOSE='fixture:attachment-capture'

def inputs():
    raw=(ROOT/'fixtures/recorded-source/seaway-notices.raw').read_bytes()
    capture=json.loads((ROOT/'fixtures/recorded-source/seaway-notices.capture.json').read_text())
    gate={'state':'allowed','reviewedTermsRef':'fixture:terms','reviewer':'fixture:reviewer','rightsVersion':'fixture:1',
          'reviewedAt':'2026-01-01T00:00:00Z','effectiveFrom':'2026-01-01T00:00:00Z','expiresAt':'2030-01-01T00:00:00Z'}
    qualification={'sourceId':SOURCE,'allowedProducts':['corridor'],'allowedPurposes':[PURPOSE],
        'gates':{action:dict(gate) for action in ('access','retention','transformation')}}
    return qualification,capture,raw


def transport(body,calls):
    def fetch(source_id,**limits):
        calls.append(source_id)
        capture={'sourceId':source_id,'url':ENDPOINTS[source_id].url,'status':'captured',
            'receivedAt':datetime.now(timezone.utc).isoformat(),
            'response':{'mediaType':'application/pdf'},'artifactDigest':'sha256:'+hashlib.sha256(body).hexdigest()}
        return {'status':'captured','attempts':[capture]},body
    return fetch


def test_fixed_reference_and_native_binary_identity_duplicate_restart(tmp_path):
    q,capture,raw=inputs();body=(ROOT/'fixtures/source-schema/authored-static.pdf').read_bytes();calls=[]
    first,original=collect_attachment(SOURCE,q,capture,raw,tmp_path,purpose=PURPOSE,transport=transport(body,calls))
    again,_=collect_attachment(SOURCE,q,capture,raw,tmp_path,purpose=PURPOSE,transport=transport(body,calls))
    assert first['status']==again['status']=='captured-for-review' and original==body
    assert first['intake']['nativeOutcome']=='acquired' and again['intake']['nativeOutcome']=='duplicate'
    assert first['intake']['artifacts'][0]['version_id']==again['intake']['artifacts'][0]['version_id']
    assert first['intake']['acquisitionAttemptRef']!=again['intake']['acquisitionAttemptRef']
    assert first['reference']['providerKey']=='2026:6' and first['reference']['predecessor'] is None
    assert first['canonicalAdmission'] is False


def test_unknown_source_changed_parent_and_unknown_rights_refuse_before_fetch(tmp_path):
    q,capture,raw=inputs()
    def forbidden(*a,**kw):raise AssertionError('no network call permitted')
    with pytest.raises(ValueError,match='source-profile'):validate_reference('https://localhost/secret',capture,raw)
    with pytest.raises(ValueError,match='parent-capture'):validate_reference(SOURCE,capture,raw+b'changed')
    with pytest.raises(ValueError,match='parent-capture'):validate_reference(SOURCE,{**capture,'url':'https://other.invalid'},raw)
    q['gates']['access']['state']='unknown'
    with pytest.raises(ValueError,match='rights-blocked'):
        collect_attachment(SOURCE,q,capture,raw,tmp_path,purpose=PURPOSE,transport=forbidden)
    with pytest.raises(ValueError,match='qualification-scope'):
        collect_attachment(SOURCE,q,capture,raw,tmp_path,purpose='wrong',transport=forbidden)


def test_binary_budgets_and_cancelled_capture_leave_no_success_or_checkpoint(tmp_path):
    q,capture,raw=inputs();calls=[]
    bad,body=collect_attachment(SOURCE,q,capture,raw,tmp_path/'large',purpose=PURPOSE,transport=transport(b'x'*32769,calls))
    assert bad['status']=='incomplete' and bad['intake']['nativeOutcome']!='acquired'
    assert not list((tmp_path/'large/daf/checkpoints').glob('*.json'))
    event=threading.Event();event.set()
    cancelled,_=collect_attachment(SOURCE,q,capture,raw,tmp_path/'cancel',purpose=PURPOSE,cancelled=event,transport=transport(b'not fetched',calls))
    assert cancelled['status']=='incomplete' and cancelled['intake']['disposition']=='cancelled'
    assert len(calls)==1


def test_binary_envelope_keeps_all_octets_and_separate_digest(tmp_path):
    q,_,_=inputs();raw=bytes(range(256));at=datetime.now(timezone.utc).isoformat()
    source=SourceDefinition(SOURCE,SOURCE,'logistics','wls:'+SOURCE,capabilities=('incremental',))
    binding=binary_source_binding(SOURCE,lambda since:[('fixture:bytes',raw,at)],media_type='application/zip')
    result=acquire(tmp_path,source,binding,q,product='corridor',requested_at=at,plan_id='fixture:bytes')
    assert result['nativeOutcome']=='acquired'
    from daf.storage.filesystem_store import FilesystemEvidenceStore
    documents=FilesystemEvidenceStore(tmp_path/'evidence').all_documents()
    assert len(documents)==1
    envelope=json.loads(documents[0].raw_content)
    assert base64.b64decode(envelope['contentBase64'],validate=True)==raw
    assert envelope['contentDigest']=='sha256:'+hashlib.sha256(raw).hexdigest()
