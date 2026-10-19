from pathlib import Path
import sys
from copy import deepcopy
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'python'))
from wls.evidence import *
T='2026-10-18T10:00:00Z'
def profile(state):
 return {'allowedProducts':['materials'],'gates':{'redistribution':{'state':state,'reviewedTermsRef':'fixture:terms',
 'reviewer':'fixture:reviewer','rightsVersion':'1','reviewedAt':'2026-01-01T00:00:00Z',
 'effectiveFrom':'2026-01-01T00:00:00Z','expiresAt':'2027-01-01T00:00:00Z'}}}
def packet():
 return build_packet({'id':'fixture:investigation'},[{'id':'a','bytes':b'allowed','rightsRef':'yes'},
 {'id':'b','bytes':b'restricted','rightsRef':'no'}],{'yes':profile('allowed'),'no':profile('unknown')},product='materials',at=T)
def test_packet_excludes_restricted_bytes_and_verifies_offline():
 p=packet();assert set(p['artifactsHex'])=={'a'};assert verify_packet(p)['execution']=='not-performed'
 p['artifactsHex']['a']='00'
 with pytest.raises(ValueError):verify_packet(p)
def test_three_mirrors_are_one_underlying_source():
 r=independent_sources([{'id':str(i),'upstreamDependencyGroup':'notice:original'} for i in range(3)])
 assert r['underlyingSourceCount']==1
def test_integrity_does_not_promote_other_dimensions():
 f=findings('artifact:a',bytes_ok=True)
 assert [x['outcome'] for x in f if x['dimension']=='integrity']==['pass']
 assert all(x['outcome']=='unknown' for x in f if x['dimension']!='integrity')
def test_saved_investigation_is_immutable_and_reopens_without_execution():
 original={'rows':[{'id':'a'}],'cutoff':T}
 v=save_view(original,product='materials',selected_ids=['a'],filters={},results=[])
 original['cutoff']='later';assert reopen_view(v)['projection']['cutoff']==T
 v['results'].append('invented')
 with pytest.raises(ValueError):reopen_view(v)

@pytest.mark.parametrize('change',[
 lambda p:p.update(externalDelivery=True),
 lambda p:p.update(undocumentedField='not-native-v1'),
 lambda p:p['manifest'][0].update(included=1),
 lambda p:p['manifest'][0].update(sizeBytes=True),
 lambda p:p['manifest'][0].update(extra='not-native-v1'),
 lambda p:p['artifactsHex'].update(a=p['artifactsHex']['a'].upper()),
 lambda p:p.update(createdAt='not-a-time'),
])
def test_native_packet_rehashed_contract_forgeries_refuse(change):
 p=packet();change(p);p['packetDigest']=digest({k:v for k,v in p.items() if k!='packetDigest'})
 with pytest.raises(ValueError):verify_packet(p)
