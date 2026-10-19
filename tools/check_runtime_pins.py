"""Verify selected upstream bytes without importing any runtime or running any worker."""
import hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
entries=json.loads((ROOT/'docs/reference-inventory/vendored-runtime.json').read_text())
entries+=json.loads((ROOT/'docs/followup/reference-inventory/vendored-runtime.json').read_text())
pin=json.loads((ROOT/'adapters/vendor/rustgis-cog/PIN.json').read_text())
entries.append({'destination':'adapters/vendor/rustgis-cog/cog.rs','sha256':pin['sha256']})
for item in entries:
 p=ROOT/item['destination']
 if hashlib.sha256(p.read_bytes()).hexdigest()!=item['sha256']:raise SystemExit('PIN MISMATCH: '+item['destination'])
print(f'PASS: {len(entries)} verbatim upstream file identities')
