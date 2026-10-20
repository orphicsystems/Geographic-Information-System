from copy import deepcopy
import pytest

def ref(name):return {'id':name,'revision':'fixture:revision'}
def time(minute):return f'2026-10-19T00:{minute:02}:00Z'
def event(name,source,target,departure,arrival,status='reported'):
    return {'record':ref(name),'source':ref(source),'target':ref(target),'departure':None if departure is None else time(departure),'arrival':None if arrival is None else time(arrival),'event_status':status}
def payload(events,max_hops=3):
    return {'schema':'wls.read-chronological-input.v1','records':events,'parameters':{'source_ref':'S','target_ref':'T','start_at':time(0),'end_at':time(59),'max_hops':max_hops,'event_status':'reported'},'coverage':'complete'}
def run(value):
    from wls.read_analysis import chronological_paths
    return chronological_paths(value)

def test_chronological_paths_preserve_time_states_and_simple_path_histories():
    p=payload([event('SX','S','X',0,10),event('XM','X','M',10,20),event('SM','S','M',0,30),event('MX','M','X',35,40),event('XT','X','T',45,50)])
    out=run(p)
    paths={tuple(r['id'] for r in x['event_refs']) for x in out['paths']}
    assert paths=={('SX','XT'),('SM','MX','XT')}
    assert out['coverage']=='complete'
    assert out['event_status']=='reported'
    assert len(out['input_record_refs'])==5
    assert out['paths'][1]['arrival_at']==time(50)

def test_simultaneous_overlap_is_not_a_chronological_connection():
    p=payload([event('SM','S','M',0,30),event('too-early','M','T',20,40),event('wait','M','T',30,50)])
    out=run(p);assert [[r['id'] for r in x['event_refs']] for x in out['paths']]==[['SM','wait']]
    p['parameters']['end_at']=time(50);assert run(p)['paths']==[],'Horizon end is excluded'

def test_unknown_times_and_caps_never_become_complete_negative_results():
    p=payload([event('unknown','S','T',None,None)]);out=run(p)
    assert out['coverage']=='partial' and out['unknown_refs']==[ref('unknown')] and not out['paths']
    p=payload([event('SM','S','M',0,10),event('MT','M','T',20,30)],1)
    out=run(p);assert out['coverage']=='partial' and 'hop-budget' in out['omission_reasons'] and not out['paths']
    p=payload([event('SM'+str(i),'S','M',0,10) for i in range(16)]+[event('MT'+str(i),'M','T',20,30) for i in range(16)])
    out=run(p);assert len(out['paths'])==256 and out['coverage']=='complete'
    p=payload([event('SA'+str(i),'S','A',0,5) for i in range(11)]+[event('AB'+str(i),'A','B',10,15) for i in range(10)]+[event('BT'+str(i),'B','T',20,25) for i in range(11)])
    out=run(p);assert out['coverage']=='partial' and len(out['paths'])<=256 and out['examined_states']<=512

def test_event_status_is_not_silently_promoted_or_mixed():
    p=payload([event('planned','S','T',0,10,'planned'),event('reported','S','T',0,10)])
    assert run(p)['record_refs']==[ref('reported')]
    p['parameters']['event_status']='planned';assert run(p)['record_refs']==[ref('planned')]

@pytest.mark.parametrize('change',[
    lambda p:p['parameters'].update(max_hops=True),lambda p:p['parameters'].update(max_hops=4),
    lambda p:p['parameters'].update(source_ref='absent'),lambda p:p['records'].append(p['records'][0]),
    lambda p:p['records'][0].update(arrival=time(0)),lambda p:p['records'][0].update(event_status='verified-actual'),
    lambda p:p['records'][0].update(departure='2026-02-30T00:00:00Z'),
    lambda p:p['records'][0]['source'].update(revision='conflicting-revision'),
])
def test_chronological_profile_rejects_ambiguous_or_coerced_contracts(change):
    p=payload([event('ST','S','T',0,10),event('ST2','S','T',20,30)]);change(p)
    with pytest.raises(ValueError):run(p)

def test_registered_chronological_ncp_reopens_native_result_without_new_execution():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording,execute,reopen
    p=payload([event('ST','S','T',0,10)]);registry=bind_ncp();recording=domain_recording(p,['fixture:event-input'],mode='recorded')
    execution,result=execute(registry,recording,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.read.chronological-paths.v1',p)
    assert execution['status']=='completed'
    assert result['data']['nativeOutput']['paths'][0]['event_refs']==[ref('ST')]
    assert reopen(execution,result)['result_id']==result['result_id']

def test_maximum_path_count_fits_the_actual_sealed_pipeline_transport():
    import json,os,subprocess,sys
    from pathlib import Path
    p=payload([event('SM'+str(i),'S','M',0,10) for i in range(16)]+[event('MT'+str(i),'M','T',20,30) for i in range(16)])
    request={'action':'analyze','operation':'wls.read.chronological-paths.v1','inputRefs':['fixture:declared-input'],'payload':p}
    environment={**os.environ,'PYTHONPATH':str(Path(__file__).resolve().parents[1]/'python')}
    result=subprocess.run([sys.executable,'-m','wls.pipeline_worker','--owner-pid',str(os.getpid())],input=json.dumps(request),capture_output=True,text=True,env=environment,timeout=15)
    assert result.returncode==0,result.stderr
    assert len(result.stdout.encode())<=1048576
    occurrence=json.loads(result.stdout);assert occurrence['execution']['status']=='completed'
    assert len(occurrence['result']['data']['nativeOutput']['paths'])==256
