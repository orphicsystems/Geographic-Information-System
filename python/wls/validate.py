"""Schema validation plus cross-field clock/identity invariants."""
import json
from datetime import datetime
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
from .codec import canonical

ROOT = Path(__file__).resolve().parents[2]
FORMATS = FormatChecker()

@FORMATS.checks('date-time', raises=(ValueError, TypeError))
def valid_time(value):
    if not isinstance(value,str): return True
    parsed=datetime.fromisoformat(value.replace('Z','+00:00'))
    return parsed.tzinfo is not None and 'T' in value

def instant(s):
    return datetime.fromisoformat(s.replace('Z','+00:00'))

def validate(record):
    canonical(record)
    name = record.get('schemaId','').split('.')
    if len(name)!=3 or name[0]!='wls' or name[2]!='v1':
        raise ValueError('unsupported_schema')
    path = ROOT/'contracts/json-schema'/f'{name[1]}.json'
    if not path.is_file(): raise ValueError('unsupported_schema')
    schema=json.loads(path.read_text())
    Draft202012Validator(schema,format_checker=FORMATS).validate(record)
    if name[1] in ('ProjectionEnvelope','ExecutionEnvelope'):
        if record['executionId'] in record['inputRefs'] or record['executionId']==record['operationId']:
            raise ValueError('identity_conflation')
    if name[1]=='Assertion':
        usable=record['clocks']['usable']['value']
        if record['availableAt']!=usable: raise ValueError('availability_mismatch')
    if name[1]=='ProjectionEnvelope':
        if record['dataMode'].startswith('synthetic') and record['canonicalAdmission']:
            raise ValueError('synthetic_admission')
        if record['canonicalAdmission'] and record['admissionRef'] is None:
            raise ValueError('missing_admission_reference')
        ids=set()
        for row in record['rows']:
            if row['id'] in ids: raise ValueError('duplicate_domain_id')
            ids.add(row['id'])
            if instant(row['availableAt'])>instant(record['cutoff']): raise ValueError('future_row')
            if row['availableAt']!=row['assertion']['availableAt']: raise ValueError('availability_mismatch')
            if row['assertion']['clocks']['usable']['value']!=row['availableAt']: raise ValueError('availability_mismatch')
    return record
