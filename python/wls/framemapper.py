"""Fixed pinned TypeScript scientific worker. Never accepts a path or command."""
import hashlib
from pathlib import Path
from .codec import digest,native_loads
from .runtime import ROOT
from .workers import Worker,WorkerHost,Limits
OPERATIONS={'wls.framemapper.inspect-state.v1':'wls.framemapper-economy-request.v1','wls.framemapper.inspect-industrial.v1':'wls.framemapper-industrial-request.v1','wls.framemapper.inspect-scenes.v1':'wls.framemapper-scenes-request.v1'}
SOURCES={'services/framemapper-worker/main.mjs','adapters/framemapper/economy.ts','adapters/framemapper/industrial.ts','adapters/framemapper/scenes.ts','adapters/framemapper/scenes-core.ts','adapters/framemapper/scene-context.ts','adapters/framemapper/upstream/industrialObservationQuality.ts','adapters/framemapper/upstream/types.ts','contracts/codec.ts','contracts/json-wire.ts'}
def pins():
    path=ROOT/'docs/qualification/current/framemapper-build.json'
    if not path.is_file():raise ValueError('framemapper-worker-not-built')
    r=native_loads(path.read_bytes())
    if r.get('schema')!='wls.framemapper-runtime.v1' or r.get('nodeVersion')!='v24.19.0' or {s['path'] for s in r['sourcePins']}!=SOURCES or len(r['sourcePins'])!=len(SOURCES):raise ValueError('framemapper-build-contract')
    entries=[(str(ROOT/s['path']),s['digest']) for s in r['sourcePins']]+[(r['nodeExecutable'],r['nodeDigest']),(str(ROOT/'local-results/framemapper-worker.mjs'),r['bundleDigest'])]
    for p,d in entries:
        if 'sha256:'+hashlib.sha256(Path(p).read_bytes()).hexdigest()!=d:raise ValueError('framemapper-code-pin-mismatch')
    return r,entries

def invoke(operation,payload):
    if operation not in OPERATIONS or payload.get('schema')!=OPERATIONS[operation]:raise ValueError('framemapper-operation-unregistered')
    r,entries=pins();identity=digest({'nodeVersion':r['nodeVersion'],'nodeDigest':r['nodeDigest'],'sourcePins':r['sourcePins']})
    argv=(r['nodeExecutable'],'--jitless','--max-old-space-size=96','--max-semi-space-size=4',str(ROOT/'local-results/framemapper-worker.mjs'))
    worker=Worker(argv,identity,(),tuple(entries))
    receipt=WorkerHost({operation:worker},Limits(wall_seconds=10)).execute(operation,payload)
    if receipt['status']!='completed':raise ValueError('framemapper-worker-'+receipt['status'])
    return {'schema':'wls.framemapper-worker-binding.v1','nativeResult':receipt['output'],'nativeOutputDigest':receipt['nativeOutputDigest'],'nativeOutputBytesHex':receipt['nativeOutputBytesHex'],'workerCodeDigest':identity,'retainedInputRef':payload['inputRef'],'scope':'Pure inspection of proposed state; native Ledger admission, identity decisions and verification remain separate.'}
