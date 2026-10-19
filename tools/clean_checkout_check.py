"""Reproduce from source-only copy and provisioned offline caches, without accounts."""
from pathlib import Path
import json,os,shutil,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'local-results'/('clean-checkout-'+str(time.time_ns()))
if DEST.exists():raise ValueError('choose-new-clean-checkout-directory; retained output is not overwritten')
shutil.copytree(ROOT,DEST,ignore=shutil.ignore_patterns('.git','.venv','node_modules','target','local-results','__pycache__','.pytest_cache'))
commands=[
 [sys.executable,'-m','venv',str(DEST/'.venv')],
 [str(DEST/'.venv/bin/python'),'-m','pip','install','--no-index','--require-hashes','--find-links',str(ROOT/'local-results/wheelhouse'),'-r','requirements.hashed.lock'],
 ['npm','ci','--offline','--ignore-scripts'],
 [str(DEST/'.venv/bin/python'),'tools/check_runtime_pins.py'],
 [str(DEST/'.venv/bin/python'),'tools/qualify.py']]
env=os.environ.copy();env['PATH']=str(Path.home()/'.cargo/bin')+os.pathsep+env['PATH'];env['CARGO_TARGET_DIR']=str(ROOT/'target')
rows=[]
with (ROOT/'docs/qualification/current/clean-checkout.log').open('w') as log:
 for command in commands:
  started=time.monotonic();result=subprocess.run(command,cwd=DEST,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=180)
  rows.append({'command':command,'exitCode':result.returncode,'elapsedSeconds':time.monotonic()-started})
  print(command[-1],result.returncode,flush=True)
  if result.returncode:break
receipt={'schema':'wls.clean-checkout-check.v1','sourceRevision':json.loads((DEST/'docs/qualification/source-manifest.json').read_text())['revision'],'checks':rows,'passed':len(rows)==len(commands) and all(r['exitCode']==0 for r in rows),
 'cacheAssumptions':['Preprovisioned hashed Linux/Python3.12 wheelhouse','npm package cache','Cargo source/build cache'],
 'scope':'Source-only offline checkout on this Linux host; not a portable package or hosted runner qualification.'}
(ROOT/'docs/qualification/current/clean-checkout.json').write_text(json.dumps(receipt,indent=2)+'\n')
raise SystemExit(0 if receipt['passed'] else 1)
