"""Build the locked worker and bind a provisioned shared Cargo target locally."""
import os
from pathlib import Path
import shutil
import subprocess
ROOT=Path(__file__).resolve().parents[1]
subprocess.run(['cargo','build','--locked','--offline','-p','wls-geospatial-worker'],cwd=ROOT,check=True,timeout=120)
target=Path(os.environ.get('CARGO_TARGET_DIR',str(ROOT/'target')))
if not target.is_absolute():target=ROOT/target
source=target/'debug/wls-geospatial-worker';destination=ROOT/'target/debug/wls-geospatial-worker'
if source.resolve()!=destination.resolve():
    destination.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(source,destination)
