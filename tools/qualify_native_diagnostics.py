"""Frozen-source, CPU-only maximum diagnostics through the original native owner.

The trusted failure program is an authored technical fixture. This measures the
new profile's native store/transport bounds, not scientific or production claims.
"""
from pathlib import Path
import argparse
import json
import sys
import tempfile
import time
from collections import Counter

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'tests'),str(ROOT/'adapters/vendor/ncp/src')]
from test_native_diagnostic_attempts import worker,owner
from test_native_attempts import configuration
from wls.native_attempts import encode_native_attempt_reply
from wls.codec import native_loads
from wls.native_worker_diagnostics import MAX_ARTIFACTS,MAX_ROOT_BYTES,sha
from wls.private_package import source_files

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',required=True,type=Path)
    args=parser.parse_args()
    manifest=json.loads((ROOT/'docs/qualification/source-manifest.json').read_text())
    source_files(ROOT,manifest)
    if args.output.exists():
        raise ValueError('qualification-output-exists')
    code='import os;raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(9)'
    fixed=worker(code);observations=[];rows=[];largest_part=largest_reply=largest_readback=0
    started=time.monotonic()
    with tempfile.TemporaryDirectory(prefix='wls-native-diagnostic-bounds-') as temporary:
        root=Path(temporary)/'native'
        with owner(root,fixed,config=configuration(maximum=True),emit=observations.append,
                   authorization_valid_until=(time.time()+300)*1000) as active:
            for number in range(8):
                reply=active.execute('maximum_'+str(number))
                info=reply['diagnostics']
                assert info['state']=='bound' and info['workerStatus']=='failed'
                assert info['exitCode']==9 and reply['inspection']['resultId'] is None
                largest_readback=max(largest_readback,len(encode_native_attempt_reply(reply)))
                for stream in info['streams'].values():
                    assert stream['sizeBytes']==1048576 and len(stream['parts'])==2
                    for binding in stream['parts']:
                        part=active.read_artifact(reply['attempt'],binding['artifact_id'])
                        largest_part=max(largest_part,binding['size_bytes'])
                        largest_reply=max(largest_reply,len(encode_native_attempt_reply(part))+1)
                rows.append({'attempt':reply['attempt'],'executionId':info['executionId'],
                             'receipt':info['receipt'],'streams':info['streams'],
                             'responseDigest':reply['responseFile']['sha256']})
            state,artifacts,_=active._snapshot()
            count=len(artifacts);total=sum(map(len,artifacts.values()))
            # Native immutable experiment bytes can be reused across attempts.
            # Measure actual membership; 66 is an upper bound, not a quota.
            assert 2<=count<=MAX_ARTIFACTS and total<=MAX_ROOT_BYTES, (count,total)
            values=[native_loads(raw.decode()) for raw in artifacts.values()]
            schemas=Counter(v.get('schema','workspace' if 'workspace_version' in v else 'run.v1') for v in values)
            diagnostic_schemas=Counter(v['metadata']['diagnostic']['schema'] for v in values
                                       if v.get('schema')=='ciw.artifact.v1')
            assert diagnostic_schemas=={'wls.native-worker-diagnostic-part.v1':32,
                                        'wls.native-worker-diagnostics.v1':8},diagnostic_schemas
            try:active.execute('ninth')
            except ValueError as error:
                assert str(error)=='native-attempt-capacity'
            else:raise AssertionError('ninth attempt accepted')
        # Recovery uses the unchanged original native reader on all 66 artifacts.
        def never_execute(*args,**kwargs):
            raise AssertionError('read-only recovery dispatched a worker')
        fixed[0].execute_diagnostic=never_execute
        with owner(root,fixed,config=configuration(maximum=True),resume=True,
                   authorization_valid_until=(time.time()+300)*1000) as restored:
            for row in rows:
                readback=restored.execute(row['attempt'])
                assert readback['reusedResponse'] is True
                assert readback['responseFile']['sha256']==row['responseDigest']
                assert readback['diagnostics']['receipt']==row['receipt']
    assert largest_reply<=1048576 and largest_readback<=524288
    claims=[f for f in observations if f['schema']=='wls.native-attempt-accepted.v1']
    assert len(claims)==8
    largest_claim=max(len(json.dumps(f,ensure_ascii=False,separators=(',',':')).encode())+1 for f in claims)
    assert largest_claim<=131072
    source_files(ROOT,manifest)
    result={'schema':'wls.native-diagnostics-bounds-qualification.v1','status':'pass',
            'sourceRevision':manifest['revision'],'elapsedSeconds':time.monotonic()-started,
            'scope':'Authored trusted failure program; actual native execute, RecoveryStore, seals, bounded worker and read-only recovery. CPU only; no production or scientific acceptance.',
            'fixtureCodeDigest':sha(code.encode()),'attemptCount':len(rows),
            'artifactSchemas':dict(schemas),'diagnosticSchemas':dict(diagnostic_schemas),
            'originalArtifacts':count,'retainedBytes':total,'largestNativePartBytes':largest_part,
            'largestArtifactReplyBytesIncludingNewline':largest_reply,
            'largestAttemptReadbackBytes':largest_readback,'largestClaimFrameBytes':largest_claim,
            'limits':{'attempts':8,'artifacts':MAX_ARTIFACTS,'retainedBytes':MAX_ROOT_BYTES,
                      'nativeArtifactBytes':1048576,'artifactReplyBytes':1048576,
                      'attemptReadbackBytes':524288,'claimFrameBytes':131072},
            'attempts':rows}
    with args.output.open('x') as output:json.dump(result,output,indent=2);output.write('\n')
    print(json.dumps({k:v for k,v in result.items() if k not in {'attempts','scope'}}))

if __name__=='__main__':
    main()
