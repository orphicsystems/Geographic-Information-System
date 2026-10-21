"""Bindings to the actual ciw registry/runner. No alternate execution journal."""
from copy import deepcopy
from .codec import digest
from threading import Lock
_schema_lock=Lock()
_registered_schemas=set()

OPERATIONS=('wls.attachment.inspect-pdf.v1','wls.attachment.inspect.v1','wls.read.aggregate.v1','wls.read.temporal-join.v1','wls.read.chronological-paths.v1','wls.imagery.absolute-difference.v1','wls.material-exposure.v1','wls.corridor-evidence.v1','wls.procurement-revisions.v1',
            'wls.temporal-features.v1','bench.evaluate.v1','bench.verify-replay.v1','cbsr.affine-exact.v1',
            'wls.geo.inspect-source.v1','wls.geo.read-features.v1','wls.geo.distance.v1','wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1','wls.geo.read-raster-window.v1','wls.spectral-reference.v1','wls.framemapper.inspect-state.v1','wls.framemapper.inspect-industrial.v1','wls.framemapper.inspect-scenes.v1',
            'wls.maritime.port-call-candidates.v1')

def register(host, *, cancelled=None):
    from ciw.operations.registry import Operation, OperationRegistry
    from ciw.operations.schemas import register_payload_validator
    from ciw.adapters.protocol import AdapterRefusal
    registry=OperationRegistry()
    for name in OPERATIONS:
        def execute(run, parameters, op=name):
            if set(parameters)-{'payload','channel','interval_s'}:raise AdapterRefusal('invalid_parameters','Unknown worker parameters')
            if run['metadata'].get('wlsInputDigest')!=digest(parameters['payload']):raise AdapterRefusal('input_binding','Operation payload differs from retained recording input')
            if op=='wls.maritime.port-call-candidates.v1':
                payload=parameters['payload']
                if (type(payload) is not dict or 'inputRef' not in payload
                    or run['metadata'].get('provenance',{}).get('artifactRefs')!=[payload['inputRef']]):
                    raise AdapterRefusal('maritime_input_binding','Maritime bundle differs from original recording input')
            result=host.execute(op,{'operation':op,'payload':parameters['payload']},cancelled)
            if result['status']!='completed':
                raise AdapterRefusal('worker_'+result['status'],'Bounded worker did not complete')
            return {'worker':result,'nativeOutput':result['output'],'inputEvidenceId':run['evidence_id'],
                    'provenanceStatus':'caller-bound; Ledger admission is separately required'}
        # Bind the operation explicitly; default arguments avoid closure drift.
        def validator(operation_id,data,run,parameters,selection,op=name):
            if data['worker']['inputDigest']!=digest({'operation':op,'payload':parameters['payload']}):raise ValueError('worker-input-binding')
            if data['inputEvidenceId']!=run['evidence_id'] or data['nativeOutput']!=data['worker']['output']:raise ValueError('worker-output-binding')
        # Native schemas are process-global and immutable. Multiple scoped
        # registry/worker bindings share this module's same schema contract.
        with _schema_lock:
            if name not in _registered_schemas:
                register_payload_validator(name,validator,role='backend')
                _registered_schemas.add(name)
        registry.register(Operation(name,'backend',execute,
                                   lambda op=name:{'provider':'wls.process-worker.v1','codeDigest':host.workers[op].code_digest,
                                                   'operationId':op,'isolation':'cpu/subprocess/resource-limits'}))
    return registry

def execute(registry,run,selection,operation,payload):
    from ciw.operations.runner import execute as native_execute
    return native_execute(registry,run,selection,'retained://caller-recording',operation,{'payload':deepcopy(payload)})

def reopen(execution,result):
    from ciw.operations.runner import check_seal
    check_seal(execution)
    if result is None:
        if execution.get('status')!='refused' or execution.get('result_id') is not None:raise ValueError('execution-result-binding')
        return None
    check_seal(result)
    if execution['result_id']!=result['result_id'] or execution['execution_id']!=result['execution_id']:
        raise ValueError('execution-result-binding')
    return deepcopy(result)


def domain_recording(payload, artifact_refs, *, mode):
    """CIW record-only manifest; one structural event index, no invented measured channel."""
    from ciw.adapters.protocol import InstrumentManifest
    from ciw.core.identities import evidence_id
    if mode not in {'synthetic-main','recorded'} or not artifact_refs:
        raise ValueError('source-mode-and-artifact-refs-required')
    manifest=InstrumentManifest('wls.domain-input.v1',role='backend',units={'event':'1'},frames=('wls-domain-index',))
    run={'run_id':'wls-input:'+digest(payload).split(':')[1], 'instrument':'wls.domain-input.v1',
         'metadata':{'duration_s':1,'sample_count':1,'coordinate_frame':'wls-domain-index',
                     'provenance':{'artifactRefs':list(artifact_refs),'mode':mode,'kind':'domain-input-binding'},
                     'manifest':manifest.to_dict(),'wlsInputDigest':digest(payload)},
         'time_s':[0], 'channels':{'event':{'unit':'1','values':[0]}}}
    run['evidence_id']=evidence_id(run)
    return run
