"""Real process capture, native seals and byte/context substitution checks."""
from copy import deepcopy
from dataclasses import replace
from pathlib import Path
import sys

import pytest

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/ncp/src')]
from ciw.agent_api import encode, _validated
from ciw.operations.runner import seal
from wls.codec import digest, native_loads
from wls.native_attempts import _artifact_binding, _bytes_descriptor, encode_native_attempt_reply
from wls.native_worker_diagnostics import (
    PROFILE, PROVIDER, PART_BYTES, PART_SCHEMA, RECEIPT_SCHEMA, prepare_capture,
    inspect_part, make_receipt, inspect_receipt, wrap_native, unwrap_native, sha,
)
from wls.workers import Worker, WorkerHost

OP='wls.geo.inspect-source.v1'


def fixture(*, maximum=False, empty=False):
    code=('import os;raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(7)'
          if maximum else 'raise SystemExit(7)' if empty else
          'import os;os.write(1,b"bad\\x00\\xff");os.write(2,b"error\\xff");raise SystemExit(7)')
    code_hash=sha(code.encode())
    host=WorkerHost({OP:Worker((sys.executable,'-c',code),code_hash)})
    payload={'operation':OP,'payload':{'value':-0.0}}
    capture=host.execute_diagnostic(OP,payload)
    runtime={'provider':PROVIDER,'operationId':OP,'codeDigest':code_hash,
             'isolation':'cpu/subprocess/resource-limits','resourcePolicy':vars(host.limits),
             'nativeCommit':'861e29fa8f78e3f953991ca7f5f62790a3088df7',
             'ownerScopeDigest':digest({'fixture':'scope'}),'adapterCodeDigest':digest({'fixture':'code'})}
    context={'profile':PROFILE,'attempt':'first','operation':OP,
             'ownerScopeDigest':runtime['ownerScopeDigest'],'runtimeDigest':digest(runtime),
             'inputDigest':digest(payload),'sourceDigest':sha(b'fixture-source')}
    return capture,runtime,context


def retain(capture,runtime,context):
    artifacts={};bindings=[]
    for value in prepare_capture(capture,context=context,runtime=runtime):
        wrapped=wrap_native(value,context=context,runtime=runtime)
        _validated(wrapped)  # Same original reader used by AgentHost recovery.
        raw=encode(wrapped);binding=_artifact_binding(raw,wrapped)
        artifacts[binding['artifact_id']]=raw;bindings.append(binding)
    receipt=make_receipt(capture,context=context,runtime=runtime,retained_parts=bindings)
    wrapped=wrap_native(receipt,context=context,runtime=runtime)
    _validated(wrapped)
    return receipt,artifacts,wrapped


@pytest.mark.parametrize('maximum,empty',[(False,False),(False,True),(True,False)])
def test_native_sealed_round_trip_and_maximum_transport(maximum,empty):
    capture,runtime,context=fixture(maximum=maximum,empty=empty)
    receipt,artifacts,wrapped=retain(capture,runtime,context)
    original=encode(wrapped)
    decoded=unwrap_native(native_loads(original.decode()),context=context,runtime=runtime)
    assert digest(decoded)==digest(receipt)
    streams=inspect_receipt(decoded,context=context,runtime=runtime,resolve_part=artifacts.__getitem__)
    assert streams=={'stdout':capture.stdout,'stderr':capture.stderr}
    assert len(artifacts)==(4 if maximum else 0 if empty else 2)
    for raw in artifacts.values():
        assert len(raw)<1048576
        assert len(encode_native_attempt_reply({'artifact':_bytes_descriptor(raw)}))<1048576
    assert receipt['worker']['output'] is None


@pytest.mark.parametrize('change',[
    lambda p:p.update(index=True),
    lambda p:p.update(offset=1),
    lambda p:p.update(sizeBytes=1),
    lambda p:p.update(totalBytes=0),
    lambda p:p.update(sha256=sha(b'wrong')),
    lambda p:p.update(bytesBase64Parts=['YmFkAP9=']), # Noncanonical pad bits.
    lambda p:p['context'].update(attempt='other'),
    lambda p:p['context'].update(sourceDigest=sha(b'changed')),
    lambda p:p['context'].update(runtimeDigest=sha(b'changed')),
    lambda p:p.update(extra=True),
])
def test_part_substitutions_refuse(change):
    capture,runtime,context=fixture()
    part=prepare_capture(capture,context=context,runtime=runtime)[0]
    change(part)
    with pytest.raises(ValueError):inspect_part(part,context=context,runtime=runtime)


@pytest.mark.parametrize('change',[
    lambda r:r['streams']['stderr'].update(parts=r['streams']['stdout']['parts']),
    lambda r:r['streams']['stdout'].update(sizeBytes=0,parts=[]),
    lambda r:r['streams']['stdout']['parts'][0].update(size_bytes=1),
    lambda r:r['worker'].update(exitCode=0),
    lambda r:r['worker'].update(elapsedSeconds=10**1000),
    lambda r:r['worker'].update(diagnostic='fabricated'),
    lambda r:r['worker'].update(output={}),
])
def test_receipt_substitutions_refuse(change):
    capture,runtime,context=fixture()
    receipt,artifacts,_=retain(capture,runtime,context)
    change(receipt)
    with pytest.raises(ValueError):
        inspect_receipt(receipt,context=context,runtime=runtime,resolve_part=artifacts.__getitem__)


def test_native_wrapper_seal_is_insufficient_without_payload_and_context_binding():
    capture,runtime,context=fixture()
    _,_,wrapped=retain(capture,runtime,context)
    for field,value in [('sha256',sha(b'wrong')),('producer','wrong'),
                        ('experiment_id','another'),('media_type','wrong')]:
        changed=deepcopy(wrapped);changed[field]=value;changed=seal(changed)
        _validated(changed) # Native generic artifact accepts the declaration.
        with pytest.raises(ValueError):unwrap_native(changed,context=context,runtime=runtime)


def test_completed_capture_is_not_a_failed_worker_diagnostic():
    capture,runtime,context=fixture()
    receipt=deepcopy(capture.receipt);receipt['status']='completed'
    with pytest.raises(ValueError):
        prepare_capture(replace(capture,receipt=receipt),context=context,runtime=runtime)
