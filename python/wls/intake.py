"""Actual DAF/SCOUT capture binding; resulting observations are not Ledger admissions."""
from dataclasses import asdict
import json
import os
import re
import uuid
import base64
import hashlib
from .codec import digest
from .rights import evaluate
from .validate import instant

class VerbatimExtractor:
    def extract(self, record):
        from scout.interface import ExtractionCandidate
        return (ExtractionCandidate(content={'sourceText':record.raw_content},entities=(),relations=(),
                                    extraction_method='wls:verbatim.v1',confidence=1.0),)

def source_binding(source_id, fetch, *, max_bytes=1048576, cancelled=None):
    from daf.orchestration.adapter_registry import AdapterBinding
    from scout.interface import RawDocument
    class Source:
        def __init__(self,source,request):self.source,self.request=source,request
        def fetch(self):
            if set(self.request.parameters)-{'since'}:raise ValueError('unknown-source-selector')
            if cancelled is not None and cancelled.is_set():raise OSError('capture-cancelled')
            documents=[]
            for item in fetch(self.request.parameters.get('since')):
                if cancelled is not None and cancelled.is_set():raise OSError('capture-cancelled')
                if len(item) not in (2,3):raise ValueError('capture-document-shape')
                locator,raw=item[:2]
                received_at=item[2] if len(item)==3 else self.request.requested_at
                if instant(received_at)<instant(self.request.requested_at):raise ValueError('receipt-before-request')
                if not isinstance(raw,str) or len(raw.encode('utf-8'))>max_bytes:raise ValueError('source-body-limit')
                if len(documents)>=32:raise ValueError('source-page-limit')
                documents.append(RawDocument(source_name=self.source.name,source_kind='documentation',content=raw,
                                              locator=locator,retrieval_method='wls:bounded-capture.v1',
                                              retrieved_at=received_at))
            return tuple(documents)
    return AdapterBinding('wls:'+source_id,lambda s,r:Source(s,r),VerbatimExtractor,
                          advance_position=lambda artifacts,old:max((a.locator for a in artifacts),default=old),
                          version='wls.capture-binding.v1')


def binary_source_binding(source_id, fetch, *, media_type, cancelled=None):
    """Lossless binary envelope through the unchanged text-only DAF contract.

    The DAF artifact identifies the explicit envelope, not publisher bytes. Its
    contentDigest separately binds the original bytes, which Ledger must retain
    and admit under its own source/right/authority checks.
    """
    if media_type not in ('application/pdf','application/zip','text/plain'):
        raise ValueError('binary-source-media')
    def encoded(since):
        for item in fetch(since):
            if len(item)!=3 or type(item[1]) is not bytes or not 1<=len(item[1])<=32768:
                raise ValueError('binary-source-document')
            locator,raw,received_at=item
            envelope={'schema':'wls.binary-capture.v1','mediaType':media_type,'byteLength':len(raw),
                'contentDigest':'sha256:'+hashlib.sha256(raw).hexdigest(),
                'contentBase64':base64.b64encode(raw).decode('ascii')}
            yield locator,json.dumps(envelope,sort_keys=True,separators=(',',':')),received_at
    return source_binding(source_id,encoded,max_bytes=65536,cancelled=cancelled)

def _acquire_native(root, source, binding, profile, *, product, requested_at, plan_id):
    from daf.orchestration.source_registry import SourceRegistry
    from daf.orchestration.adapter_registry import AdapterRegistry
    from daf.storage.durable_pool import DurablePool
    from daf.storage.filesystem_store import FilesystemEvidenceStore
    from daf.catalog.checkpoint import CheckpointStore
    from daf.catalog.plan import AcquisitionPlan
    from daf.scheduling.runner import execute_plan, CheckpointPersistenceError
    instant(requested_at)
    for action in ('access','retention','transformation'):
        verdict=evaluate(profile,action,product,requested_at)
        if not verdict['allowed']:raise ValueError('rights-blocked:'+action+':'+verdict['reason'])
    sources=SourceRegistry();sources.register(source)
    adapters=AdapterRegistry();adapters.register(binding)
    store=FilesystemEvidenceStore(root/'evidence')
    pool=DurablePool.restore(store)
    plan=AcquisitionPlan(plan_id,source.source_id,{},mode='incremental')
    checkpoint_failed=False
    try:
        result=execute_plan(plan,sources,adapters,pool,CheckpointStore(root/'checkpoints'),requested_at)
    except CheckpointPersistenceError as exc:
        result=exc.result;checkpoint_failed=True
    return {'schema':'wls.intake-result.v1','sourceId':result.source_id,'nativeOutcome':result.outcome.value,
            'artifacts':[asdict(a) for a in result.artifacts], 'requestedAt':requested_at,
            'checkpointFailed':checkpoint_failed,'diagnostic':None if result.error is None else 'native-'+result.outcome.value,
            'partialRetentionPossible':not result.succeeded,
            'admissionFailures':[str(f) for f in result.admission_failures],
            'canonicalAdmission':False,
            'limitations':['DAF/SCOUT observation admission is not canonical Ledger admission.',
                            'Failed extraction may leave earlier evidence retained; retry from last successful checkpoint.']}


