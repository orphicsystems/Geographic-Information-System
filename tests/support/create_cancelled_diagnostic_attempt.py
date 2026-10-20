"""Actual fixed worker, cancelled only after original provider dispatch is observed."""
from pathlib import Path
import base64
import json
import sys
import time
from threading import Event

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/ncp/src')]
from wls.native_attempt_worker import _load_profile
from wls.native_diagnostic_attempts import DIAGNOSTIC_REQUIRED_CODE,NativeDiagnosticAttemptOwner
from wls.native_attempts import encode_native_attempt_reply
from wls.runtime import host

request=json.load(sys.stdin);config=request['configuration'];cancelled=Event()
pins,limits=_load_profile('native-diagnostic-attempt-owner-profile.json',DIAGNOSTIC_REQUIRED_CODE)
def observe(frame):
    if frame['schema']=='wls.native-attempt-provider-dispatch.v1':
        cancelled.set()
with NativeDiagnosticAttemptOwner(
    host(limits),emit=observe,payload=config['payload'],artifact_refs=config['artifactRefs'],
    source_bytes=base64.b64decode(config['sourceBytesBase64'],validate=True),
    owner_scope=config['scope'],output_root=Path(sys.argv[1]),code_pins=pins,
    authorization_valid_until=(time.time()+60)*1000,cancelled=cancelled,
) as owner:
    sys.stdout.buffer.write(encode_native_attempt_reply(owner.execute(request['attempt'])))
