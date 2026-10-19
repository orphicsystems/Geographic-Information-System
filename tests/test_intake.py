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


def test_partial_pagination_restart_and_cancellation_are_durable(tmp_path):
    import json,threading
    from wls.intake import acquire_pages
    from daf.catalog.checkpoint import CheckpointStore
    calls=[]
    def initial(since):
        calls.append(since);yield ('page:1','first page')
        raise TimeoutError('https://source.invalid/?secret=never-retain-in-diagnostics')
    a=acquire_pages(tmp_path,source(),initial,rights(),product='corridor',requested_at=T,plan_id='fixture:paged')
    assert a['disposition']=='partial' and a['pages'][0]['nativeOutcome']=='acquired'
    assert CheckpointStore(tmp_path/'checkpoints').get('fixture:paged').position=='page:1'
    def resume(since):
        calls.append(since);yield ('page:2','second page')
    b=acquire_pages(tmp_path,source(),resume,rights(),product='corridor',requested_at=T,plan_id='fixture:paged')
    assert b['disposition']=='complete' and calls==[None,'page:1']
    cancelled=threading.Event();cancelled.set()
    c=acquire_pages(tmp_path,source(),lambda _:(_ for _ in ()).throw(AssertionError('must not fetch')),rights(),product='corridor',requested_at=T,plan_id='fixture:paged',cancelled=cancelled)
    assert c['disposition']=='cancelled'
    assert CheckpointStore(tmp_path/'checkpoints').get('fixture:paged').position=='page:2'
    receipts=[json.loads(p.read_text()) for p in (tmp_path/'attempts').glob('*.json')]
    assert len({r['attempt_ref'] for r in receipts if r['phase']=='started'})==5
    assert all('never-retain' not in json.dumps(r) for r in receipts)
    assert a['acquisitionAttemptRef']!=b['acquisitionAttemptRef']


def test_plan_id_cannot_escape_checkpoint_root(tmp_path):
    with pytest.raises(ValueError,match='plan-id'):
        acquire(tmp_path,source(),source_binding('fixture:source',lambda _:[]),rights(),product='corridor',requested_at=T,plan_id='../escape')
