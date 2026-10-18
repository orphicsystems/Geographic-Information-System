import copy
import json
from pathlib import Path
import sys
import pytest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'python'))
from wls.codec import loads,digest
from wls.validate import validate

VECTORS=json.loads((ROOT/'contracts/golden-vectors/serialization.json').read_text())
@pytest.mark.parametrize('vector',VECTORS,ids=lambda v:v['id'])
def test_shared_serialization(vector):
    if vector['accept']: assert digest(loads(vector['json']))==vector['digest']
    else:
        with pytest.raises(ValueError): loads(vector['json'])

def fixture():return json.loads((ROOT/'fixtures/synthetic/investigations.json').read_text())['projection']
def test_projection_and_assertions_validate():
    p=fixture();validate(p)
    for row in p['rows']:validate(row['assertion'])

@pytest.mark.parametrize('mutation',[
 lambda p:p.update(schemaVersion='2.0.0'),
 lambda p:p.update(schemaId='arbitrary.Schema.v1'),
 lambda p:p.update(canonicalAdmission=True),
 lambda p:p.update(executionId=p['operationId']),
 lambda p:p['rows'][0].update(availableAt='2026-10-19T00:00:00Z'),
 lambda p:p['rows'].append(copy.deepcopy(p['rows'][0])),
 lambda p:p['rows'][0].update(latitude=True),
 lambda p:p['rows'][0]['assertion']['clocks']['received'].update(value='2026-02-30T00:00:00Z'),
 lambda p:p['rows'][0]['assertion']['clocks']['received'].update(value='2026-10-18T12:00:00'),
])
def test_adversarial_projection(mutation):
    p=fixture();mutation(p)
    with pytest.raises(Exception):validate(p)

def test_null_and_omitted_and_negative_zero_are_distinct():
    assert digest(loads('{}'))!=digest(loads('{"x":null}'))
    assert digest(loads('0'))!=digest(loads('-0'))

def test_all_schema_documents_are_valid():
    from jsonschema import Draft202012Validator
    for path in (ROOT/'contracts/json-schema').glob('*.json'): Draft202012Validator.check_schema(json.loads(path.read_text()))
