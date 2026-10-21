from copy import deepcopy
from pathlib import Path
import csv
import sys
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.capabilities import catalogue, validate_catalogue


def test_all_required_expansion_jobs_have_one_capability_without_fake_enablement():
    c = catalogue()
    with (ROOT/'docs/work-orders/WLS-Expanded-Task-Register-2026-10-21.csv').open(newline='') as f:
        jobs = {r['id'] for r in csv.DictReader(f) if r['family'] == 'X'}
    assert {r['workOrderRef'] for r in c['capabilities']} == jobs
    assert len(c['capabilities']) == 59
    assert all(r['required'] for r in c['capabilities'])
    assert {op for r in c['capabilities'] for op in r['operationRefs']} == {'wls.maritime.port-call-candidates.v1'}
    assert {r['workOrderRef'] for r in c['capabilities'] if r['engineeringState'] == 'partial'} == {'X01', 'X03', 'X06'}


@pytest.mark.parametrize('change', [
    lambda c: c.update(extra='execute'),
    lambda c: c['authorityOwners'].update(evidence='browser'),
    lambda c: c['capabilities'].append(deepcopy(c['capabilities'][0])),
    lambda c: c['capabilities'][0].update(engineeringState='qualified'),
    lambda c: c['capabilities'][0].update(required=False),
    lambda c: c['capabilities'][0].update(operationRefs=['arbitrary.shell']),
    lambda c: c['capabilities'][1].update(operationRefs=['wls.maritime.port-call-candidates.v1']),
    lambda c: c['capabilities'][0].update(dependencyRefs=['X01']),
    lambda c: c['capabilities'][0].update(dependencyRefs=['X99']),
])
def test_catalogue_cannot_invent_readiness_operations_or_authority(change):
    c = catalogue(); change(c)
    with pytest.raises(ValueError): validate_catalogue(c)
