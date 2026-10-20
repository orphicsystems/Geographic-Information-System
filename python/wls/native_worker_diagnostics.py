"""Bounded diagnostic artifact values, before any native/canonical retention.

Only the original AgentHost may assign native artifact bindings. These helpers
neither write files nor establish that a native execution references a capture.
The owner must separately validate that terminal refusal binding.
"""
from copy import deepcopy
import base64
import hashlib
import math
import re

from .codec import canonical, digest, native_loads
from .workers import Limits, WorkerCapture

PROFILE = 'wls.native-attempt-point-4k-diagnostics.v1'
PROVIDER = 'wls.native-attempt-point-4k-diagnostics-worker.v1'
PART_SCHEMA = 'wls.native-worker-diagnostic-part.v1'
RECEIPT_SCHEMA = 'wls.native-worker-diagnostics.v1'
PART_BYTES = 524288
BLOCK_BYTES = 49152
STREAM_BYTES = 1048576
MAX_PARTS = 4
MAX_ARTIFACTS = 66
MAX_ROOT_BYTES = 32 * 1048576
_HASH = re.compile(r'sha256:[0-9a-f]{64}\Z')
_ATTEMPT = re.compile(r'[A-Za-z][A-Za-z0-9_-]{0,79}\Z')
_CONTEXT = {'profile','attempt','operation','ownerScopeDigest','runtimeDigest','inputDigest','sourceDigest'}
_WORKER = {'status','output','exitCode','elapsedSeconds','codeDigest','inputDigest',
           'resourcePolicy','nativeOutputBytesHex','nativeOutputDigest','diagnostic','isolation'}
_PART = {'schema','context','stream','index','offset','sizeBytes','sha256',
         'totalBytes','totalSha256','bytesBase64Parts'}
_ISOLATION = 'process/resource limits; trusted code only, not an OS network sandbox'
NATIVE_SCHEMA = 'ciw.artifact.v1'
PART_MEDIA = 'application/octet-stream'
RECEIPT_MEDIA = 'application/vnd.wls.canonical-v1'


def sha(raw):
    return 'sha256:' + hashlib.sha256(raw).hexdigest()


def _fields(value, names):
    if type(value) is not dict or set(value) != set(names):
        raise ValueError('native-diagnostic-fields')


def _hash(value):
    return type(value) is str and _HASH.fullmatch(value) is not None


def validate_context(value, expected, runtime):
    _fields(value, _CONTEXT)
    from .retained_execution import _validate_native_attempt_runtime
    _validate_native_attempt_runtime(runtime, 'wls.geo.inspect-source.v1')
    if (value['profile'] != PROFILE or runtime['provider'] != PROVIDER
        or value['operation'] != 'wls.geo.inspect-source.v1'
        or type(value['attempt']) is not str or not _ATTEMPT.fullmatch(value['attempt'])
        or any(not _hash(value[k]) for k in ('ownerScopeDigest','runtimeDigest','inputDigest','sourceDigest'))
        or value['runtimeDigest'] != digest(runtime)
        or value['ownerScopeDigest'] != runtime['ownerScopeDigest']
        or digest(value) != digest(expected)):
        raise ValueError('native-diagnostic-context')


def _worker(receipt, context, runtime):
    _fields(receipt, _WORKER)
    policy=runtime['resourcePolicy']
    Limits(**policy)
    status=receipt['status']
    code=receipt['exitCode']
    elapsed=receipt['elapsedSeconds']
    diagnostic=receipt['diagnostic']
    if (status not in {'failed','invalid-output','cancelled','time-limited'}
        or receipt['output'] is not None or receipt['nativeOutputBytesHex'] is not None
        or receipt['nativeOutputDigest'] is not None
        or receipt['codeDigest'] != runtime['codeDigest']
        or receipt['inputDigest'] != context['inputDigest']
        or digest(receipt['resourcePolicy']) != digest(policy)
        or receipt['isolation'] != _ISOLATION
        or type(code) is not int or not -64 <= code <= 255
        or type(elapsed) not in (float,int) or not 0 <= elapsed <= 9007199254740991
        or not math.isfinite(elapsed)
        or type(diagnostic) is not str or len(diagnostic) > 4096):
        raise ValueError('native-diagnostic-worker-receipt')
    diagnostic.encode('utf-8')  # Refuse surrogate reconstruction.
    if (status == 'invalid-output' and code != 0
        or status == 'failed' and code == 0
        or status in {'cancelled','time-limited'} and code != -9
        or status == 'time-limited' and elapsed < policy['wall_seconds']):
        raise ValueError('native-diagnostic-observed-status')


