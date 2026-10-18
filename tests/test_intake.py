from pathlib import Path
import sys
import pytest
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'python'),str(ROOT/'adapters/vendor/data-intake')]
from wls.intake import acquire, source_binding
from daf.orchestration.source_registry import SourceDefinition
T='2026-10-18T10:00:00Z'
def rights():
    gate={'state':'allowed','reviewedTermsRef':'fixture:terms','reviewer':'fixture:owner','rightsVersion':'fixture:v1',
          'reviewedAt':'2026-01-01T00:00:00Z','effectiveFrom':'2026-01-01T00:00:00Z','expiresAt':'2027-01-01T00:00:00Z'}
    return {'allowedProducts':['corridor'],'gates':{x:gate for x in ('access','retention','transformation')}}
def source():return SourceDefinition('fixture:source','Author-owned synthetic source','logistics','wls:fixture:source',capabilities=('incremental',))
def test_native_acquisition_restart_duplicate_and_revision(tmp_path):
    pages=[('0001','Author-owned synthetic notice')]
    binding=source_binding('fixture:source',lambda since:pages)
    a=acquire(tmp_path,source(),binding,rights(),product='corridor',requested_at=T,plan_id='fixture:plan')
    b=acquire(tmp_path,source(),binding,rights(),product='corridor',requested_at=T,plan_id='fixture:plan')
    assert a['nativeOutcome']=='acquired' and b['nativeOutcome']=='duplicate'
    assert a['artifacts'][0]['version_id']==b['artifacts'][0]['version_id']
    assert b['artifacts'][0]['is_new'] is False and not b['canonicalAdmission']
    pages[:]=[('0001','Corrected synthetic notice')]
    c=acquire(tmp_path,source(),binding,rights(),product='corridor',requested_at=T,plan_id='fixture:plan')
    assert c['artifacts'][0]['version_id']!=a['artifacts'][0]['version_id']

def test_native_source_failure_keeps_checkpoint_and_safe_restart(tmp_path):
    def timeout(since):raise TimeoutError('simulated timeout')
    r=acquire(tmp_path,source(),source_binding('fixture:source',timeout),rights(),product='corridor',requested_at=T,plan_id='fixture:plan')
    assert r['nativeOutcome']=='source_unavailable' and r['partialRetentionPossible']
    assert not list((tmp_path/'checkpoints').glob('*.json'))

def test_unknown_rights_never_calls_source(tmp_path):
    def forbidden(since):raise AssertionError('must not fetch')
    profile=rights();profile['gates']['access']={ 'state':'unknown' }
    with pytest.raises(ValueError,match='rights-blocked'):
        acquire(tmp_path,source(),source_binding('fixture:source',forbidden),profile,product='corridor',requested_at=T,plan_id='fixture:plan')
