"""Separate fixed owner CLI. Original native claims and one bounded artifact read."""
import sys
if __name__=='__main__':
    from .process_ownership import bind_pipeline_owner
    bind_pipeline_owner(sys.argv[1:3])

import signal
from threading import Event
CANCELLED=Event()
if __name__=='__main__':
    signal.signal(signal.SIGTERM,lambda *_:CANCELLED.set())

from .codec import native_loads
from .runtime import ROOT, host
from .native_attempt_worker import _keys, _arguments, _source_bytes, _load_profile
from .native_attempts import _bytes_descriptor, encode_native_attempt_reply
from .native_async_attempt_worker import Frames, MAX_INPUT, MAX_REPLY
from .native_diagnostic_attempts import DIAGNOSTIC_REQUIRED_CODE, NativeDiagnosticAttemptOwner


def invoke(request, *, output_root, mode, emit):
    action=request.get('action') if type(request) is dict else None
    _keys(request,{'schema','action','attempt','authorizationValidUntil','configuration'}
          | ({'artifactId'} if action=='read-artifact' else {'replay'} if action=='replay' else set()))
    if (request['schema']!='wls.native-diagnostic-attempt-request.v1'
        or action not in {'execute','reopen','read-artifact','replay'}
        or mode not in {'initialize','resume'} or mode=='initialize' and action!='execute'):
        raise ValueError('native-diagnostic-action')
    config=request['configuration']
    _keys(config,{'scope','payload','artifactRefs','sourceBytesBase64'})
    original=_source_bytes(config['sourceBytesBase64'])
    if CANCELLED.is_set():
        raise ValueError('native-diagnostic-cancelled-before-construction')
    pins,limits=_load_profile('native-diagnostic-attempt-owner-profile.json',DIAGNOSTIC_REQUIRED_CODE)
    sys.path.insert(0,str(ROOT/'adapters/vendor/ncp/src'))
    with NativeDiagnosticAttemptOwner(
        host(limits),emit=emit,payload=config['payload'],artifact_refs=config['artifactRefs'],
        source_bytes=original,owner_scope=config['scope'],output_root=output_root,code_pins=pins,
        authorization_valid_until=request['authorizationValidUntil'],cancelled=CANCELLED,
        resume=mode=='resume',
    ) as owner:
        if action=='read-artifact':
            return owner.read_artifact(request['attempt'],request['artifactId'])
        if action=='replay':
            replay=request['replay']
            _keys(replay,{'intentRef','intentFile'})
            return owner.replay(request['attempt'],intent_ref=replay['intentRef'],
                                intent_file=replay['intentFile'])
        return owner.execute(request['attempt']) if action=='execute' else owner.reopen(request['attempt'])


def main(arguments):
    root,mode=_arguments(arguments)
    sys.stderr.write('WLS_NATIVE_DIAGNOSTIC_ATTEMPT_READY\n');sys.stderr.flush()
    raw=sys.stdin.buffer.read(MAX_INPUT+1)
    if len(raw)>MAX_INPUT:
        raise ValueError('native-diagnostic-input-budget')
    request=native_loads(raw.decode())
    frames=Frames(sys.stdout.buffer)
    reply=invoke(request,output_root=root,mode=mode,emit=frames.emit)
    original=encode_native_attempt_reply(reply)
    if request['action']=='read-artifact':
        # Separate fixed transport; never enlarge the existing async terminal.
        if frames.total or len(original)+1>1048576:
            raise ValueError('native-diagnostic-artifact-wire-bound')
        sys.stdout.buffer.write(original+b'\n');sys.stdout.buffer.flush()
    else:
        if len(original)>MAX_REPLY:
            raise ValueError('native-diagnostic-original-reply-budget')
        frames.emit({'schema':'wls.native-attempt-terminal.v1','reply':_bytes_descriptor(original)})


if __name__=='__main__':
    try:
        main(sys.argv[1:])
    except Exception:
        sys.stderr.write('WLS_NATIVE_DIAGNOSTIC_ATTEMPT_REFUSED\n');sys.stderr.flush()
        raise SystemExit(1) from None
