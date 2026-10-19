"""Run local qualification with explicit per-check receipts; never changes task acceptance."""
import hashlib,json,os,platform,shutil,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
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
for name,cmd in commands:
    start=time.monotonic()
    try:
        with (OUT/(name+'.log')).open('w') as log:
            result=subprocess.run(cmd,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=120)
        row={'check':name,'command':cmd,'status':'pass' if result.returncode==0 else 'fail','exitCode':result.returncode}
    except (OSError,subprocess.TimeoutExpired) as e:
        row={'check':name,'command':cmd,'status':'blocked','reason':type(e).__name__}
    row['elapsedSeconds']=time.monotonic()-start;rows.append(row);print(name,row['status'],flush=True)
    if row['status']!='pass':break
receipt={'schema':'wls.local-qualification.v1','platform':platform.platform(),'python':sys.version,
         'checks':rows,'scope':'CPU offline tests and build; no genuine-source, inference, hosted CI or physical GPU qualification'}
(OUT/'checks.json').write_text(json.dumps(receipt,indent=2)+'\n')
raise SystemExit(0 if len(rows)==len(commands) and all(r['status']=='pass' for r in rows) else 1)
