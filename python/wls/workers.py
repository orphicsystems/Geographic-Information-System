"""Trusted process setup only. Saved payloads cannot choose code, paths or devices."""
from dataclasses import dataclass
import json
import hashlib
import os
from pathlib import Path
import resource
import signal
import subprocess
import sys
import tempfile
import time
from .codec import digest, native_loads
from .process_ownership import parent_death_guard

@dataclass(frozen=True)
class Limits:
    input_bytes: int = 1048576
    output_bytes: int = 1048576
    memory_bytes: int = 1024*1024*1024
    cpu_seconds: int = 10
    wall_seconds: float = 15

    def __post_init__(self):
        if not (1 <= self.input_bytes <= 1048576 and 1 <= self.output_bytes <= 1048576
                and 64*1024*1024 <= self.memory_bytes <= 2*1024**3
                and 1 <= self.cpu_seconds <= 30 and 0 < self.wall_seconds <= 60):
            raise ValueError('invalid-resource-policy')

@dataclass(frozen=True)
class Worker:
    argv: tuple[str, ...]
    code_digest: str
    pythonpath: tuple[str, ...] = ()
    code_files: tuple[tuple[str,str], ...] = ()

@dataclass(frozen=True)
class WorkerCapture:
    """Owner-internal bytes from the same reaped process, not retained evidence.

    Only a separately qualified native profile may retain these bytes. Ordinary
    execute() keeps its original receipt shape and diagnostic behavior.
    """
    receipt: dict
    stdout: bytes
    stderr: bytes

class WorkerHost:
    def __init__(self, workers, limits=Limits()):
        self.workers = dict(workers)
        self.limits = limits

    def execute(self, operation, payload, cancelled=None):
        return self._execute(operation, payload, cancelled, capture_streams=False)

    def execute_diagnostic(self, operation, payload, cancelled=None):
        """Capture complete bounded streams after the existing owned cleanup.

        This opens no second process and creates no journal. A supervisor or
        ownership failure still raises; it never fabricates a worker receipt.
        """
        return self._execute(operation, payload, cancelled, capture_streams=True)

    def _execute(self, operation, payload, cancelled, *, capture_streams):
        if operation not in self.workers:
            raise ValueError('unregistered-operation')
        worker = self.workers[operation]
        for path, expected in worker.code_files:
            if "sha256:"+hashlib.sha256(Path(path).read_bytes()).hexdigest()!=expected:
                raise ValueError("worker-code-pin-mismatch")
        encoded = json.dumps(payload, allow_nan=False, ensure_ascii=False).encode()
        if len(encoded) > self.limits.input_bytes:
            raise ValueError('input-limit')
        policy = self.limits
        if signal.getsignal(signal.SIGCHLD) != signal.SIG_DFL:
            raise RuntimeError('worker-child-reaping-policy')
        guard = parent_death_guard(os.getpid())
        def constrain():
            guard()
            resource.setrlimit(resource.RLIMIT_AS, (policy.memory_bytes,policy.memory_bytes))
            resource.setrlimit(resource.RLIMIT_CPU, (policy.cpu_seconds,policy.cpu_seconds))
            resource.setrlimit(resource.RLIMIT_FSIZE, (policy.output_bytes,policy.output_bytes))
            resource.setrlimit(resource.RLIMIT_CORE, (0,0))
        env = {'PATH': os.defpath, 'LANG':'C.UTF-8', 'OPENBLAS_NUM_THREADS':'1',
               'OMP_NUM_THREADS':'1', 'HF_HUB_OFFLINE':'1', 'TRANSFORMERS_OFFLINE':'1',
               'PYTHONPATH': os.pathsep.join(worker.pythonpath)}
        with tempfile.TemporaryDirectory(prefix='wls-worker-') as cwd:
            inp=Path(cwd)/'input';inp.write_bytes(encoded)
            with inp.open('rb') as stdin, (Path(cwd)/'stdout').open('w+b') as out, (Path(cwd)/'stderr').open('w+b') as err:
                proc=subprocess.Popen(worker.argv,stdin=stdin,stdout=out,stderr=err,cwd=cwd,env=env,
                                      preexec_fn=constrain,start_new_session=True)
                start=time.monotonic();status=None
                try:
                    # Observe exit without reaping the leader. Its reserved PID
                    # keeps the group identity safe until cleanup is complete.
                    while os.waitid(os.P_PID,proc.pid,os.WEXITED|os.WNOHANG|os.WNOWAIT) is None:
                        if cancelled is not None and cancelled.is_set():status='cancelled'
                        elif time.monotonic()-start > policy.wall_seconds:status='time-limited'
                        if status:
                            if os.waitid(os.P_PID,proc.pid,os.WEXITED|os.WNOHANG|os.WNOWAIT) is not None:
                                status=None
                            break
                        time.sleep(.01)
                finally:
                    try:
                        os.waitid(os.P_PID,proc.pid,os.WEXITED|os.WNOHANG|os.WNOWAIT)
                    except ChildProcessError as error:
                        # An external reaper has taken ownership. Never signal a
                        # recycled numeric group or interpret that loss as success.
                        raise RuntimeError('worker-child-ownership-lost') from error
                    try:
                        # Also removes same-group descendants after normal exit
                        # and when a supervisor callback raises an exception.
                        os.killpg(proc.pid,signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    finally:
                        proc.wait()
                elapsed=time.monotonic()-start
                out.seek(0);raw=out.read(policy.output_bytes+1)
                err.seek(0)
                if capture_streams:
                    stderr=err.read(policy.output_bytes+1)
                    # Never label a truncated or concurrently changed file as
                    # the complete diagnostic stream.
                    if (len(raw)>policy.output_bytes or len(stderr)>policy.output_bytes
                        or os.fstat(out.fileno()).st_size!=len(raw)
                        or os.fstat(err.fileno()).st_size!=len(stderr)):
                        raise ValueError('diagnostic-stream-bound-or-change')
                    diagnostic=stderr[:min(policy.output_bytes,4096)]
                else:
                    diagnostic=err.read(min(policy.output_bytes,4096))
                # If normal exit won the final signal race, retain its real
                # result. A requested stop is not proof that it killed a worker.
                if status is not None and proc.returncode != -signal.SIGKILL:
                    status=None
                if status is None:
                    status='completed' if proc.returncode==0 and len(raw)<=policy.output_bytes else 'failed'
                result=None
                if status=='completed':
                    try:result=native_loads(raw.decode('utf-8'))
                    except (ValueError,UnicodeError):status='invalid-output'
                receipt={'status':status,'output':result,'exitCode':proc.returncode,
                        'elapsedSeconds':elapsed,'codeDigest':worker.code_digest,
                        'inputDigest':digest(payload),'resourcePolicy':vars(policy),
                        'nativeOutputBytesHex':raw.hex() if status=='completed' else None,
                        'nativeOutputDigest':'sha256:'+hashlib.sha256(raw).hexdigest() if status=='completed' else None,
                        'diagnostic':diagnostic.decode('utf-8',errors='replace') if status!='completed' else None,
                        'isolation':'process/resource limits; trusted code only, not an OS network sandbox'}
                return WorkerCapture(receipt,raw,stderr) if capture_streams else receipt
