"""Run a fixed public source through real DAF/SCOUT into noncanonical review material.
Requires an explicitly supplied, currently qualified source profile. This command
does not manufacture a rights approver or a canonical admission authority.
"""
import argparse
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/data-intake')]
from wls.source_transport import ENDPOINTS,capture_with_retry
from wls.source_normalizers import normalize,NORMALIZERS
from wls.intake import acquire,source_binding
from wls.rights import evaluate
from daf.orchestration.source_registry import SourceDefinition

def collect(source_id,profile,root):
    if source_id not in NORMALIZERS or profile.get('sourceId')!=source_id:raise ValueError('qualified-source-profile-binding-required')
    if source_id not in ENDPOINTS:raise ValueError('source-credentials-or-transport-unqualified')
    endpoint=ENDPOINTS[source_id];at=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    for action in ('access','retention','transformation'):
        if not evaluate(profile,action,endpoint.product,at)['allowed']:raise ValueError('rights-blocked:'+action)
    receipt={};raw=None
    def fetch(_since):
        nonlocal receipt,raw
        series,raw=capture_with_retry(source_id,max_bytes=262144)
        receipt={**(series['attempts'][-1] if series['attempts'] else {'sourceId':source_id}),
                 'status':series['status'],'captureSeries':series}
        if raw is None:raise OSError('fixed-source-capture-failed')
        return [(endpoint.url,raw.decode('utf-8'),receipt['receivedAt'])]
    source=SourceDefinition(source_id,source_id,'logistics','wls:'+source_id,capabilities=('incremental',))
    result=acquire(root/'daf',source,source_binding(source_id,fetch),profile,product=endpoint.product,requested_at=at,plan_id='wls:'+source_id)
    profile_bytes=json.dumps(profile,sort_keys=True,separators=(',',':')).encode()
    receipt.update(intake=result,rightsProfileDigest='sha256:'+hashlib.sha256(profile_bytes).hexdigest(),product=endpoint.product)
    out=root/'review';out.mkdir(parents=True,exist_ok=True)
    stamp=hashlib.sha256(json.dumps(receipt,sort_keys=True).encode()).hexdigest()
    folder=out/stamp;folder.mkdir()
    (folder/'capture.json').write_text(json.dumps(receipt,indent=2)+'\n')
    (folder/'qualification.json').write_bytes(profile_bytes)
    if raw is not None:
        (folder/'source.raw').write_bytes(raw)
        if result['nativeOutcome'] in ('acquired','duplicate') and not result['checkpointFailed']:
            rows=normalize(raw,receipt)
            (folder/'normalized.json').write_text(json.dumps({'schema':'wls.normalized-candidates.v1','rows':rows},ensure_ascii=False,indent=2)+'\n')
    return folder,receipt

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',choices=sorted(NORMALIZERS));p.add_argument('--profile',type=Path,required=True);p.add_argument('--root',type=Path,required=True)
    args=p.parse_args();folder,receipt=collect(args.source,json.loads(args.profile.read_text()),args.root)
    print(json.dumps({'reviewDirectory':str(folder.resolve()),'status':receipt['status'],'nativeOutcome':receipt['intake']['nativeOutcome'],'canonicalAdmission':False}))
