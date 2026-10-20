"""Owner-qualified binary DAF capture; no canonical admission or interpretation.

Fixed profiles bind a retained index reference before fetching. A document URI
discovered inside source text can never expand this registry or confer rights.
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from .source_transport import ENDPOINTS, capture_with_retry
from .source_normalizers import normalize
from .rights import evaluate
from .intake import acquire, binary_source_binding
from .codec import digest

PROFILES = {f'seaway-notice-2026-{n}': {'parentSourceId': 'seaway-notices', 'providerKey': f'2026:{n}'}
            for n in (4, 5, 6)}


def validate_reference(source_id, parent_capture, parent_bytes):
    profile = PROFILES.get(source_id)
    if profile is None:raise ValueError('attachment-source-profile')
    parent_id = profile['parentSourceId']
    if (type(parent_bytes) is not bytes or not 1<=len(parent_bytes)<=262144
            or parent_capture.get('sourceId')!=parent_id
            or parent_capture.get('url')!=ENDPOINTS[parent_id].url
            or parent_capture.get('status')!='captured'
            or parent_capture.get('artifactDigest')!='sha256:'+hashlib.sha256(parent_bytes).hexdigest()):
        raise ValueError('attachment-parent-capture')
    rows=normalize(parent_bytes,parent_capture)
    matched=[row for row in rows if row['identity']['providerKey']==profile['providerKey']]
    if len(matched)!=1 or matched[0]['documentUri']!=ENDPOINTS[source_id].url:
        raise ValueError('attachment-parent-reference')
    row=matched[0]
    return {'parentSourceId':parent_id,'parentDigest':parent_capture['artifactDigest'],
        'parentCandidateId':row['id'],'providerKey':profile['providerKey'],'support':row['support'],
        'sourceUri':ENDPOINTS[source_id].url,'relationship':'index-declared-document-reference',
        'predecessor':None,'effectiveRestrictions':None}


def collect_attachment(source_id, qualification, parent_capture, parent_bytes, root, *,
                       purpose, cancelled=None, transport=capture_with_retry):
    from daf.orchestration.source_registry import SourceDefinition
    reference=validate_reference(source_id,parent_capture,parent_bytes)
    endpoint=ENDPOINTS[source_id]
    at=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    if (qualification.get('sourceId')!=source_id or not isinstance(purpose,str) or not purpose.strip()
            or len(purpose)>256 or purpose not in qualification.get('allowedPurposes',[])):
        raise ValueError('attachment-qualification-scope')
    for action in ('access','retention','transformation'):
        if not evaluate(qualification,action,endpoint.product,at)['allowed']:
            raise ValueError('attachment-rights-blocked:'+action)
    series=None;raw=None
    def fetch(_since):
        nonlocal series,raw
        series,raw=transport(source_id,max_bytes=32768,cancelled=cancelled)
        if raw is None or series['status']!='captured':raise OSError('attachment-source-unavailable')
        capture=series['attempts'][-1]
        if (capture.get('sourceId')!=source_id or capture.get('url')!=endpoint.url
                or capture.get('response',{}).get('mediaType')!=endpoint.media
                or capture.get('artifactDigest')!='sha256:'+hashlib.sha256(raw).hexdigest()):
            raise ValueError('attachment-capture-binding')
        current=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
        if any(not evaluate(qualification,action,endpoint.product,current)['allowed']
               for action in ('access','retention','transformation')):
            raw=None
            raise ValueError('attachment-rights-expired-during-capture')
        return [(endpoint.url,raw,capture['receivedAt'])]
    source=SourceDefinition(source_id,source_id,'logistics','wls:'+source_id,capabilities=('incremental',))
    result=acquire(Path(root)/'daf',source,binary_source_binding(source_id,fetch,media_type=endpoint.media,cancelled=cancelled),
        qualification,product=endpoint.product,requested_at=at,plan_id='wls:'+source_id,cancelled=cancelled)
    review={'schema':'wls.attachment-capture-review.v1','sourceId':source_id,'purpose':purpose,
        'mediaType':endpoint.media,'reference':reference,'captureSeries':series,'intake':result,
        'qualificationDigest':digest(qualification),'canonicalAdmission':False,
        'status':'captured-for-review' if result['nativeOutcome'] in ('acquired','duplicate') and not result['checkpointFailed'] else 'incomplete',
        'limitations':['DAF retains a lossless base64 envelope; its artifact identity is not the original PDF digest.',
            'A source reference does not establish a reviewed predecessor, effective restriction or a complete notice archive.',
            'Original bytes require separate Ledger admission. This collector never runs a PDF parser.']}
    return review,raw
