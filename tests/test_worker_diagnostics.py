"""Actual process bytes; these technical fixtures do not establish source truth."""
import hashlib
import os
import signal
import sys
from pathlib import Path

import pytest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.workers import Limits, Worker, WorkerCapture, WorkerHost


def host(code, *, limits=Limits(), args=()):
    worker=Worker((sys.executable,'-c',code,*map(str,args)),'fixture:diagnostic-code')
    return WorkerHost({'fixture.diagnostics.v1':worker},limits)


def test_failed_process_preserves_binary_streams_and_the_original_legacy_receipt_shape():
    stdout=b'\x00\xff{"not":"a result"}\n'
    stderr=bytes(range(256))*24
    h=host(f'import os;os.write(1,{stdout!r});os.write(2,{stderr!r});raise SystemExit(7)')
    captured=h.execute_diagnostic('fixture.diagnostics.v1',{'value':-0.0})
    original=h.execute('fixture.diagnostics.v1',{'value':-0.0})
    assert isinstance(captured,WorkerCapture)
    assert captured.stdout==stdout and captured.stderr==stderr
    assert captured.receipt['status']=='failed' and captured.receipt['exitCode']==7
    assert captured.receipt['output'] is None
    assert captured.receipt['nativeOutputBytesHex'] is None
    assert captured.receipt['nativeOutputDigest'] is None
    assert captured.receipt['diagnostic']==stderr[:4096].decode(errors='replace')
    assert set(captured.receipt)==set(original)
    assert {k:v for k,v in captured.receipt.items() if k!='elapsedSeconds'}=={k:v for k,v in original.items() if k!='elapsedSeconds'}


@pytest.mark.parametrize('stdout',[b'\xff\x00',b'{"duplicate":1,"duplicate":2}',b''])
def test_invalid_output_keeps_real_exit_status_and_literal_bytes(stdout):
    captured=host(f'import os;os.write(1,{stdout!r})').execute_diagnostic('fixture.diagnostics.v1',{})
    assert captured.receipt['status']=='invalid-output'
    assert captured.receipt['exitCode']==0
    assert captured.stdout==stdout and captured.stderr==b''
    assert captured.receipt['output'] is None


def test_successful_capture_does_not_add_fields_or_promote_stderr_into_result():
    code=r'''import os;os.write(1,b'{"value":-0.0}\n');os.write(2,b"debug\xff")'''
    h=host(code);captured=h.execute_diagnostic('fixture.diagnostics.v1',{})
    original=h.execute('fixture.diagnostics.v1',{})
    assert captured.stdout==bytes.fromhex(original['nativeOutputBytesHex'])
    assert captured.stderr==b'debug\xff'
    assert captured.receipt['status']=='completed' and captured.receipt['diagnostic'] is None
    assert {k:v for k,v in captured.receipt.items() if k!='elapsedSeconds'}=={k:v for k,v in original.items() if k!='elapsedSeconds'}


@pytest.mark.parametrize('stop',['cancelled','time-limited'])
def test_stopped_process_streams_are_read_after_owned_group_cleanup(tmp_path,stop):
    ready=tmp_path/'ready'
    code=r'''import os,sys,time
from pathlib import Path
os.write(1,b"before-stop\x00");os.write(2,b"stderr\xff")
Path(sys.argv[1]).write_text(str(os.getpid()))
while True:time.sleep(.01)
'''
    class Cancellation:
        def is_set(self):return stop=='cancelled' and ready.exists()
    captured=host(code,limits=Limits(wall_seconds=.3),args=[ready]).execute_diagnostic('fixture.diagnostics.v1',{},Cancellation())
    assert captured.receipt['status']==stop
    assert captured.receipt['exitCode']==-signal.SIGKILL
    assert captured.stdout==b'before-stop\x00' and captured.stderr==b'stderr\xff'
    with pytest.raises(ChildProcessError):os.waitpid(int(ready.read_text()),os.WNOHANG)


def test_maximum_both_streams_are_complete_and_independently_hashable():
    code='import os;raw=bytes(range(256))*4096;os.write(1,raw);os.write(2,raw[::-1]);raise SystemExit(9)'
    captured=host(code).execute_diagnostic('fixture.diagnostics.v1',{})
    raw=bytes(range(256))*4096
    assert len(captured.stdout)==len(captured.stderr)==1048576
    assert hashlib.sha256(captured.stdout).digest()==hashlib.sha256(raw).digest()
    assert hashlib.sha256(captured.stderr).digest()==hashlib.sha256(raw[::-1]).digest()
    assert captured.receipt['status']=='failed' and captured.receipt['exitCode']==9


def test_supervisor_exception_never_becomes_a_completed_capture(tmp_path):
    ready=tmp_path/'ready'
    code='import os,sys,time;from pathlib import Path;Path(sys.argv[1]).write_text(str(os.getpid()));time.sleep(30)'
    class BrokenSupervisor:
        def is_set(self):
            if ready.exists():raise RuntimeError('fixture-supervisor-loss')
            return False
    with pytest.raises(RuntimeError,match='fixture-supervisor-loss'):
        host(code,args=[ready]).execute_diagnostic('fixture.diagnostics.v1',{},BrokenSupervisor())
    with pytest.raises(ChildProcessError):os.waitpid(int(ready.read_text()),os.WNOHANG)
