"""Pinned fixed Rust worker binding. No shell, URL, filesystem selector or session authority."""
import hashlib
from .codec import native_loads
from .runtime import ROOT
from .workers import Worker,WorkerHost,Limits

OPERATIONS=('wls.geo.inspect-source.v1','wls.geo.read-features.v1','wls.geo.distance.v1','wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1','wls.geo.read-raster-window.v1')
def invoke(operation,payload):
    if operation not in OPERATIONS:raise ValueError('spatial-operation-unregistered')
    if set(payload)!={'crs','verticalDatum','inputRef','payload'}:raise ValueError('spatial-payload-fields')
    binary=ROOT/'target/debug/wls-geospatial-worker'
    if not binary.is_file():raise ValueError('spatial-worker-not-built')
    digest='sha256:'+hashlib.sha256(binary.read_bytes()).hexdigest()
    worker=Worker((str(binary),),digest,(),((str(binary),digest),))
    request={'operation':operation,**payload}
    receipt=WorkerHost({operation:worker},Limits(wall_seconds=10)).execute(operation,request)
    if receipt['status']!='completed':raise ValueError('spatial-worker-'+receipt['status'])
    return {'schema':'wls.spatial-worker-binding.v1','nativeResult':receipt['output'],
            'nativeOutputDigest':receipt['nativeOutputDigest'],'nativeOutputBytesHex':receipt['nativeOutputBytesHex'],
            'workerCodeDigest':digest,'retainedInputRef':payload['inputRef'],
            'scope':'Bounded geometry computation; caller references are not independent source-truth attestation.'}