def _streams(receipt, streams, runtime):
    limit=runtime['resourcePolicy']['output_bytes']
    if (type(streams) is not dict or set(streams) != {'stdout','stderr'}
        or any(type(raw) is not bytes or len(raw) > limit for raw in streams.values())):
        raise ValueError('native-diagnostic-stream-bound')
    if receipt['diagnostic'] != streams['stderr'][:min(limit,4096)].decode('utf-8',errors='replace'):
        raise ValueError('native-diagnostic-legacy-text-binding')
    if receipt['status'] == 'invalid-output':
        try:
            native_loads(streams['stdout'].decode('utf-8'))
        except (UnicodeError,ValueError):
            pass
        else:
            raise ValueError('native-diagnostic-invalid-output-binding')


def prepare_capture(capture, *, context, runtime):
    """Plan <=4 native part values; native bindings do not exist at this point."""
    if type(capture) is not WorkerCapture:
        raise ValueError('native-diagnostic-capture-type')
    validate_context(context, context, runtime)
    _worker(capture.receipt, context, runtime)
    streams={'stdout':capture.stdout,'stderr':capture.stderr}
    _streams(capture.receipt, streams, runtime)
    parts=[]
    for name,raw in streams.items():
        for index,offset in enumerate(range(0,len(raw),PART_BYTES)):
            part=raw[offset:offset+PART_BYTES]
            parts.append({
                'schema':PART_SCHEMA,'context':deepcopy(context),'stream':name,
                'index':index,'offset':offset,'sizeBytes':len(part),'sha256':sha(part),
                'totalBytes':len(raw),'totalSha256':sha(raw),
                'bytesBase64Parts':[base64.b64encode(part[i:i+BLOCK_BYTES]).decode('ascii')
                                    for i in range(0,len(part),BLOCK_BYTES)],
            })
    return parts


def inspect_part(value, *, context, runtime):
    """Decode one complete part under its exact expected owner/source context."""
    _fields(value, _PART)
    validate_context(value['context'], context, runtime)
    if (value['schema'] != PART_SCHEMA or value['stream'] not in {'stdout','stderr'}
        or any(type(value[k]) is not int for k in ('index','offset','sizeBytes','totalBytes'))
        or value['index'] not in (0,1) or value['offset'] != value['index'] * PART_BYTES
        or not 1 <= value['totalBytes'] <= runtime['resourcePolicy']['output_bytes']
        or not 0 <= value['offset'] < value['totalBytes']
        or value['sizeBytes'] != min(PART_BYTES,value['totalBytes']-value['offset'])
        or not _hash(value['sha256']) or not _hash(value['totalSha256'])):
        raise ValueError('native-diagnostic-part-range')
    blocks=value['bytesBase64Parts']
    if type(blocks) is not list or len(blocks) != (value['sizeBytes']+BLOCK_BYTES-1)//BLOCK_BYTES:
        raise ValueError('native-diagnostic-part-blocks')
    decoded=[]
    for i,text in enumerate(blocks):
        if type(text) is not str or not 1 <= len(text) <= 65536 or not text.isascii():
            raise ValueError('native-diagnostic-part-base64')
        try:
            raw=base64.b64decode(text,validate=True)
        except ValueError as error:
            raise ValueError('native-diagnostic-part-base64') from error
        if (base64.b64encode(raw).decode('ascii') != text
            or len(raw) != min(BLOCK_BYTES,value['sizeBytes']-i*BLOCK_BYTES)):
            raise ValueError('native-diagnostic-part-base64')
        decoded.append(raw)
    raw=b''.join(decoded)
    if sha(raw) != value['sha256']:
        raise ValueError('native-diagnostic-part-integrity')
    return raw


def make_receipt(capture, *, context, runtime, retained_parts):
    """Use actual native bindings, in stream/offset order, supplied by the owner."""
    expected=prepare_capture(capture, context=context, runtime=runtime)
    if type(retained_parts) is not list or len(retained_parts) != len(expected):
        raise ValueError('native-diagnostic-part-membership')
    streams={name:{'sizeBytes':len(raw),'sha256':sha(raw),'parts':[]}
             for name,raw in [('stdout',capture.stdout),('stderr',capture.stderr)]}
    for part,binding in zip(expected,retained_parts,strict=True):
        # Full binding-vs-original-native-byte validation happens at inspection.
        _fields(binding, {'artifact_id','sha256','schema','size_bytes'})
        if (binding['schema'] != NATIVE_SCHEMA or not _hash(binding['sha256'])
            or binding['artifact_id'] != 'a-'+binding['sha256'][7:]
            or type(binding['size_bytes']) is not int or not 1 <= binding['size_bytes'] <= STREAM_BYTES):
            raise ValueError('native-diagnostic-native-binding')
        streams[part['stream']]['parts'].append(deepcopy(binding))
    return {'schema':RECEIPT_SCHEMA,'context':deepcopy(context),
            'worker':deepcopy(capture.receipt),'streams':streams}


