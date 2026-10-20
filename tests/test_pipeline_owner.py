import json
from pathlib import Path
import subprocess
import sys


def test_actual_pipeline_cli_dies_when_its_owner_dies_with_stdin_still_open():
    root = Path(__file__).resolve().parents[1]
    result = subprocess.run(
        [sys.executable, str(root/'tests/support/pipeline_owner_harness.py'), str(root)],
        capture_output=True, text=True, timeout=20)
    assert result.returncode == 0, result.stdout+result.stderr
    receipt = json.loads(result.stdout)
    assert receipt['status'] == 'pass'
    assert receipt['readyBeforeOwnerLoss'] and receipt['stdinStayedOpen']
    assert receipt['terminalSignal'] == 'SIGKILL'
    assert receipt['directAndAdoptedChildrenReaped']
