"""Authored pixel fixtures qualify mechanics only, never genuine imagery or GeoAI."""
from copy import deepcopy
from pathlib import Path
import sys
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.codec import digest
from wls.imagery import difference_candidates,evaluate_masks

def payload():
    def image(name,acquired,samples,cloud):
        meta={'id':'fixture:image:'+name,'availableAt':'2026-10-18T08:00:00Z','acquiredAt':acquired,'digest':'sha256:'+'a'*64,
              'licenseReviewRef':'fixture:author-owned-pixels','crs':'EPSG:4326','transform':[10,.01,0,50,0,-.01],
              'resolution':'.01 degree','sensor':'author-created-fixture','bands':['single-comparable-band'],
              'processingBaseline':'fixture:1','maskPolicy':'fixture:cloud-valid','width':2,'height':2,
              'cloudMaskRef':'fixture:cloud:'+name,'validPixelMaskRef':'fixture:valid:'+name}
        body={'metadata':meta,'samples':samples,'valid':[True]*4,'cloud':cloud,'preparationRef':'fixture:preparation:'+name}
        return {**body,'preparedDigest':digest(body)}
    config={'schema':'wls.imagery-difference-model.v1','operation':'wls.imagery.absolute-difference.v1','threshold':.5,'scale':1,'offset':0}
    model={'metadata':{'id':'fixture:model','availableAt':'2026-10-18T08:00:00Z','digest':digest(config),'licenseReviewRef':'fixture:author-owned-config','device':'cpu','offlineBundleRef':'fixture:config'},'configuration':config,'configurationDigest':digest(config)}
    return {'before':image('a','2026-10-17T08:00:00Z',[0,.25,.1,None],[False,False,False,True]),
            'after':image('b','2026-10-18T07:00:00Z',[.75,.75,.2,None],[False,False,False,True]),'model':model,'cutoff':'2026-10-18T09:00:00Z'}

def rebind(p,which):
    p[which]['preparedDigest']=digest({k:v for k,v in p[which].items() if k!='preparedDigest'})

def test_bounded_change_pipeline_masks_threshold_and_independent_evaluation():
    p=payload();r=difference_candidates(p)
    assert r['candidateMask']==[True,True,False,False]
    assert r['score'][-1] is None and (r['candidatePixels'],r['validPixels'],r['excludedPixels'])==(2,3,1)
    assert not any(r['claims'].values()) and r['coverage']=='partial'
    e=evaluate_masks(r['candidateMask'],[True,False,False,False],r['validMask'],prediction_ref='fixture:prediction',label_ref='fixture:label',train_groups=['site:dev'],evaluation_groups=['site:heldout'])
    assert (e['tp'],e['fp'],e['fn'],e['tn'],e['iou'])==(1,1,0,1,.5)

@pytest.mark.parametrize('mode',['mutation','future','sensor','dimension','nonfinite','quality','missing','range','transform','model'])
def test_preparation_model_and_quality_refusals(mode):
    p=payload()
    if mode=='mutation':p['after']['samples'][0]=.1
    if mode=='future':p['after']['metadata']['availableAt']='2026-10-18T10:00:00Z';rebind(p,'after')
    if mode=='sensor':p['after']['metadata']['sensor']='other';rebind(p,'after')
    if mode=='dimension':p['after']['metadata']['width']=3;rebind(p,'after')
    if mode=='nonfinite':p['after']['samples'][0]=True;rebind(p,'after')
    if mode=='quality':p['after']['cloud'][0]=1;rebind(p,'after')
    if mode=='missing':p['after']['samples'][0]=None;rebind(p,'after')
    if mode=='range':p['after']['samples'][0]=2;rebind(p,'after')
    if mode=='transform':
        for name in ('before','after'):p[name]['metadata']['transform']=[0,0,0,0,0,0];rebind(p,name)
    if mode=='model':p['model']['configuration']['threshold']=.1
    with pytest.raises(ValueError):difference_candidates(p)

def test_registered_cpu_ncp_change_and_no_compute_reopen():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording,execute,reopen
    p=payload();registry=bind_ncp();run=domain_recording(p,['fixture:prepared-bundle'],mode='synthetic-main')
    execution,result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.imagery.absolute-difference.v1',p)
    assert execution['status']=='completed'
    assert result['data']['nativeOutput']['candidatePixels']==2
    assert reopen(execution,result)['result_id']==result['result_id']

def test_maximum_baseline_fits_the_actual_sealed_pipeline_envelope():
    import json
    from wls.pipeline_worker import invoke
    p=payload()
    for name in ('before','after'):
        image=p[name];image['metadata'].update(width=64,height=64)
        image['samples']=[.12345678901234567 if name=='before' else .9876543210987654]*4096
        image['valid']=[True]*4096;image['cloud']=[False]*4096;rebind(p,name)
    result=invoke({'action':'analyze','operation':'wls.imagery.absolute-difference.v1','inputRefs':['fixture:maximum-prepared-bundle'],'payload':p})
    assert result['execution']['status']=='completed'
    assert len(json.dumps(result,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode())<=1048576
    for name in ('before','after'):p[name]['metadata'].update(width=65,height=65);rebind(p,name)
    with pytest.raises(ValueError,match='pixel-or-band'):difference_candidates(p)
