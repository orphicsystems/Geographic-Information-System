import copy
import sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.history import as_of, resolve_candidates
from wls.products import exposure, corridor, procurement, temporal_features
T0='2026-10-18T08:00:00Z'; T1='2026-10-18T09:00:00Z'; T2='2026-10-18T09:10:00Z'

def base(id='r1', **kw): return {'id':id,'availableAt':T0,**kw}

def test_late_availability_and_transitive_policy_leakage():
    late=base(availableAt=T2,receivedAt='2026-10-18T08:04:00Z')
    assert not as_of([late],T1)['rows']
    derived=base(dependencies=[base('model',availableAt=T2)])
    assert not as_of([derived],T1)['rows']
    assert len(as_of([derived],T2)['rows'])==1

def test_correction_preserves_saved_view_and_does_not_rerun():
    first=base(); correction=base('r2',availableAt=T2,supersedes='r1')
    before=as_of([first,correction],T1)
    assert before['rows'][0].get('projectedStatus') is None
    assert as_of([first,correction],T2)['rows'][0]['projectedStatus']=='superseded'
    assert as_of([first,correction],T1)==before

@pytest.mark.parametrize('mode',['WHAT_THE_SOURCE_KNEW','source-known','unknown'])
def test_unsupported_source_knowledge_refuses(mode):
    with pytest.raises(ValueError): as_of([],T1,mode=mode)

def test_mapping_candidates_never_first_adapter_wins():
    rows=[base(namespace='lei',entityKey='company',value='A'),base('r2',namespace='lei',entityKey='company',value='B')]
    result=resolve_candidates(rows,T1)[0]
    assert result['resolution']=='conflict' and result['canonical'] is None
    assert len(result['candidates'])==2

def test_exact_material_denominator_and_suppression():
    common=dict(material='PE',classification='HS2022:3901',period='2025',unit='CAD')
    rows=[base(region='CA',value='0.1',**common),base('b',region='US',value='0.2',**common),
          base('c',region=None,value='1',suppressed=True,**common)]
    result=exposure(rows,T1,**{k:common[k] for k in ('material','classification','period','unit')})
    assert result['observedTotal']=='3/10' and result['hhi']=='5/9'
    assert result['unresolved']==['c']
    rows[0]['unit']='kg'
    with pytest.raises(ValueError):exposure(rows,T1,**common)

def test_direction_and_mode_and_dispatch_interval():
    rows=[base(routeNodes=['bridge'],direction='east',modes=['road'],effectiveFrom=T0,effectiveTo=T2),
          base('opposite',routeNodes=['bridge'],direction='west',modes=['road'],effectiveFrom=T0)]
    assert corridor(rows,T1,route_nodes=['bridge'],direction='east',mode='road',dispatch_at=T1)['applicableRefs']==['r1']
    assert corridor(rows,T2,route_nodes=['bridge'],direction='east',mode='rail',dispatch_at=T2)['events']==[]
    rows[0]['effectiveTo']=None;rows[0]['effectiveEndKind']='unknown'
    uncertain=corridor(rows,T1,route_nodes=['bridge'],direction='east',mode='road',dispatch_at=T1)
    assert uncertain['applicableRefs']==[] and uncertain['possibleMatchRefs']==['r1']

def test_procurement_amendment_does_not_duplicate_demand_and_cancel_is_not_actionable():
    common=dict(providerId='ted',procedureId='p',lotId='1',capabilities=['polymer'],support=['artifact:1'])
    a=base(specification='2 mm',deadline='2026-10-18T10:00:00Z',status='open',**common)
    b=base('b',availableAt=T2,supersedes='r1',specification='3 mm',deadline=T2,status='cancelled',**common)
    result=procurement([a,b],T2,capabilities=['polymer'])['opportunities']
    assert len(result)==1 and not result[0]['actionable']
    assert {d['field'] for d in result[0]['diff']}=={'specification','deadline','status'}
    assert procurement([a,b],T1,capabilities=['polymer'])['opportunities'][0]['actionable']
    assert not procurement([a],'2026-10-18T10:00:00Z',capabilities=['polymer'])['opportunities'][0]['actionable']
    a['deadline']=None
    assert not procurement([a],T1,capabilities=['polymer'])['opportunities'][0]['actionable']

def test_equal_power_does_not_collapse_raw_identity():
    def seq(values):return [base(str(i),eventSeconds=i,value=v) for i,v in enumerate(values)]
    a=temporal_features(seq([1,0,-1,0]),T1,interval_seconds=1)
    b=temporal_features(seq([0,1,0,-1]),T1,interval_seconds=1)
    assert a['power']==pytest.approx(b['power']) and a['rawDigest']!=b['rawDigest']
    with pytest.raises(ValueError):temporal_features(seq([1,None,2]),T1,interval_seconds=1)

def test_future_append_does_not_change_prior_projection_identity():
    first=base()
    assert as_of([first],T1)==as_of([first,base("future",availableAt=T2)],T1)


def test_material_revision_does_not_double_count_and_direction_correction_retires_prior():
    common=dict(material='PE',classification='HS2022:3901',period='2025',unit='CAD',region='CA')
    rows=[base(value='10',**common),base('corrected',availableAt=T2,supersedes='r1',value='12',**common)]
    args={k:common[k] for k in ('material','classification','period','unit')}
    assert exposure(rows,T1,**args)['observedTotal']=='10'
    assert exposure(rows,T2,**args)['observedTotal']=='12'
    original=base(routeNodes=['bridge'],direction='east',modes=['road'],effectiveFrom=T0)
    changed={**original,'id':'corrected','availableAt':T2,'supersedes':'r1','direction':'west'}
    assert corridor([original,changed],T2,route_nodes=['bridge'],direction='east',mode='road',dispatch_at=T2)['applicableRefs']==[]


def test_suppressed_missing_value_is_unknown_not_parse_failure_or_zero():
    common=dict(material='PE',classification='HS2022:3901',period='2025',unit='CAD')
    rows=[base('available',value='10',region='CA',**common),base('suppressed',value=None,suppressed=True,region='US',**common)]
    result=exposure(rows,T1,**common)
    assert result['coverage']=='partial' and result['observedTotal']=='10' and result['unresolved']==['suppressed']

@pytest.mark.parametrize('shape',['gap','cycle-with-head','fork','missing-procedure'])
def test_incomplete_or_disconnected_revision_chain_is_never_actionable(shape):
    common=dict(providerId='ted',procedureId='p',lotId='1',capabilities=['polymer'],support=['artifact:fixture'],specification='3 mm',deadline='2026-11-01T12:00:00Z',status='amended')
    a=base('a',**common);b=base('b',supersedes='a',**common)
    rows=[a,b]
    if shape=='gap':b['supersedes']='absent'
    if shape=='cycle-with-head':rows=[a,base('c',supersedes='d',**common),base('d',supersedes='c',**common)]
    if shape=='fork':rows.append(base('c',supersedes='a',**common))
    if shape=='missing-procedure':rows=[{**a,'procedureId':None}]
    result=procurement(rows,T1,capabilities=['polymer'])['opportunities'][0]
    assert not result['actionable']
