"""Materialize explicitly synthetic examples for every published record schema."""
import json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.validate import validate
def sample(schema,path='record'):
 if 'const' in schema:return schema['const']
 if 'enum' in schema:return schema['enum'][0]
 if 'anyOf' in schema:return None if any(s.get('type')=='null' for s in schema['anyOf']) else sample(schema['anyOf'][0],path)
 kind=schema.get('type','object')
 if kind=='object':return {k:sample(v,path+'.'+k) for k,v in schema.get('properties',{}).items() if k in schema.get('required',[])}
 if kind=='array':return [sample(schema['items'],path+'.item') for _ in range(schema.get('minItems',0))]
 if kind in ('integer','number'):return max(0,schema.get('minimum',0))
 if kind=='boolean':return False
 if kind=='null':return None
 if schema.get('format')=='date-time':return '2026-10-18T17:00:00Z'
 if schema.get('format')=='uri':return 'https://example.invalid/synthetic-source'
 if schema.get('pattern','').startswith('^sha256:'):return 'sha256:'+'0'*64
 return 'fixture:'+path.replace('.','-')
dest=ROOT/'contracts/examples';dest.mkdir(exist_ok=True)
for path in (ROOT/'contracts/json-schema').glob('*.json'):
 example=sample(json.loads(path.read_text()))
 if path.stem=='Assertion':example['clocks']['usable']['value']=example['availableAt']
 if path.stem=='ProjectionEnvelope':example=json.loads((ROOT/'fixtures/synthetic/investigations.json').read_text())['projection']
 validate(example)
 (dest/path.name).write_text(json.dumps(example,ensure_ascii=False,indent=2)+'\n')
print('Validated 11 explicitly synthetic schema examples')
