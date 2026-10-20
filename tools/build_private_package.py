"""Build a create-only private source ZIP from the verified source manifest."""
import json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.private_package import build
if len(sys.argv)!=2:raise SystemExit('Usage: python tools/build_private_package.py CREATE_ONLY_ZIP_PATH')
manifest=json.loads((ROOT/'docs/qualification/source-manifest.json').read_text())
notices=['README.md','docs/qualification/toolchain-and-licenses.md','docs/qualification/source-manifest.json']
notices+=sorted(str(p.relative_to(ROOT)) for p in (ROOT/'docs/qualification').glob('*-LICENSE.txt'))
notices+=sorted(str(p.relative_to(ROOT)) for p in (ROOT/'adapters').rglob('*') if p.is_file() and p.name in ('LICENSE','NOTICE.md','ATTRIBUTION.md'))
notices+=sorted(str(p.relative_to(ROOT)) for p in (ROOT/'docs/map-workbench/geometry-editor').glob('*-LICENSE'))
receipt=build(ROOT,manifest,sys.argv[1],notices=notices)
print(json.dumps(receipt,indent=2))
