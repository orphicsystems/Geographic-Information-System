"""CPU native replay bounds with authored failure/control, not Ledger authority."""
from pathlib import Path
import argparse
import json
import sys
import tempfile
import time
from collections import Counter

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'tests'),str(ROOT/'adapters/vendor/ncp/src')]
from test_native_diagnostic_replay import control, replay_worker
from test_native_diagnostic_attempts import owner
from test_native_attempts import configuration
from wls.codec import native_loads
from wls.native_attempts import encode_native_attempt_reply
from wls.native_worker_diagnostics import MAX_ARTIFACTS, MAX_ROOT_BYTES, sha
from wls.private_package import source_files


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',required=True,type=Path)
    args=parser.parse_args()
    manifest=json.loads((ROOT/'docs/qualification/source-manifest.json').read_text())
    source_files(ROOT,manifest)
    if args.output.exists():
        raise ValueError('qualification-output-exists')
    started=time.monotonic();events=[];rows=[];controls=[]
    largest_part=largest_reply=largest_readback=largest_intent=0
    config=configuration(maximum=True)
    with tempfile.TemporaryDirectory(prefix='wls-diagnostic-replay-bounds-') as temporary:
        path=Path(temporary);fixed,code=replay_worker(path/'first',maximum=True)
        with owner(path/'native',fixed,config=config,emit=events.append,
                   authorization_valid_until=(time.time()+300)*1000) as active:
            original=active.execute('maximum_original')
            assert original['nativeResponse']['status']=='completed'
            for number in range(1,8):
                attempt,intent=control(original,config,mutate=lambda body:body.update(
                    requestId='replay-request-'+f'{number:032x}'))
                controls.append((attempt,intent));largest_intent=max(largest_intent,intent['intent_file']['sizeBytes'])
                reply=active.replay(attempt,**intent);info=reply['diagnostics']
                assert reply['nativeResponse']['status']=='incomplete' and reply['inspection']['resultId'] is None
                assert info['state']=='bound' and info['workerStatus']=='failed' and info['exitCode']==9
                assert reply['inspection']['executionId']!=original['inspection']['executionId']
                assert reply['inspection']['sessionId']!=original['inspection']['sessionId']
                largest_readback=max(largest_readback,len(encode_native_attempt_reply(reply)))
                for stream in info['streams'].values():
                    assert stream['sizeBytes']==1048576 and len(stream['parts'])==2
                    for binding in stream['parts']:
                        part=active.read_artifact(attempt,binding['artifact_id'])
                        largest_part=max(largest_part,binding['size_bytes'])
                        largest_reply=max(largest_reply,len(encode_native_attempt_reply(part))+1)
                rows.append({'attempt':attempt,'executionId':info['executionId'],
                             'receipt':info['receipt'],'streams':info['streams'],
                             'responseDigest':reply['responseFile']['sha256'],
                             'intentDigest':intent['intent_file']['sha256']})
            state,artifacts,_=active._snapshot()
            count=len(artifacts);total=sum(map(len,artifacts.values()))
            assert len(state['attempts'])==8 and count<=MAX_ARTIFACTS and total<=MAX_ROOT_BYTES
            values=[native_loads(raw.decode()) for raw in artifacts.values()]
            schemas=Counter(v['metadata']['diagnostic']['schema'] for v in values if v.get('schema')=='ciw.artifact.v1')
            assert schemas=={'wls.native-worker-diagnostic-part.v1':28,'wls.native-worker-diagnostics.v1':7}
            assert active.reopen('maximum_original')['artifacts']==original['artifacts']
            ninth,intent=control(original,config,mutate=lambda body:body.update(requestId='replay-request-'+'f'*32))
            try:
                active.replay(ninth,**intent)
            except ValueError as error:
                assert str(error)=='native-attempt-capacity'
            else:
                raise AssertionError('ninth native attempt accepted')
        def never_execute(*args,**kwargs):
            raise AssertionError('read-only replay recovery dispatched')
        fixed[0].execute_diagnostic=never_execute
        with owner(path/'native',fixed,config=config,resume=True,
                   authorization_valid_until=(time.time()+300)*1000) as active:
            assert active.reopen('maximum_original')['artifacts']==original['artifacts']
            for row,(attempt,intent) in zip(rows,controls,strict=True):
                reply=active.replay(attempt,**intent)
                assert reply['reusedResponse'] is True and reply['responseFile']['sha256']==row['responseDigest']
                assert reply['diagnostics']['receipt']==row['receipt']
    claims=[f for f in events if f['schema']=='wls.native-attempt-accepted.v1']
    assert len(claims)==8
    largest_claim=max(len(json.dumps(f,ensure_ascii=False,separators=(',',':')).encode())+1 for f in claims)
    assert largest_reply<=1048576 and largest_readback<=524288 and largest_claim<=131072 and largest_intent<=16384
    source_files(ROOT,manifest)
    result={'schema':'wls.native-diagnostic-replay-bounds-qualification.v1','status':'pass',
            'sourceRevision':manifest['revision'],'elapsedSeconds':time.monotonic()-started,
            'scope':'Actual original native replay, unchanged RecoveryStore and bounded worker. Authored trusted failure program and standalone control bytes; no Ledger admission, genuine rights, production or scientific qualification.',
            'fixtureCodeDigest':sha(code.encode()),'attemptCount':8,'replayCount':7,
            'originalExecutionId':original['inspection']['executionId'],'originalResponseDigest':original['responseFile']['sha256'],
            'diagnosticSchemas':dict(schemas),'originalArtifacts':count,'retainedBytes':total,
            'largestNativePartBytes':largest_part,'largestArtifactReplyBytesIncludingNewline':largest_reply,
            'largestAttemptReadbackBytes':largest_readback,'largestClaimFrameBytes':largest_claim,
            'largestIntentBytes':largest_intent,'attempts':rows,
            'limits':{'attempts':8,'artifacts':MAX_ARTIFACTS,'retainedBytes':MAX_ROOT_BYTES,
                      'nativeArtifactBytes':1048576,'artifactReplyBytes':1048576,
                      'attemptReadbackBytes':524288,'claimFrameBytes':131072,'intentBytes':16384}}
    with args.output.open('x') as output:
        json.dump(result,output,indent=2);output.write('\n')
    print(json.dumps({k:v for k,v in result.items() if k not in {'attempts','scope'}}))


if __name__=='__main__':
    main()
