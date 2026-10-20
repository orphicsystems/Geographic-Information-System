"""Run local qualification with explicit per-check receipts; never changes task acceptance."""
import fcntl,hashlib,json,os,platform,shutil,signal,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
TARGET=Path(os.environ.get('CARGO_TARGET_DIR',str(ROOT/'target'))).resolve();TARGET.mkdir(parents=True,exist_ok=True)
# Clean copies can share compiled dependencies, but never mutate that target
# while another qualification is reading pinned binaries from it.
target_lock=(TARGET/'wls-qualification.lock').open('a')
try:fcntl.flock(target_lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
except BlockingIOError:
    print('QUALIFICATION_ALREADY_RUNNING: shared build target is leased',flush=True);raise SystemExit(2)
sys.path.insert(0,str(ROOT/'python'))
from wls.private_package import source_files
source_manifest=json.loads((ROOT/'docs/qualification/source-manifest.json').read_text())
source_files(ROOT,source_manifest)
OUT=ROOT/'docs/qualification/current';OUT.mkdir(parents=True,exist_ok=True)
commands=[('framemapper-build',['node','tools/build_framemapper_runtime.mjs']),
          ('spatial-build',[sys.executable,'tools/build_spatial.py']),
          ('retrieval-build',[sys.executable,'tools/build_retrieval.py']),
          ('map-build',['node','tools/build_map_workbench.mjs']),
          ('python',[sys.executable,'-m','pytest','-q','tests']),
          ('node',['npm','test']),('typecheck',['npm','run','typecheck']),
          ('rust',['cargo','test','--locked','--offline','--workspace']),
          ('native-build',['cargo','build','--locked','--offline','-p','wls-dashboard','-p','wls-geospatial-worker'])]
rows=[]
def interrupt(*_):raise KeyboardInterrupt
signal.signal(signal.SIGTERM,interrupt)
for name,cmd in commands:
    start=time.monotonic()
    try:
        with (OUT/(name+'.log')).open('w') as log:
            with subprocess.Popen(cmd,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,start_new_session=True) as process:
                # Prior Python/Node stages: 114/229 s. Recompiler adds measured
                # native conformance and retained integration work. These finite
                # suite budgets leave headroom; worker caps remain unchanged.
                try:code=process.wait(timeout={'python':150,'node':300}.get(name,120))
                except BaseException:
                    try:os.killpg(process.pid,signal.SIGKILL)
                    except ProcessLookupError:pass
                    process.wait();raise
        row={'check':name,'command':cmd,'status':'pass' if code==0 else 'fail','exitCode':code}
    except (OSError,subprocess.TimeoutExpired,KeyboardInterrupt) as e:
        row={'check':name,'command':cmd,'status':'blocked','reason':type(e).__name__}
    row['elapsedSeconds']=time.monotonic()-start;rows.append(row);print(name,row['status'],flush=True)
    if row['status']!='pass':break
source_files(ROOT,source_manifest) # a passing run must not silently change its inputs
receipt={'schema':'wls.local-qualification.v1','sourceRevision':source_manifest['revision'],'platform':platform.platform(),'python':sys.version,
         'checks':rows,'scope':'CPU offline tests and build; no genuine-source, inference, hosted CI or physical GPU qualification'}
(OUT/'checks.json').write_text(json.dumps(receipt,indent=2)+'\n')
raise SystemExit(0 if len(rows)==len(commands) and all(r['status']=='pass' for r in rows) else 1)
