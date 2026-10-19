"""Trusted Ledger resolution -> registered NCP occurrence -> bounded optional worker.

The read callback is host configuration, never part of the request. It returns the
admitted Ledger row and original bytes, using adapters/ledger.mjs's verified read.
No file receiver, duplicate journal, source fetch or write authority lives here.
"""
from copy import deepcopy
from datetime import datetime,timezone
import hashlib,json,sys
from pathlib import Path
from .codec import digest,native_loads
from .measurement import keys,text,select_dependencies,no_double_correction
from .scientific_worker import OPERATIONS
from .workers import Worker,WorkerHost,Limits

ROOT=Path(__file__).resolve().parents[2]
_REGISTERED_SCHEMAS=set()

def runtime(limits=Limits()):
    from .runtime import host as core_host
    core=core_host(limits) # base pins must still hold
    pins=list(next(iter(core.workers.values())).code_files)
    manifest=json.loads((ROOT/'docs/followup/reference-inventory/vendored-runtime.json').read_text())
    for entry in manifest:
        p=ROOT/entry['destination'];actual=hashlib.sha256(p.read_bytes()).hexdigest()
        if actual!=entry['sha256']:raise ValueError('supplemental-runtime-pin-mismatch')
        pins.append((str(p),'sha256:'+actual))
    paths=(str(ROOT/'python'),str(ROOT/'adapters/vendor/bench'))+tuple(str(ROOT/'adapters/vendor'/n/'src') for n in ('clocksync','calibration','metrology','surface'))
    identity=digest([{'path':str(Path(p).relative_to(ROOT)) if Path(p).is_relative_to(ROOT) else 'python-executable','digest':d} for p,d in pins])
    worker=Worker((sys.executable,'-m','wls.scientific_worker'),identity,paths,tuple(pins))
    return WorkerHost({op:worker for op in OPERATIONS},limits)

class LedgerResolver:
    def __init__(self,read):self.read=read
    def resolve(self,identity):
        text(identity);entry=self.read(identity)
        if not entry:raise ValueError('ledger-evidence-unavailable:'+identity)
        keys(entry,('row','bytes'))
        row,raw=entry['row'],entry['bytes']
        candidate=row['data']['candidate']
        if row.get('recordId')!=identity or candidate.get('recordId')!=identity or candidate.get('rightsDecision')!='PERMITTED':raise ValueError('ledger-admission-binding')
        if row['data'].get('ruling',{}).get('outcome') not in ('ADMITTED','ADMITTED_WITH_CONDITIONS'):raise ValueError('ledger-admission-required')
        if not isinstance(raw,bytes):raise ValueError('original-byte-buffer-required')
        content_hash='sha256:'+hashlib.sha256(raw).hexdigest()
        if candidate['provenance'].get('artifactDigest')!=content_hash:raise ValueError('ledger-byte-digest-mismatch')
        # WLS availability is an explicit admitted assertion, never Ledger knownAt.
        available=candidate['assertion'].get('availableAt')
        return {'id':identity,'availableAt':available,'servingState':candidate['assertion'].get('servingState','active'),
                'dependencyRefs':deepcopy(candidate['assertion'].get('dependencyRefs',[])),
                'transformLineage':deepcopy(candidate['assertion'].get('transformLineage')),
                'artifactDigest':content_hash,'nativeBytesHex':raw.hex(),'value':native_loads(raw)}

class RetainedDocumentResolver(LedgerResolver):
    """Explicit document profile; legacy scientific assertions keep their policy.

    These clocks describe retained document availability, not instrument time.
    The host supplies immutable verified rows, never caller-selected file paths.
    """
    def resolve(self,identity):
        out=super().resolve(identity)
        row=self.read(identity)['row'];c=row['data']['candidate'];m=c['assertion']['metadata']
        if row['predicate']!='wls:scientific-artifact':raise ValueError('scientific-artifact-required')
        from .measurement import instant
        captured=instant(c['provenance']['capturedAt']);known=instant(c['knownAt']);admitted=instant(row['data']['ruling']['ruledAt'])
        if captured>known or captured>admitted:raise ValueError('document-receipt-admission-order')
        out.update(availableAt=max(known,admitted).isoformat(),dependencyRefs=deepcopy(m.get('inputRefs',[])),
                   servingState=m.get('servingState','active'),transformLineage=deepcopy(m.get('transformLineage')),
                   availabilityPolicy='wls.retained-document-availability.v1; max known/admitted, not source-event time')
        return out

