"""Fixed framed native attempt owner; Node owns asynchronous scheduling.

All scientific execution and durable claims remain in the pinned NCP host.
No request selects executable, provider, profile, filesystem root or resources.
"""
import sys
if __name__ == '__main__':
    from .process_ownership import bind_pipeline_owner
    bind_pipeline_owner(sys.argv[1:3])

import signal
from threading import Event
CANCELLED = Event()
if __name__ == '__main__':
    signal.signal(signal.SIGTERM, lambda *_: CANCELLED.set())

import json
from .codec import native_loads
from .runtime import ROOT, host
from .native_attempt_worker import _keys, _arguments, _source_bytes, _load_profile
from .native_attempts import _bytes_descriptor, encode_native_attempt_reply
from .native_async_attempts import ASYNC_REQUIRED_CODE, NativeAsyncAttemptOwner

MAX_INPUT = 131072
MAX_OUTPUT = 1048576
MAX_REPLY = 524288


class Frames:
    """At most one original claim, one dispatch observation and one terminal."""
    def __init__(self, output):
        self.output = output
        self.total = 0
        self.accepted = self.provider = self.terminal = False

    def emit(self, frame):
        schema = frame.get('schema') if type(frame) is dict else None
        if schema == 'wls.native-attempt-accepted.v1':
            if self.accepted or self.provider or self.terminal:
                raise ValueError('native-async-claim-order')
            limit = 131072
        elif schema == 'wls.native-attempt-provider-dispatch.v1':
            if not self.accepted or self.provider or self.terminal:
                raise ValueError('native-async-provider-order')
            limit = 16384
        elif schema == 'wls.native-attempt-terminal.v1':
            if self.terminal:
                raise ValueError('native-async-terminal-order')
            limit = 750000
        else:
            raise ValueError('native-async-frame-schema')
        raw = json.dumps(frame, ensure_ascii=False, allow_nan=False,
                         separators=(',', ':')).encode() + b'\n'
        if len(raw) > limit or self.total + len(raw) > MAX_OUTPUT:
            raise ValueError('native-async-output-budget')
        # Advance only after the complete frame has been written and flushed.
        self.output.write(raw)
        self.output.flush()
        self.total += len(raw)
        if schema == 'wls.native-attempt-accepted.v1': self.accepted = True
        elif schema == 'wls.native-attempt-provider-dispatch.v1': self.provider = True
        else: self.terminal = True


def invoke(request, *, output_root, mode, emit):
    action = request.get('action') if type(request) is dict else None
    _keys(request, {'schema', 'action', 'attempt', 'authorizationValidUntil', 'configuration'}
          | ({'replay'} if action == 'replay' else set()))
    if (request['schema'] != 'wls.native-async-attempt-request.v1'
            or request['action'] not in {'execute', 'reopen', 'replay'}
            or mode not in {'initialize', 'resume'}
            or mode == 'initialize' and request['action'] != 'execute'):
        raise ValueError('native-async-action')
    config = request['configuration']
    _keys(config, {'scope', 'payload', 'artifactRefs', 'sourceBytesBase64'})
    original = _source_bytes(config['sourceBytesBase64'])
    if CANCELLED.is_set():
        raise ValueError('native-async-cancelled-before-construction')
    pins, limits = _load_profile('native-async-attempt-owner-profile.json', ASYNC_REQUIRED_CODE)
    sys.path.insert(0, str(ROOT / 'adapters/vendor/ncp/src'))
    with NativeAsyncAttemptOwner(
        host(limits), emit=emit, payload=config['payload'],
        artifact_refs=config['artifactRefs'], source_bytes=original,
        owner_scope=config['scope'], output_root=output_root, code_pins=pins,
        authorization_valid_until=request['authorizationValidUntil'],
        cancelled=CANCELLED, resume=mode == 'resume',
    ) as owner:
        if action == 'replay':
            replay = request['replay']
            _keys(replay, {'intentRef', 'intentFile'})
            return owner.replay(request['attempt'], intent_ref=replay['intentRef'],
                                intent_file=replay['intentFile'])
        return (owner.execute(request['attempt']) if action == 'execute'
                else owner.reopen(request['attempt']))


def main(arguments):
    root, mode = _arguments(arguments)
    sys.stderr.write('WLS_NATIVE_ASYNC_ATTEMPT_READY\n')
    sys.stderr.flush()
    raw = sys.stdin.buffer.read(MAX_INPUT + 1)
    if len(raw) > MAX_INPUT:
        raise ValueError('native-async-input-budget')
    if CANCELLED.is_set():
        raise ValueError('native-async-cancelled-before-request')
    request = native_loads(raw.decode('utf-8'))
    frames = Frames(sys.stdout.buffer)
    reply = invoke(request, output_root=root, mode=mode, emit=frames.emit)
    original = encode_native_attempt_reply(reply)
    if len(original) > MAX_REPLY:
        raise ValueError('native-async-original-reply-budget')
    frames.emit({'schema': 'wls.native-attempt-terminal.v1',
                 'reply': _bytes_descriptor(original)})


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except Exception:
        sys.stderr.write('WLS_NATIVE_ASYNC_ATTEMPT_REFUSED\n')
        sys.stderr.flush()
        raise SystemExit(1) from None
