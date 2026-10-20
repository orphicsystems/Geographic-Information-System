"""Isolated Linux subreaper: kill an owner while the actual CLI awaits input."""
import ctypes
import json
import os
from pathlib import Path
import select
import signal
import subprocess
import sys
import time

root = Path(sys.argv[1]).resolve()
libc = ctypes.CDLL(None, use_errno=True)
prctl = libc.prctl
prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong,
                 ctypes.c_ulong, ctypes.c_ulong]
prctl.restype = ctypes.c_int
if prctl(36, 1, 0, 0, 0):
    raise OSError(ctypes.get_errno(), 'fixture-subreaper-failed')

# Keep this writer open in the subreaper so owner loss cannot end the worker
# through stdin EOF. The asserted SIGKILL must come from the ownership guard.
input_read, input_write = os.pipe()
ready_read, ready_write = os.pipe()
owner = os.fork()
if owner == 0:
    try:
        os.close(ready_read)
        process = subprocess.Popen(
            [sys.executable, '-m', 'wls.pipeline_worker', '--owner-pid', str(os.getpid())],
            cwd=root, env={**os.environ, 'PYTHONPATH':str(root/'python')},
            stdin=input_read, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
            start_new_session=True)
        line = process.stderr.readline()
        os.write(ready_write, json.dumps({'pipeline':process.pid,
                                        'ready':line == b'WLS_PIPELINE_READY\n'}).encode())
        while True:
            time.sleep(.05)
    finally:
        os._exit(7)

os.close(ready_write)
os.close(input_read)
child = None
owner_reaped = False
child_reaped = False
try:
    if not select.select([ready_read], [], [], 10)[0]:
        raise RuntimeError('fixture-pipeline-ready-timeout')
    response = json.loads(os.read(ready_read, 4096))
    child = response['pipeline']
    if not response['ready']:
        raise RuntimeError('fixture-pipeline-not-ready')
    os.kill(owner, signal.SIGKILL)
    os.waitpid(owner, 0)
    owner_reaped = True
    end = time.monotonic()+3
    while True:
        pid, status = os.waitpid(child, os.WNOHANG)
        if pid:
            child_reaped = True
            if not os.WIFSIGNALED(status) or os.WTERMSIG(status) != signal.SIGKILL:
                raise RuntimeError('pipeline-did-not-terminate-by-owner-guard')
            print(json.dumps({'status':'pass', 'readyBeforeOwnerLoss':True,
                              'stdinStayedOpen':True, 'terminalSignal':'SIGKILL',
                              'directAndAdoptedChildrenReaped':True}))
            break
        if time.monotonic() >= end:
            raise RuntimeError('pipeline-survived-owner-loss')
        time.sleep(.01)
finally:
    if not owner_reaped:
        os.kill(owner, signal.SIGKILL)
        os.waitpid(owner, 0)
    if child is not None and not child_reaped:
        try:
            os.kill(child, signal.SIGKILL)
        except ProcessLookupError:
            pass
        os.waitpid(child, 0)
    elif child is None:
        # An early handshake failure may precede receipt of the pipeline PID.
        # This isolated subreaper launches only the owner and its pipeline.
        adopted = Path(f'/proc/self/task/{os.getpid()}/children').read_text().split()
        for value in adopted:
            pid = int(value)
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            os.waitpid(pid, 0)
    os.close(input_write)
    os.close(ready_read)
