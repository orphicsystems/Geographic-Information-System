import pytest
from wls.read_analysis import aggregate, temporal_join

def record(name, value=None, interval=None):
    return {'record':{'id':name,'revision':'r:1'},'quantity':value,'interval':interval}
def q(n,d='1',basis='basis:1'):
    return {'numerator':str(n),'denominator':d,'basis_ref':basis}
def payload(records,parameters):
    return {'schema':'wls.read-analysis-input.v1','records':records,'parameters':parameters,'coverage':'complete'}

def test_exact_sum_does_not_round_and_keeps_basis_and_full_membership():
    p=payload([record('a',q(1,'10')),record('b',q(2,'10'))],{'method':'sum','basis_ref':'basis:1'})
    out=aggregate(p)
    assert out['value']=={'numerator':'3','denominator':'10','basis_ref':'basis:1'}
    assert out['record_refs']==[r['record'] for r in p['records']]
    assert out['coverage']=='complete'

def test_empty_count_is_zero_only_for_complete_explicit_scope():
    assert aggregate(payload([],{'method':'count-records'}))['count']==0
    p=payload([],{'method':'count-records'});p['coverage']='partial'
    with pytest.raises(ValueError,match='coverage'):aggregate(p)
    with pytest.raises(ValueError,match='empty'):aggregate(payload([],{'method':'sum','basis_ref':'basis:1'}))

@pytest.mark.parametrize('quantity',[q(1,basis='basis:other'),q('01'),q(1,'0'),q(True),q(1,'-1'),q('1e9'),{**q(1),'unit':'kg'}])
def test_aggregation_refuses_incompatible_or_coerced_values(quantity):
    with pytest.raises(ValueError):aggregate(payload([record('a',quantity)],{'method':'sum','basis_ref':'basis:1'}))

def test_duplicate_identity_and_partial_quantity_never_make_a_complete_sum():
    a=record('a',q(1))
    for records in [[a,a],[a,record('b')]]:
        with pytest.raises(ValueError):aggregate(payload(records,{'method':'sum','basis_ref':'basis:1'}))

def test_half_open_join_preserves_pairs_and_unknown_intervals_as_partial():
    interval=lambda a,b:{'start':a,'end':b,'end_kind':'declared-open' if b is None else 'declared'}
    t=lambda h:f'2026-10-19T{h:02}:00:00Z'
    records=[record('a',interval=interval(t(1),t(2))),record('b',interval=interval(t(2),t(3))),record('c',interval=interval(t(1),None)),record('unknown')]
    out=temporal_join(payload(records,{'predicate':'overlaps-half-open','left_refs':['a','unknown'],'right_refs':['b','c']}))
    assert [(p['left']['id'],p['right']['id']) for p in out['pairs']]==[('a','c')]
    assert out['coverage']=='partial' and out['unknown_refs']==[records[3]['record']]
    assert out['record_refs']==[records[0]['record'],records[2]['record']]

def test_temporal_profiles_reject_bad_dates_empty_intervals_and_undeclared_open_ends():
    for interval in [{'start':'2026-02-30T00:00:00Z','end':None,'end_kind':'declared-open'},
                     {'start':'2026-10-19T01:00:00Z','end':'2026-10-19T01:00:00Z','end_kind':'declared'},
                     {'start':'2026-10-19T01:00:00Z','end':None,'end_kind':'unknown'}]:
        with pytest.raises(ValueError):temporal_join(payload([record('a',interval=interval)],{'predicate':'overlaps-half-open','left_refs':['a'],'right_refs':['a']}))

def test_registered_ncp_aggregate_retains_native_execution_and_reopens_without_run():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording,execute,reopen
    p=payload([record('a',q(1)),record('b',q(2))],{'method':'sum','basis_ref':'basis:1'})
    registry=bind_ncp();run=domain_recording(p,['fixture:admitted-input'],mode='recorded')
    execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.read.aggregate.v1',p)
    assert execution['status']=='completed'
    assert result['data']['nativeOutput']['value']['numerator']=='3'
    assert reopen(execution,result)['result_id']==result['result_id']
