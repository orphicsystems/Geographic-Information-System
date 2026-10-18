from pathlib import Path
import sys
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.imagery import *
def test_imagery_missing_models_is_a_blocker_not_a_fake_detection():
 r=geoai_activation(None);assert not r['executed'] and r['device']=='disabled'
def test_independent_iou_and_mask_exclusions():
 r=evaluate_masks([True,True,False,True],[True,False,True,False],[True,True,True,False],
 prediction_ref='prediction:1',label_ref='label:1',train_groups=['site:a'],evaluation_groups=['site:b'])
 assert (r['tp'],r['fp'],r['fn'],r['excludedPixels'])==(1,1,1,1)
 assert r['iou']==pytest.approx(1/3) and r['precision']==.5 and r['recall']==.5
 with pytest.raises(ValueError,match='leakage'):
  evaluate_masks([True],[True],[True],prediction_ref='p',label_ref='l',train_groups=['site:a'],evaluation_groups=['site:a'])
def test_processing_sensor_mask_and_model_vintage_refuse():
 img={'id':'image:a','availableAt':'2026-10-18T08:00:00Z','acquiredAt':'2026-10-17T08:00:00Z',
 'digest':'sha256:'+'a'*64,'licenseReviewRef':'license:1','crs':'EPSG:4326','transform':[0,1,0,0,0,-1],
 'resolution':'1 degree','sensor':'fixture','bands':['red'],'processingBaseline':'1','maskPolicy':'fixture:mask',
 'width':2,'height':2,'cloudMaskRef':'mask:cloud','validPixelMaskRef':'mask:valid'}
 after={**img,'id':'image:b','acquiredAt':'2026-10-18T07:00:00Z'}
 model={'id':'model:a','availableAt':'2026-10-18T08:00:00Z','digest':'sha256:'+'b'*64,'licenseReviewRef':'license:model','device':'cpu','offlineBundleRef':'bundle:1'}
 assert comparability(img,after,model,'2026-10-18T09:00:00Z')['status']=='eligible-for-candidate-processing'
 after['processingBaseline']='2';model['availableAt']='2026-10-18T10:00:00Z'
 r=comparability(img,after,model,'2026-10-18T09:00:00Z')
 assert 'comparability:processingBaseline' in r['reasons'] and 'model:unavailable-at-cutoff' in r['reasons']