def _event(root, attempt, phase, value):
    directory=root/'attempts';directory.mkdir(parents=True,exist_ok=True)
    data=json.dumps({'schema':'wls.intake-attempt.v1','attempt_ref':attempt,'phase':phase,**value},sort_keys=True,separators=(',',':'),allow_nan=False).encode()
    if len(data)>1048576:raise ValueError('intake-audit-size')
    with (directory/(attempt+'.'+phase+'.json')).open('xb') as file:
        file.write(data);file.flush();os.fsync(file.fileno())


def _check_plan(plan_id):
    if not isinstance(plan_id,str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}',plan_id):raise ValueError('intake-plan-id')


def acquire(root, source, binding, profile, *, product, requested_at, plan_id, cancelled=None):
    """DAF remains acquisition authority; receipts are apparatus audit, not NCP IDs.

    A started receipt without a terminal outcome stays explicitly indeterminate
    after process death. No successful capture or checkpoint is invented for it.
    """
    _check_plan(plan_id)
    attempt='capture-'+uuid.uuid4().hex
    _event(root,attempt,'started',{'source_id':source.source_id,'plan_ref':plan_id,'requested_at':requested_at,
                                 'rights_profile_digest':digest(profile),'canonical_admission':False})
    try:
        result=_acquire_native(root,source,binding,profile,product=product,requested_at=requested_at,plan_id=plan_id)
    except Exception as error:
        _event(root,attempt,'outcome',{'disposition':'refused' if isinstance(error,ValueError) else 'failed','code':type(error).__name__})
        raise
    disposition='cancelled' if cancelled is not None and cancelled.is_set() and result['nativeOutcome'] not in ('acquired','duplicate') else result['nativeOutcome']
    _event(root,attempt,'outcome',{'disposition':disposition,'native_outcome':result['nativeOutcome'],
        'checkpoint_failed':result['checkpointFailed'],'artifact_refs':[a['version_id'] for a in result['artifacts']]})
    return {**result,'acquisitionAttemptRef':attempt,'disposition':disposition}


def acquire_pages(root, source, fetch_pages, profile, *, product, requested_at, plan_id, cancelled=None):
    """Bounded registered collector iterator; each yielded document is a DAF page.

    A complete page is persisted through native DAF before fetching the next.
    Restart passes DAF's last successful opaque position to the same collector.
    Partial failure retains earlier pages and never advances past a failed page.
    No network URL, credentials or executable are accepted from a saved request.
    """
    from daf.catalog.checkpoint import CheckpointStore
    _check_plan(plan_id)
    for action in ('access','retention','transformation'):
        if not evaluate(profile,action,product,requested_at)['allowed']:raise ValueError('rights-blocked:'+action)
    attempt='capture-'+uuid.uuid4().hex
    _event(root,attempt,'started',{'source_id':source.source_id,'plan_ref':plan_id,'requested_at':requested_at,'canonical_admission':False})
    pages=[];status='complete';code=None
    try:
        previous=CheckpointStore(root/'checkpoints').get(plan_id)
        iterator=iter(()) if cancelled is not None and cancelled.is_set() else iter(fetch_pages(None if previous is None else previous.position))
        while True:
            if cancelled is not None and cancelled.is_set():status='cancelled';break
            try:item=next(iterator)
            except StopIteration:break
            if len(pages)>=32:raise ValueError('source-page-limit')
            binding=source_binding(source.source_id,lambda _since,item=item:[item],cancelled=cancelled)
            result=acquire(root,source,binding,profile,product=product,requested_at=requested_at,plan_id=plan_id,cancelled=cancelled)
            pages.append(result)
            if result['nativeOutcome'] not in ('acquired','duplicate') or result['checkpointFailed']:
                status='cancelled' if result['disposition']=='cancelled' else 'partial';code='native-page-incomplete';break
    except Exception as error:status='partial' if pages else 'failed';code=type(error).__name__
    finally:
        if 'iterator' in locals() and hasattr(iterator,'close'):iterator.close()
    _event(root,attempt,'outcome',{'disposition':status,'page_attempt_refs':[p['acquisitionAttemptRef'] for p in pages],'code':code})
    return {'schema':'wls.paged-intake-result.v1','acquisitionAttemptRef':attempt,'disposition':status,'pages':pages,
            'coverage':'complete' if status=='complete' else 'partial' if pages else 'unavailable','canonicalAdmission':False,'code':code}
