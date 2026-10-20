"""Original kernel/CLI conformance; live Git-provider comparisons are separate."""
from pathlib import Path
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def test_original_recompiler_kernel_and_cli_contracts():
    environment = os.environ.copy()
    environment['PYTHONPATH'] = str(ROOT / 'adapters/vendor/recompiler/src')
    environment['PYTHONDONTWRITEBYTECODE'] = '1'
    environment.pop('PYTEST_ADDOPTS', None)
    result = subprocess.run(
        [sys.executable, '-m', 'pytest', '-q',
         str(ROOT / 'adapters/vendor/recompiler/tests/test_affine.py')],
        cwd=ROOT, env=environment, text=True, stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT, timeout=30, check=False)
    assert result.returncode == 0, result.stdout
    assert re.search(r'(?m)^70 passed in [\d.]+s\s*$', result.stdout), result.stdout
