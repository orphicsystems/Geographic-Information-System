from pathlib import Path
import hashlib
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'python'))
from wls.runtime import bind_ncp
from wls.ncp import domain_recording,execute,reopen

def test_native_rust_spatial_occurrence_keeps_exact_native_bytes_and_refusal():
    registry=bind_ncp()
    payload={'crs':'EPSG:4326','verticalDatum':None,'inputRef':'fixture:retained-geometry','payload':{'from':[179,0],'to':[-179,0]}}
    run=domain_recording(payload,['fixture:retained-geometry'],mode='synthetic-main')
    selection={'revision':0,'channel':'event','interval_s':[0,1]}
    execution,result=execute(registry,run,selection,'wls.geo.distance.v1',payload)
    assert execution['status']=='completed',execution
    native=result['data']['nativeOutput']
    assert 222389<native['nativeResult']['result']['distanceM']<222392
    assert native['nativeOutputDigest']=='sha256:'+hashlib.sha256(bytes.fromhex(native['nativeOutputBytesHex'])).hexdigest()
    assert reopen(execution,result)['result_id']==result['result_id']
    payload['verticalDatum']='NAVD88'
    run=domain_recording(payload,['fixture:retained-geometry'],mode='synthetic-main')
    refused,no_result=execute(registry,run,selection,'wls.geo.distance.v1',payload)
    assert refused['status']=='refused' and no_result is None
    assert refused['execution_id']!=execution['execution_id']

def test_native_cog_window_is_registered_without_full_resolution_claim():
    registry=bind_ncp();raw=(ROOT/'fixtures/geospatial/tiled-cog.tif').read_bytes()
    p={'crs':'EPSG:4326','verticalDatum':None,'inputRef':'fixture:synthetic-cog','payload':{'bytesHex':raw.hex(),'level':0,'window':[0,0,2,2]}}
    run=domain_recording(p,['fixture:synthetic-cog'],mode='synthetic-main')
    e,r=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.geo.read-raster-window.v1',p)
    assert e['status']=='completed',e
    output=r['data']['nativeOutput']['nativeResult']['result']
    assert output['bands'][0]==[0,1,1,2] and output['sourceDigest']=='sha256:'+hashlib.sha256(raw).hexdigest()
    assert output['overviewLevel']==0 and output['decodedTileIndices']==[0]
