import fcntl,os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def test_shared_target_refuses_overlapping_qualification_before_build_or_receipt_mutation(tmp_path):
    target=tmp_path/'target';target.mkdir()
    with (target/'wls-qualification.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        run=subprocess.run([sys.executable,'tools/qualify.py'],cwd=ROOT,env={**os.environ,'CARGO_TARGET_DIR':str(target)},capture_output=True,text=True,timeout=5)
        assert run.returncode==2 and 'QUALIFICATION_ALREADY_RUNNING' in run.stdout
        assert list(target.iterdir())==[target/'wls-qualification.lock']