def inspect_receipt(value, *, context, runtime, resolve_part):
    """Verify all original part bytes; caller separately proves native membership.

    resolve_part accepts only an already declared native artifact ID and returns
    its original native JSON bytes. It must not interpret that ID as a path/URL.
    """
    from .native_attempts import _artifact_binding
    _fields(value, {'schema','context','worker','streams'})
    if value['schema'] != RECEIPT_SCHEMA:
        raise ValueError('native-diagnostic-receipt-schema')
    validate_context(value['context'], context, runtime)
    _worker(value['worker'], context, runtime)
    _fields(value['streams'], {'stdout','stderr'})
    streams={};seen=set()
    for name in ['stdout','stderr']:
        stream=value['streams'][name]
        _fields(stream, {'sizeBytes','sha256','parts'})
        size=stream['sizeBytes'];bindings=stream['parts']
        if (type(size) is not int or not 0 <= size <= runtime['resourcePolicy']['output_bytes']
            or not _hash(stream['sha256']) or type(bindings) is not list
            or len(bindings) != (size+PART_BYTES-1)//PART_BYTES):
            raise ValueError('native-diagnostic-stream-descriptor')
        parts=[]
        for index,binding in enumerate(bindings):
            _fields(binding, {'artifact_id','sha256','schema','size_bytes'})
            key=binding['artifact_id']
            if (type(key) is not str or not re.fullmatch(r'a-[0-9a-f]{64}',key)
                or key in seen or len(seen) >= MAX_PARTS):
                raise ValueError('native-diagnostic-part-membership')
            seen.add(key)
            original=resolve_part(key)
            if type(original) is not bytes or not 1 <= len(original) <= STREAM_BYTES:
                raise ValueError('native-diagnostic-native-byte-bound')
            wrapped=native_loads(original.decode('utf-8'))
            if digest(_artifact_binding(original,wrapped)) != digest(binding):
                raise ValueError('native-diagnostic-native-byte-binding')
            part=unwrap_native(wrapped, context=context, runtime=runtime)
            raw=inspect_part(part, context=context, runtime=runtime)
            if (part['stream'] != name or part['index'] != index
                or part['totalBytes'] != size or part['totalSha256'] != stream['sha256']):
                raise ValueError('native-diagnostic-stream-membership')
            parts.append(raw)
        streams[name]=b''.join(parts)
        if len(streams[name]) != size or sha(streams[name]) != stream['sha256']:
            raise ValueError('native-diagnostic-stream-integrity')
    _streams(value['worker'], streams, runtime)
    return streams


def wrap_native(value, *, context, runtime):
    """Existing sealed native artifact; metadata is an explicit WLS extension.

    Part payload is the literal stream segment. Receipt payload is WLS canonical
    data encoding of its typed metadata, not a native execution or result.
    """
    from ciw.control_contracts import artifact
    if value.get('schema') == PART_SCHEMA:
        payload=inspect_part(value, context=context, runtime=runtime)
        media=PART_MEDIA
    elif value.get('schema') == RECEIPT_SCHEMA:
        validate_context(value['context'], context, runtime)
        payload=canonical(value)
        media=RECEIPT_MEDIA
    else:
        raise ValueError('native-diagnostic-metadata-schema')
    return artifact(payload, media_type=media, producer=PROVIDER,
                    experiment_id=context['attempt'], metadata={'diagnostic':deepcopy(value)})


def unwrap_native(value, *, context, runtime):
    from ciw.control_contracts import validate_artifact
    validate_artifact(value)
    _fields(value['metadata'], {'diagnostic'})
    typed=value['metadata']['diagnostic']
    if type(typed) is not dict:
        raise ValueError('native-diagnostic-metadata')
    if typed.get('schema') == PART_SCHEMA:
        payload=inspect_part(typed, context=context, runtime=runtime)
        media=PART_MEDIA
    elif typed.get('schema') == RECEIPT_SCHEMA:
        validate_context(typed['context'], context, runtime)
        payload=canonical(typed)
        media=RECEIPT_MEDIA
    else:
        raise ValueError('native-diagnostic-metadata-schema')
    if (value['producer'] != PROVIDER or value['experiment_id'] != context['attempt']
        or value['media_type'] != media):
        raise ValueError('native-diagnostic-artifact-profile')
    validate_artifact(value,payload)
    return typed
