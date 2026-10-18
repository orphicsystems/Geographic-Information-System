"""Rerun selected immutable reference regressions; never install or fetch source.

The supplied extracted roots must match every inventoried selected file hash.
Test dependencies must already be installed by the operator. Original archives
remain the reference freeze; these tests do not prove Git publisher authenticity.
"""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
def main():
 p=argparse.ArgumentParser();p.add_argument('reference_root',type=Path);args=p.parse_args()
 root=Path(__file__).resolve().parents[1]
 manifest=json.loads((root/'docs/reference-inventory/received-verification.json').read_text())
 for archive in manifest['archives']:
  for item in archive['files']:
   path=args.reference_root/item['path']
   if hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:raise ValueError('Reference changed: '+item['path'])
 commands=[('bench-upstream.log','Notations-Estimator-Bench-main',[sys.executable,'-m','pytest','-q','tests'],'.'),
 ('recompiler-upstream.log','Notations-State-Recompiler-main',[sys.executable,'-m','pytest','-q','tests/test_affine.py'],'src'),
 ('globe-upstream.log','Notations-Real-Time-Globe-main',['node','--test','tests/view-tools.test.mjs','tests/industrial-recheck.test.mjs','tests/scene-geometry.test.mjs'],None)]
 import os
 for log,directory,cmd,pythonpath in commands:
  env=os.environ.copy()
  if pythonpath:env['PYTHONPATH']=pythonpath
  with (root/'docs/qualification'/log).open('w') as output:
   result=subprocess.run(cmd,cwd=args.reference_root/directory,env=env,stdout=output,stderr=subprocess.STDOUT,timeout=60)
  if result.returncode:raise RuntimeError(directory+' failed; inspect '+log)
 print('Selected pinned upstream suites completed; inspect skipped and unperformed cases separately.')
if __name__=='__main__':main()