def prepare(payload,resolver):
    keys(payload,('schema','operation','purpose','cutoff','operational','bindings','dependencyRefs','correctionId','lineage'))
    if payload['schema']!='wls.scientific-request.v1' or payload['operation'] not in OPERATIONS:raise ValueError('scientific-request-schema')
    text(payload['purpose'])
    if type(payload['operational']) is not bool:raise ValueError('operational-policy')
    if type(payload['bindings']) is not dict or type(payload['dependencyRefs']) is not list:raise ValueError('dependency-binding')
    refs=list(dict.fromkeys(list(payload['bindings'].values())+payload['dependencyRefs']))
    if len(refs)>520:raise ValueError('dependency-limit')
    resolved={};visiting=set()
    def visit(ref):
        if ref in visiting:raise ValueError('cyclic-scientific-dependency')
        if ref in resolved:return
        if len(resolved)+len(visiting)>=520:raise ValueError('dependency-limit')
        visiting.add(ref);d=resolver.resolve(ref)
        deps=d.get('dependencyRefs',[])
        if type(deps) is not list:raise ValueError('dependency-refs-array')
        for child in deps:visit(child)
        visiting.remove(ref);resolved[ref]=d
    for ref in refs:visit(ref)
    selection=select_dependencies(list(resolved.values()),payload['cutoff'],operational=payload['operational'])
    if selection['status']!='eligible':raise ValueError('dependency-cutoff-exclusion:'+','.join(selection['missing']))
    b={role:resolved[ref]['value'] for role,ref in payload['bindings'].items()}
    op=payload['operation']
    if op=='tbrt.affine-clock-reconcile.v1':
        keys(b,('request','model','policy','observation'))
        request=deepcopy(b['request'])
        if request['model']!=b['model'] or request['observation']!=b['observation']:raise ValueError('independent-clock-binding')
        keys(b['policy'],('sourceFrame','expectedReference','modelRebootDomain','observationRebootDomain'))
        if b['policy']['sourceFrame']!=request['source_frame'] or b['policy']['expectedReference']!=request.get('expected_reference'):raise ValueError('clock-reference-policy')
        if b['policy']['modelRebootDomain']!=b['policy']['observationRebootDomain']:raise ValueError('clock-reboot-domain')
        evidence=request['model'].get('synchronization_evidence_ids',[])
        if not evidence or any(ref not in resolved for ref in evidence) or request.get('require_synchronization_evidence') is not True:raise ValueError('ledger-synchronization-evidence-required')
    elif op=='mcur.affine-first-order.v1':
        keys(b,('request','profile','observation','serving'))
        request=deepcopy(b['request'])
        if any(request[k]!=b[k] for k in ('profile','observation','serving')):raise ValueError('independent-calibration-binding')
        evidence=request['profile']['reference_ids']+request['joint']['evidence_ids']
        if not evidence or any(ref not in resolved for ref in evidence):raise ValueError('calibration-evidence-unavailable')
        history=resolved[payload['bindings']['observation']].get('transformLineage')
        if type(history) is not list or history!=payload['lineage']:raise ValueError('independent-transform-lineage-required')
        if payload['correctionId']!=request['profile']['profile_id']:raise ValueError('correction-identity-cannot-be-renamed')
        no_double_correction(history,request['profile']['profile_id'])
        if payload['operational'] and (request['serving'] is None or request['serving']['state']!='active'):raise ValueError('profile-not-currently-serving')
    elif op.startswith('rci.calibrate.'):
        keys(b,('request','profile','assembly','rawBatch'))
        request=deepcopy(b['request']);inputs=request['inputs']
        if inputs['calibration']!=b['profile'] or inputs['assembly_toml']!=b['assembly']['toml'] or inputs['records']!=b['rawBatch']:raise ValueError('independent-batch-binding')
        if len(inputs['records'])>128:raise ValueError('wls-batch-limit-128')
        if op.endswith('v2'):
            basis=inputs['calibration']['covariance_basis']
            evidence=list(basis['independence']['evidence_ids'])
            for c in basis['parameter_components']:evidence+=c['evidence_ids']
            evidence+=basis['raw']['evidence_ids']+basis['residual']['evidence_ids']
            if any(ref not in resolved for ref in evidence):raise ValueError('covariance-basis-evidence-unavailable')
        history=resolved[payload['bindings']['rawBatch']].get('transformLineage')
        if type(history) is not list or history!=payload['lineage']:raise ValueError('independent-transform-lineage-required')
        if payload['correctionId']!=inputs['calibration']['calibration_id']:raise ValueError('correction-identity-cannot-be-renamed')
        no_double_correction(history,inputs['calibration']['calibration_id'])
    elif op=='wls.surface-verify.v1':
        keys(b,('report','expectedRequest'));request=b
    elif op=='wls.surface-inspect.v1':
        keys(b,('request','records'));request=b
    else:
        keys(b,('request',));request=b['request']
    return request,list(resolved.values()),selection

