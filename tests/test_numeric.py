import json,sys
from pathlib import Path
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.numeric import exact,decimal
VECTORS=json.loads((ROOT/'contracts/golden-vectors/exact-numbers.json').read_text())
@pytest.mark.parametrize('vector',VECTORS,ids=lambda v:v['id'])
def test_exact_numeric_vectors(vector):
 v=vector['value'];run=lambda: exact(v) if v['kind']=='rational' else decimal(v)
 if vector['accept']:run()
 else:
  with pytest.raises(ValueError):run()
