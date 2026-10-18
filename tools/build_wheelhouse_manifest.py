"""Hash the Linux/Python-3.12 wheel set, then emit a --require-hashes lock."""
from pathlib import Path
import hashlib,json,zipfile
ROOT=Path(__file__).resolve().parents[1];folder=ROOT/'local-results/wheelhouse';entries=[]
for p in sorted(folder.glob('*.whl')):
 with zipfile.ZipFile(p) as z:
  name=next(x for x in z.namelist() if x.endswith('.dist-info/METADATA'))
  meta=z.read(name).decode();fields=dict(line.split(': ',1) for line in meta.splitlines() if line.startswith(('Name: ','Version: ')))
 entries.append({'name':fields['Name'],'version':fields['Version'],'filename':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sizeBytes':p.stat().st_size})
if len(entries)!=len((ROOT/'requirements.lock').read_text().splitlines()):raise ValueError('incomplete-wheelhouse')
(ROOT/'requirements.hashed.lock').write_text('\n'.join(f"{e['name']}=={e['version']} --hash=sha256:{e['sha256']}" for e in entries)+'\n')
(ROOT/'docs/qualification/current/wheelhouse.json').write_text(json.dumps({'platform':'Linux x86_64; CPython 3.12','wheels':entries,'portableAcrossPlatforms':False},indent=2)+'\n')
print(len(entries),'wheel files hashed')
