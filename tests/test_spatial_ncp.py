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

def test_route_region_and_region_intersections_are_native_bounded_occurrences():
    registry=bind_ncp()
    region={'type':'Polygon','coordinates':[[[179,-1],[-179,-1],[-179,1],[179,1],[179,-1]]]}
    model={'geometryModel':'wls:lonlat-linear-e7.v1','units':'degree','boundary':'inclusive','longitudeWrap':'shortest-about-region-origin'}
    payload={'crs':'EPSG:4326','verticalDatum':None,'inputRef':'fixture:retained-route-region','payload':dict(model,route={'type':'LineString','coordinates':[[178,0],[-178,0]]},region=region)}
    run=domain_recording(payload,[payload['inputRef']],mode='synthetic-main')
    e,r=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.geo.route-region-intersection.v1',payload)
    assert e['status']=='completed',e
    out=r['data']['nativeOutput']['nativeResult']['result']
    assert out['intersects'] and out['transformation'] is None and out['coordinateGridDegrees']==1e-7
    assert reopen(e,r)['record_digest']==r['record_digest']
    payload['payload']=dict(model,leftRegion=region,rightRegion=region)
    run=domain_recording(payload,[payload['inputRef']],mode='synthetic-main')
    e2,r2=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.geo.region-intersection.v1',payload)
    assert e2['status']=='completed' and r2['data']['nativeOutput']['nativeResult']['result']['intersects']
    payload['payload']['units']='metre'
    run=domain_recording(payload,[payload['inputRef']],mode='synthetic-main')
    refused,no_result=execute(registry,run,{'revision':0,'channel':'event','interval_s':[0,1]},'wls.geo.region-intersection.v1',payload)
    assert refused['status']=='refused' and no_result is None
    assert refused['execution_id']!=e2['execution_id']


def test_geometry_wire_rejects_duplicate_keys_before_serde_can_discard_them():
    import subprocess
    p=subprocess.run([ROOT/'target/debug/wls-geospatial-worker'],input=b'{"operation":"wls.geo.distance.v1","operation":"wls.geo.distance.v1","crs":"EPSG:4326","verticalDatum":null,"inputRef":"fixture:x","payload":{"from":[0,0],"to":[1,1]}}',capture_output=True)
    assert p.returncode==2 and b'duplicate_key' in p.stderr
