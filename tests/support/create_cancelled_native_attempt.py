"""Owned cancellation fixture over actual NCP; never a production provider.

The same cancellation Event used by the fixed CLI is set synchronously when the
original durable claim is observed. No WorkerHost output/receipt is fabricated.
"""
import json
from pathlib import Path
import sys
from threading import Event
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
from wls.codec import native_loads
from wls.native_attempt_worker import _keys, _load_profile, _source_bytes
from wls.native_async_attempts import NativeAsyncAttemptOwner, ASYNC_REQUIRED_CODE
from wls.runtime import host

request = native_loads(sys.stdin.buffer.read(131073).decode('utf-8'))
action = request.get('action')
_keys(request, {'action', 'attempt', 'configuration'} | ({'replay'} if action == 'replay' else set()))
if action not in {'execute', 'replay'} or len(sys.argv) != 2:
    raise ValueError('cancelled-native-fixture-action')
configuration = request['configuration']
_keys(configuration, {'scope', 'payload', 'artifactRefs', 'sourceBytesBase64'})
pins, limits = _load_profile('native-async-attempt-owner-profile.json', ASYNC_REQUIRED_CODE)
sys.path.insert(0, str(ROOT / 'adapters/vendor/ncp/src'))
cancelled = Event()
observations = []


def observe(frame):
    observations.append(frame['schema'])
    if frame['schema'] == 'wls.native-attempt-accepted.v1':
        cancelled.set()


with NativeAsyncAttemptOwner(
    host(limits), emit=observe, cancelled=cancelled, code_pins=pins,
    payload=configuration['payload'], artifact_refs=configuration['artifactRefs'],
    source_bytes=_source_bytes(configuration['sourceBytesBase64']),
    owner_scope=configuration['scope'], output_root=Path(sys.argv[1]),
    authorization_valid_until=int(time.time() * 1000) + 60000,
    resume=action == 'replay',
) as owner:
    if action == 'replay':
        _keys(request['replay'], {'intentRef', 'intentFile'})
        value = owner.replay(request['attempt'], intent_ref=request['replay']['intentRef'],
                             intent_file=request['replay']['intentFile'])
    else:
        value = owner.execute(request['attempt'])
assert value['nativeState'] == 'finished'
assert value['nativeResponse']['status'] == 'incomplete'
assert value['inspection']['disposition'] == 'cancelled'
assert value['inspection']['resultId'] is None
assert observations == ['wls.native-attempt-accepted.v1']
print(json.dumps({'nativeState': value['nativeState'], 'inspection': value['inspection'],
                  'observations': observations}))
