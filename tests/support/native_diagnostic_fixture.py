"""Test-only real native failures; never imported by runtime bootstrap."""
from pathlib import Path
import json
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'tests'),str(ROOT/'adapters/vendor/ncp/src')]
from test_native_diagnostic_attempts import worker,owner
from wls.native_attempts import encode_native_attempt_reply

destination=Path(sys.argv[1])
destination.mkdir()
maximum=len(sys.argv)>2 and sys.argv[2]=='maximum'
code=('import os;raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(9)'
      if maximum else 'import os;os.write(1,b"bad\\x00\\xff");os.write(2,b"stderr\\xff");raise SystemExit(7)')
request=json.load(sys.stdin)
config=request['configuration']
import base64
configured={'payload':config['payload'],'artifact_refs':config['artifactRefs'],
            'source_bytes':base64.b64decode(config['sourceBytesBase64'],validate=True),
            'owner_scope':config['scope']}
events=[]
with owner(destination/'native',worker(code),config=configured,emit=events.append) as active:
    reply=active.execute(request['attempt'])
    (destination/'reply.json').write_bytes(encode_native_attempt_reply(reply))
    info=reply['diagnostics']
    for binding in [info['receipt'],*[b for s in info['streams'].values() for b in s['parts']]]:
        raw=encode_native_attempt_reply(active.read_artifact(request['attempt'],binding['artifact_id']))
        (destination/(binding['artifact_id']+'.json')).write_bytes(raw)
(destination/'events.json').write_text(json.dumps(events))
