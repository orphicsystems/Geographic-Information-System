"""Bounded local CLI binding of DAF capture and actual NCP domain execution.

No credentials, arbitrary commands, import paths or fetch URLs are accepted.
Canonical admission belongs to the caller's native Ledger integration.
"""
import sys
if __name__ == '__main__':
    from .process_ownership import bind_pipeline_owner
    bind_pipeline_owner(sys.argv[1:])
import json
import signal
from threading import Event
CANCELLED=Event()
signal.signal(signal.SIGTERM,lambda *_:CANCELLED.set())
from pathlib import Path
from .codec import native_loads
from .runtime import ROOT

def invoke(request):
    action=request['action']
    fields={'normalize':{'action','capture','rawBytesHex'},'analyze':{'action','operation','inputRefs','payload'},'analyze-scientific':{'action','inputRef','request','documents'},'reopen':{'action','execution','result'},'reopen-retained':{'action','occurrence'},'inspect-product-occurrence':{'action','occurrence'},'inspect-spatial-source-occurrence':{'action','occurrence'},'inspect-bench-occurrence':{'action','occurrence'},'inspect-affine-occurrence':{'action','occurrence'}}
    if action not in fields or set(request)!=fields[action]:raise ValueError('pipeline-action-fields')
    if action=='normalize':
        from .source_normalizers import normalize
        return {'schema':'wls.normalized-candidates.v1','rows':normalize(bytes.fromhex(request['rawBytesHex']),request['capture'])}
    if action=='analyze-scientific':
        from .runtime import bind_ncp
        bind_ncp() # configure the pinned native registry imports
        from .scientific import RetainedDocumentResolver,register
        from .ncp import domain_recording,execute
        documents=request['documents']
        if type(documents) is not list or not 1<=len(documents)<=64:raise ValueError('scientific-document-limit')
        entries={}
        for d in documents:
            if set(d)!={'row','bytesHex'}:raise ValueError('scientific-document-fields')
            identity=d['row']['recordId']
            if identity in entries:raise ValueError('duplicate-scientific-document')
            entries[identity]={'row':d['row'],'bytes':bytes.fromhex(d['bytesHex'])}
        resolver=RetainedDocumentResolver(entries.get);payload=request['request']
        registry=register(resolver,cancelled=CANCELLED)
        run=domain_recording(payload,[request['inputRef']],mode='recorded')
        execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},payload['operation'],payload)
        return {'schema':'wls.ncp-retained-occurrence.v1','recording':run,'execution':execution,'result':result,
                'disposition':{'worker_cancelled':'cancelled','worker_time-limited':'time-limited','worker_failed':'failed'}.get(execution.get('refusal',{}).get('code'),execution['status'])}
    if action=='analyze':
        from .runtime import bind_ncp
        from .ncp import domain_recording, execute
        operation=request['operation']
        if operation not in ('wls.maritime.port-call-candidates.v1','wls.attachment.inspect-pdf.v1','wls.attachment.inspect.v1','wls.read.aggregate.v1','wls.read.temporal-join.v1','wls.read.chronological-paths.v1','wls.imagery.absolute-difference.v1','wls.material-exposure.v1','wls.corridor-evidence.v1','wls.procurement-revisions.v1','wls.temporal-features.v1','wls.geo.inspect-source.v1','wls.geo.read-features.v1','wls.geo.read-raster-window.v1','wls.geo.distance.v1','wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1','wls.framemapper.inspect-state.v1','wls.framemapper.inspect-industrial.v1','wls.framemapper.inspect-scenes.v1','bench.evaluate.v1','bench.verify-replay.v1','cbsr.affine-exact.v1'):raise ValueError('unsupported-retained-operation')
        payload=request['payload']
        if operation=='bench.verify-replay.v1':
            if type(payload) is not dict or set(payload)!={'bundleJson'} or type(payload['bundleJson']) is not str:
                raise ValueError('retained-bench-original-json-required')
            if len(payload['bundleJson'].encode())>131072:
                raise ValueError('retained-bench-bundle-budget')
            payload={'bundle':native_loads(payload['bundleJson'])}
        if operation=='cbsr.affine-exact.v1':
            if type(payload) is not dict or set(payload)!={'requestJson'} or type(payload['requestJson']) is not str:
                raise ValueError('retained-affine-original-json-required')
            if len(payload['requestJson'].encode())>131072:
                raise ValueError('retained-affine-request-budget')
            payload=native_loads(payload['requestJson'])
            from .retained_execution import validate_affine_payload
            validate_affine_payload(payload)
        if operation.startswith('bench.'):
            from .retained_execution import validate_bench_payload
            validate_bench_payload(operation,payload)
        if not request['inputRefs']:raise ValueError('admitted-input-refs-required')
        registry=bind_ncp(cancelled=CANCELLED)
        run=domain_recording(payload,request['inputRefs'],mode='recorded')
        execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},operation,payload)
        return {'schema':'wls.ncp-retained-occurrence.v1' if operation.startswith(('wls.geo.','wls.framemapper.')) else 'wls.ncp-domain-occurrence.v1','recording':run,'execution':execution,'result':result,
                'disposition':{'worker_cancelled':'cancelled','worker_time-limited':'time-limited','worker_failed':'failed'}.get(execution.get('refusal',{}).get('code'),execution['status'])}
    if action=='inspect-product-occurrence':
        from .runtime import bind_ncp
        bind_ncp() # Register validators; no worker is executed by inspection.
        from .retained_execution import inspect_product_occurrence
        return inspect_product_occurrence(request['occurrence'])
    if action=='inspect-spatial-source-occurrence':
        from .runtime import bind_ncp
        bind_ncp() # Register validators; inspection never executes a worker.
        from .retained_spatial import inspect_spatial_source_occurrence
        return inspect_spatial_source_occurrence(request['occurrence'])
    if action=='inspect-bench-occurrence':
        from .runtime import bind_ncp
        bind_ncp()
        from .retained_execution import inspect_bench_occurrence
        return inspect_bench_occurrence(request['occurrence'])
    if action=='inspect-affine-occurrence':
        from .runtime import bind_ncp
        bind_ncp()
        from .retained_execution import inspect_affine_occurrence
        return inspect_affine_occurrence(request['occurrence'])
    if action=='reopen-retained':
        occurrence=request['occurrence']
        if occurrence.get('schema') not in {'wls.ncp-domain-occurrence.v1','wls.ncp-retained-occurrence.v1'}:raise ValueError('retained-occurrence-schema')
        from .runtime import bind_ncp
        bind_ncp()
        from .ncp import OPERATIONS
        if occurrence['execution']['operation_id'] not in OPERATIONS:
            from .scientific import register,LedgerResolver
            register(LedgerResolver(lambda _:None)) # validators only; reopening never executes
        from .ncp import reopen
        return reopen(occurrence['execution'],occurrence['result'])
    if action=='reopen':
        from .runtime import bind_ncp
        bind_ncp() # Install native schema validators, without running an operation.
        from .ncp import reopen
        return reopen(request['execution'],request['result'])
    raise ValueError('unsupported-pipeline-action')

if __name__=='__main__':
    sys.stderr.write('WLS_PIPELINE_READY\n');sys.stderr.flush()
    raw=sys.stdin.buffer.read(1048577)
    if len(raw)>1048576:raise ValueError('pipeline-input-limit')
    result=invoke(native_loads(raw.decode('utf-8')))
    encoded=json.dumps(result,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
    if len(encoded)>1048576:raise ValueError('pipeline-output-limit')
    sys.stdout.buffer.write(encoded)
