from copy import deepcopy
import pytest
from wls.retrieval import eligible_snapshot, bm25, cosine, fuse


def row(deps=()):
    return dict(received_at='2026-01-01T00:00:00Z', available_at='2026-01-01T01:00:00Z', admitted_at='2026-01-01T02:00:00Z', prerequisites=list(deps), world_valid=dict(start='2025-01-01T00:00:00Z',end=None,end_kind='open'))


def select(records, **kw):
    return eligible_snapshot(records,['root'],cutoff='2026-02-01T00:00:00Z',access=lambda r:r.get('allowed',True),current_epoch=lambda:1,expected_epoch=1,role_registry={'derived-from':{'world_valid_required':False}},**kw)


def test_closure_admission_unknown_interval_and_current_denial():
    records={'root':row([{'role':'derived-from','ref':'dep'}]),'dep':row()}
    assert set(select(records))=={'root','dep'}
    for change in ({'admitted_at':None},{'admitted_at':'2027-01-01T00:00:00Z'},{'allowed':False}):
        altered=deepcopy(records);altered['dep'].update(change);assert select(altered)=={}
    records['root']['world_valid']['end_kind']='unknown'
    assert select(records,effective_at='2026-01-01T00:00:00Z')=={}
    assert select(records) # no implied world-valid constraint in system-available mode
    records['dep']['prerequisites']=[{'role':'derived-from','ref':'root'}]
    with pytest.raises(ValueError,match='cycle'):select(records)


def test_ranking_ties_exact_lane_and_normalization():
    assert [r[0] for r in bm25('steel',{'b':'steel','a':'steel','c':'plastic'})]==['a','b']
    assert cosine([1.,0.],{'b':[1.,0.],'a':[1.,0.]})==[('a',1.),('b',1.)]
    with pytest.raises(ValueError):cosine([2.,0.],{'a':[1.,0.]})
    result=fuse([(str(i),1) for i in range(100)],[],[],exact_ids=['exact'])
    assert result['generation_candidates'][0]=='exact' and len(result['generation_candidates'])==20
    assert len(result['rerank_candidates'])==40
