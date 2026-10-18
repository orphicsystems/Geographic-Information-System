from pathlib import Path
import json,sys
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.evidence import verify_packet
@pytest.mark.parametrize('product',['materials','corridor','procurement'])
def test_retained_offline_dossier_reopens_without_worker_execution(product):
 packet=json.loads((ROOT/'fixtures/offline-dossiers'/f'{product}.json').read_text())
 assert verify_packet(packet)['execution']=='not-performed'
 inv=packet['investigation'];assert inv['dataMode']=='synthetic-main' and inv['canonicalAdmission'] is False
 result=inv['result']['data']['nativeOutput']
 if product=='materials':assert result['observedTotal']=='90' and result['hhi']=='5/9' and result['unresolved']
 if product=='corridor':assert result['applicableRefs']==['fixture-row:401-restriction']
 if product=='procurement':assert len(result['opportunities'])==1 and len(result['opportunities'][0]['diff'])==3
