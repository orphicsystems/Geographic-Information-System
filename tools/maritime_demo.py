"""Run an authored maritime example through the existing bounded native NCP path."""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'python'))
from wls.codec import native_loads
from wls.runtime import bind_ncp
from wls.ncp import domain_recording, execute, reopen

payload = native_loads((ROOT/'fixtures/maritime/authored-geofence-window.json').read_bytes())
registry = bind_ncp()
recording = domain_recording(payload, [payload['inputRef']], mode='synthetic-main')
execution, result = execute(registry, recording,
    {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]},
    'wls.maritime.port-call-candidates.v1', payload)
if execution['status'] != 'completed':
    raise RuntimeError(execution.get('refusal'))
restored = reopen(execution, result)
print(json.dumps({'fixture': 'author-created; not genuine AIS or qualified port calls',
    'executionId': execution['execution_id'], 'resultId': result['result_id'],
    'reopenedSameResult': restored['result_id'] == result['result_id'],
    'output': result['data']['nativeOutput']}, indent=2))
