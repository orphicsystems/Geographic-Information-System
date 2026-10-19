import json,sys,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.runtime import bind_ncp
from wls.ncp import execute,domain_recording,reopen

def test_fixed_typescript_worker_has_native_occurrence_and_no_arbitrary_module_surface():
    p=json.loads((ROOT/'fixtures/framemapper/economy-rule-vectors.json').read_text())['cases'][0]['request']
    registry=bind_ncp();run=domain_recording(p,[p['inputRef']],mode='synthetic-main')
    e,r=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.framemapper.inspect-state.v1',p)
    assert e['status']=='completed',e
    out=r['data']['nativeOutput'];assert out['nativeResult']['nativeIssues']==[] and out['nativeResult']['admission']=='not-performed'
    assert reopen(e,r)['result_id']==r['result_id']
    p['state']['observations'][0]['value']=-0.0
    run=domain_recording(p,[p['inputRef']],mode='synthetic-main')
    e,r=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.framemapper.inspect-state.v1',p)
    assert e['status']=='completed',e
    assert math.copysign(1,r['data']['nativeOutput']['nativeResult']['magnitudes'][0]['magnitudeKtPerYear'])==-1
    assert reopen(e,r)['result_id']==r['result_id']
    p['module']='arbitrary-module';run=domain_recording(p,[p['inputRef']],mode='synthetic-main')
    refused,no_result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.framemapper.inspect-state.v1',p)
    assert refused['status']=='refused' and no_result is None
