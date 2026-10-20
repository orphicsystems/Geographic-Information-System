"""Run the pinned, unmodified Bench suite including its original CIW inspector."""
from pathlib import Path
import os
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]


def test_all_original_bench_contract_evaluation_and_replay_checks():
    environment=os.environ.copy()
    environment['PYTHONPATH']=os.pathsep.join([
        str(ROOT/'adapters/vendor/bench'),str(ROOT/'adapters/vendor/ncp/src')])
    environment['SET_CIW_REPO']=str(ROOT/'adapters/vendor/ncp')
    environment.pop('PYTEST_ADDOPTS',None)
    result=subprocess.run(
        [sys.executable,'-m','pytest','-q',str(ROOT/'adapters/vendor/bench/tests')],
        cwd=ROOT,env=environment,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
        text=True,timeout=30,check=False)
    assert result.returncode==0,result.stdout
    assert re.search(r'(?m)^158 passed in [\d.]+s\s*$',result.stdout),result.stdout
