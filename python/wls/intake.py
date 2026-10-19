"""Actual DAF/SCOUT capture binding; resulting observations are not Ledger admissions."""
from dataclasses import asdict
from .rights import evaluate
from .validate import instant

class VerbatimExtractor:
    def extract(self, record):
        from scout.interface import ExtractionCandidate
        return (ExtractionCandidate(content={'sourceText':record.raw_content},entities=(),relations=(),
                                    extraction_method='wls:verbatim.v1',confidence=1.0),)

def source_binding(source_id, fetch, *, max_bytes=1048576):
    from daf.orchestration.adapter_registry import AdapterBinding
    from scout.interface import RawDocument
    class Source:
        def __init__(self,source,request):self.source,self.request=source,request
        def fetch(self):
            if set(self.request.parameters)-{'since'}:raise ValueError('unknown-source-selector')
            documents=[]
            for item in fetch(self.request.parameters.get('since')):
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

def acquire(root, source, binding, profile, *, product, requested_at, plan_id):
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
            'checkpointFailed':checkpoint_failed,'diagnostic':result.error,
            'partialRetentionPossible':not result.succeeded,
            'admissionFailures':[str(f) for f in result.admission_failures],
            'canonicalAdmission':False,
            'limitations':['DAF/SCOUT observation admission is not canonical Ledger admission.',
                            'Failed extraction may leave earlier evidence retained; retry from last successful checkpoint.']}
