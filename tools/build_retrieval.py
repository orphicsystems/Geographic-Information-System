"""Build and bind the locked CPU retrieval kernel, including shared-target checkouts."""
import os,shutil,subprocess,hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
binary='wls-retrieval-engine.exe' if os.name=='nt' else 'wls-retrieval-engine'
subprocess.run(['cargo','build','--locked','--offline','-p','wls-retrieval-engine'],cwd=ROOT,check=True,timeout=120)
target=Path(os.environ.get('CARGO_TARGET_DIR',str(ROOT/'target')))
if not target.is_absolute():target=ROOT/target
source=target/'debug'/binary;destination=ROOT/'target/debug'/binary
if source.resolve()!=destination.resolve():
 destination.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,destination)

paths=sorted((ROOT/'services/retrieval-engine/src').glob('*.rs'))+[ROOT/'apps/bevy-dashboard/src/codec.rs',ROOT/'apps/bevy-dashboard/src/map_contract.rs',ROOT/'Cargo.lock']+sorted((ROOT/'contracts/retrieval').glob('*.json'))
files=[{'path':str(p.relative_to(ROOT)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in paths]
receipt={'schema':'wls.retrieval-kernel-build.v1','binarySha256':hashlib.sha256(destination.read_bytes()).hexdigest(),'files':files,'scope':'CPU kernel; immutable authorized snapshot required; no source/admission authority'}
(ROOT/'docs/qualification/current/retrieval-kernel-build.json').write_text(json.dumps(receipt,indent=2)+'\n')
