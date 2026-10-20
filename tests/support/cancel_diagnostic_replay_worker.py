"""Technical cancellation at the actual fixed worker's replay dispatch boundary."""
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'python'))
from wls.process_ownership import bind_pipeline_owner
bind_pipeline_owner(sys.argv[1:3])
import signal
from wls import native_diagnostic_attempt_worker as worker
from wls.native_attempts import encode_native_attempt_reply, _bytes_descriptor
signal.signal(signal.SIGTERM,lambda *_:worker.CANCELLED.set())
root,mode=worker._arguments(sys.argv[1:])
sys.stderr.write('WLS_NATIVE_DIAGNOSTIC_ATTEMPT_READY\n');sys.stderr.flush()
request=worker.native_loads(sys.stdin.buffer.read(worker.MAX_INPUT+1).decode())
frames=worker.Frames(sys.stdout.buffer)
def observe(frame):
    frames.emit(frame)
    if request['action']=='replay' and frame['schema']=='wls.native-attempt-provider-dispatch.v1':
        worker.CANCELLED.set()
reply=worker.invoke(request,output_root=root,mode=mode,emit=observe)
raw=encode_native_attempt_reply(reply)
if request['action']=='read-artifact':
    sys.stdout.buffer.write(raw+b'\n');sys.stdout.flush()
else:
    frames.emit({'schema':'wls.native-attempt-terminal.v1','reply':_bytes_descriptor(raw)})
