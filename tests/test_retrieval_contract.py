import json
from pathlib import Path
import pytest
from wls.retrieval_contract import request,result
VECTORS=json.loads((Path(__file__).resolve().parents[1]/'contracts/retrieval/conformance.json').read_text())
@pytest.mark.parametrize('v',VECTORS,ids=lambda v:v['name'])
def test_d1_wire_conformance(v):
    try:
        f=result if json.loads(v['raw'])['schema']=='wls.retrieval-result.v1' else request
        f(v['raw']);accepted=True
    except Exception:accepted=False
    assert accepted==v['accept']
