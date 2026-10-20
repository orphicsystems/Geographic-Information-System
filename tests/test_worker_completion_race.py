"""A requested cancellation cannot relabel a terminal outcome that won the race."""
import os
import sys
import time

import pytest

from wls.workers import Worker, WorkerHost, Limits


@pytest.mark.parametrize('exit_code,expected', [(0, 'completed'), (7, 'failed')])
@pytest.mark.parametrize('boundary', ['callback', 'signal'])
def test_completed_exit_wins_cancellation_race(tmp_path, monkeypatch, exit_code, expected, boundary):
    ready, release = tmp_path/'ready', tmp_path/'release'
    code = '''
import json, os, sys, time
from pathlib import Path
Path(sys.argv[1]).write_text(str(os.getpid()))
while not Path(sys.argv[2]).exists():time.sleep(.005)
print(json.dumps({"retainedValue": 7}),flush=True)
raise SystemExit(int(sys.argv[3]))
'''
    worker = Worker((sys.executable, '-c', code, str(ready), str(release), str(exit_code)),
                    'fixture:completion-race')

    def finish_without_reaping(pid):
        release.touch()
        end = time.monotonic()+2
        while os.waitid(os.P_PID, pid, os.WEXITED|os.WNOHANG|os.WNOWAIT) is None:
            if time.monotonic() >= end:
                raise RuntimeError('fixture-worker-did-not-finish')
            time.sleep(.005)

    class Cancellation:
        def is_set(self):
            if not ready.exists():
                return False
            if boundary == 'callback':
                finish_without_reaping(int(ready.read_text()))
            return True

    if boundary == 'signal':
        original_killpg = os.killpg
        def finish_before_signal(pid, sig):
            assert ready.exists() and pid == int(ready.read_text())
            finish_without_reaping(pid)
            return original_killpg(pid, sig)
        monkeypatch.setattr(os, 'killpg', finish_before_signal)

    result = WorkerHost({'fixture.race.v1':worker}, Limits(wall_seconds=3)).execute(
        'fixture.race.v1', {}, Cancellation())
    assert result['status'] == expected
    assert result['exitCode'] == exit_code
    assert result['output'] == ({'retainedValue':7} if exit_code == 0 else None)
    with pytest.raises(ChildProcessError):
        os.waitpid(int(ready.read_text()), os.WNOHANG)