def register(resolver,host=None,*,cancelled=None):
    """No resolver means no enabled scientific provider. Core registry is independent."""
    from ciw.operations.registry import Operation,OperationRegistry
    from ciw.operations.schemas import register_payload_validator
    from ciw.adapters.protocol import AdapterRefusal
    registry=OperationRegistry();host=host or runtime()
    for name,(provider,scope) in OPERATIONS.items():
        def execute(run,parameters,op=name):
            keys(parameters,('payload',))
            payload=parameters['payload']
            if payload.get('operation')!=op or run['metadata'].get('wlsInputDigest')!=digest(payload):raise AdapterRefusal('input_binding','Scientific request differs from recording')
            try:request,deps,selection=prepare(payload,resolver)
            except (ValueError,KeyError,TypeError) as e:raise AdapterRefusal('evidence_or_applicability',str(e)) from e
            receipt=host.execute(op,{'operation':op,'payload':request},cancelled=cancelled)
            if receipt['status']!='completed':
                diagnostic=receipt.get('diagnostic') or ''
                if diagnostic.startswith('WLS_SCIENTIFIC_REFUSAL '):
                    refusal=json.loads(diagnostic[len('WLS_SCIENTIFIC_REFUSAL '):])
                    raise AdapterRefusal(refusal['category'],refusal['message'])
                raise AdapterRefusal('worker_'+receipt['status'],'Bounded numerical worker did not complete')
            completed=datetime.now(timezone.utc).isoformat()
            availability=select_dependencies(deps,payload['cutoff'],completed_at=completed)
            native=receipt['output']['native'] if op=='tbrt.affine-clock-reconcile.v1' else receipt['output']
            native_bytes=json.dumps(native,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode('utf-8')
            lineage=deepcopy(payload['lineage'])
            if op=='mcur.affine-first-order.v1' or op.startswith('rci.calibrate.'):
                lineage.append({'correctionId':payload['correctionId']})
            return {'worker':receipt,'nativeOutput':receipt['output'],'resolvedInputs':deps,'requestDigest':digest(request),
                    'transformLineage':lineage,
                    'nativePayloadBytesHex':native_bytes.hex(),'nativePayloadDigest':'sha256:'+hashlib.sha256(native_bytes).hexdigest(),
                    'nativeSerializationPolicy':'explicit-native-mapping.v1 / full precision JSON; original upstream digest fields unchanged',
                    'inputEvidenceId':run['evidence_id'],'readiness':{'purpose':payload['purpose'],'scope':OPERATIONS[op][1],
                    'status':'eligible','missingPrerequisites':[],'dependencySelection':selection},'completedAt':completed,
                    'availableAt':availability['derivedAvailableAt'],'canonicalization':'wls-canonical-v1 / native bytes separately SHA-256',
                    'scientificUse':'assumptions declared; source authentication and decision validity not established'}
        def validator(operation_id,data,run,parameters,selection,op=name):
            if data['inputEvidenceId']!=run['evidence_id'] or data['nativeOutput']!=data['worker']['output']:raise ValueError('scientific-output-binding')
            # Validate the retained detached resolution, not mutable current serving state.
            captures={d['id']:d for d in data['resolvedInputs']}
            class Captured:
                def resolve(self,ref):
                    d=captures[ref];raw=bytes.fromhex(d['nativeBytesHex'])
                    if 'sha256:'+hashlib.sha256(raw).hexdigest()!=d['artifactDigest'] or native_loads(raw)!=d['value']:raise ValueError('retained-dependency-byte-binding')
                    return deepcopy(d)
            request,_,_=prepare(parameters['payload'],Captured())
            if data['requestDigest']!=digest(request) or data['worker']['inputDigest']!=digest({'operation':op,'payload':request}):raise ValueError('scientific-resolved-input-binding')
        if name not in _REGISTERED_SCHEMAS:
            register_payload_validator(name,validator,role='backend');_REGISTERED_SCHEMAS.add(name)
        registry.register(Operation(name,'backend',execute,lambda op=name,provider=provider,scope=scope:{
            'provider':provider,'operationId':op,'codeDigest':host.workers[op].code_digest,'scope':scope,'isolation':'CPU/resource-limited trusted subprocess'}))
    return registry
