"""Trusted pinned local bindings; no provider import paths are accepted from requests."""
from pathlib import Path
import hashlib
import json
import sys
from .workers import Worker, WorkerHost, Limits
from .codec import digest
from .ncp import OPERATIONS

ROOT=Path(__file__).resolve().parents[2]

def host(limits=Limits()):
    manifest=json.loads((ROOT/'docs/reference-inventory/vendored-runtime.json').read_text())
    pins=[]
    for entry in manifest:
        path=ROOT/entry['destination']
        actual=hashlib.sha256(path.read_bytes()).hexdigest()
        if actual!=entry['sha256']:raise ValueError('vendor-runtime-pin-mismatch:'+entry['destination'])
        pins.append((str(path),'sha256:'+actual))
    for path in sorted((ROOT/'python/wls').glob('*.py')):
        pins.append((str(path),'sha256:'+hashlib.sha256(path.read_bytes()).hexdigest()))
    for path in [ROOT/'services/geospatial-worker/src/main.rs',ROOT/'services/geospatial-worker/src/raster.rs',ROOT/'services/geospatial-worker/src/intersection.rs',ROOT/'apps/bevy-dashboard/src/codec.rs',ROOT/'adapters/vendor/rustgis-cog/cog.rs',ROOT/'Cargo.lock',ROOT/'target/debug/wls-geospatial-worker']:
        if path.is_file():pins.append((str(path),'sha256:'+hashlib.sha256(path.read_bytes()).hexdigest()))
    frame_receipt=ROOT/'docs/qualification/current/framemapper-build.json'
    if frame_receipt.is_file():
        from .framemapper import pins as frame_pins
        _,frame_files=frame_pins();pins.extend(frame_files)
    pins.append((sys.executable,'sha256:'+hashlib.sha256(Path(sys.executable).read_bytes()).hexdigest()))
    identity=digest([{'path':str(Path(p).relative_to(ROOT)) if Path(p).is_relative_to(ROOT) else 'python-executable','digest':d} for p,d in pins])
    paths=(str(ROOT/'python'),str(ROOT/'adapters/vendor/bench'),str(ROOT/'adapters/vendor/recompiler/src'))
    worker=Worker((sys.executable,'-B','-X','pycache_prefix=isolated-bytecode','-m','wls.instrument_worker'),identity,paths,tuple(pins))
    workers={op:worker for op in OPERATIONS}
    # PDF parsing has its own pinned third-party implementation identity. Verify
    # installed source bytes against the independently hash-checked wheel before
    # importing or executing the parser; cache files are not executable inputs.
    from importlib.metadata import distribution
    pdf_manifest_path=ROOT/'source-registry/pdf-runtime.json'
    pdf_manifest=json.loads(pdf_manifest_path.read_text())
    package=distribution('pypdf')
    if package.version!=pdf_manifest['version']:raise ValueError('pdf-runtime-version')
    pdf_pins=[]
    package_root=package.locate_file('pypdf')
    installed={'pypdf/'+str(p.relative_to(package_root)) for p in package_root.rglob('*.py')}
    expected={entry['path'] for entry in pdf_manifest['files']}
    if installed!=expected:raise ValueError('pdf-runtime-membership')
    for entry in pdf_manifest['files']:
        path=package.locate_file(entry['path'])
        if hashlib.sha256(path.read_bytes()).hexdigest()!=entry['sha256']:raise ValueError('pdf-runtime-pin')
        pdf_pins.append((str(path),'sha256:'+entry['sha256']))
    pdf_pins.append((str(pdf_manifest_path),'sha256:'+hashlib.sha256(pdf_manifest_path.read_bytes()).hexdigest()))
    pdf_identity=digest({'worker':identity,'dependency':pdf_manifest})
    workers['wls.attachment.inspect-pdf.v1']=Worker(worker.argv,pdf_identity,paths,tuple(pins+pdf_pins))
    return WorkerHost(workers,limits)

def bind_ncp(*, cancelled=None):
    sys.path.insert(0,str(ROOT/'adapters/vendor/ncp/src'))
    from .ncp import register
    return register(host(), cancelled=cancelled)
