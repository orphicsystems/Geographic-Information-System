"""Document availability is explicit and never changes legacy assertion semantics."""
from pathlib import Path
import sys,json,hashlib
from copy import deepcopy
import pytest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'python'))
from wls.scientific import LedgerResolver,RetainedDocumentResolver

def document():
    raw=b'{"value":-0.0}'
    return {'bytes':raw,'row':{'recordId':'fixture:document','predicate':'wls:scientific-artifact','data':{'candidate':{'recordId':'fixture:document','rightsDecision':'PERMITTED','knownAt':'2026-10-19T10:00:00Z','provenance':{'artifactDigest':'sha256:'+hashlib.sha256(raw).hexdigest(),'capturedAt':'2026-10-19T09:00:00Z'},'assertion':{'metadata':{'inputRefs':['fixture:dependency'],'servingState':'withdrawn','transformLineage':[{'correctionId':'fixture:prior'}]}}},'ruling':{'outcome':'ADMITTED_WITH_CONDITIONS','ruledAt':'2026-10-19T11:00:00Z'}}}}

def test_document_availability_uses_both_native_clocks_without_backdating():
    x=document();old=LedgerResolver(lambda _:x).resolve('fixture:document');assert old['availableAt'] is None
    r=RetainedDocumentResolver(lambda _:x).resolve('fixture:document')
    assert r['availableAt']=='2026-10-19T11:00:00+00:00' and r['servingState']=='withdrawn'
    assert r['dependencyRefs']==['fixture:dependency'] and r['nativeBytesHex']==x['bytes'].hex()
    assert r['transformLineage']==[{'correctionId':'fixture:prior'}]
    assert x==document()

@pytest.mark.parametrize('mutation',['wrong-kind','receipt-after-knowledge','receipt-after-admission','changed-bytes'])
def test_document_profile_refuses_invalid_scope_and_clocks(mutation):
    x=document();c=x['row']['data']['candidate']
    if mutation=='wrong-kind':x['row']['predicate']='wls:unrelated'
    elif mutation=='receipt-after-knowledge':c['knownAt']='2026-10-19T08:00:00Z'
    elif mutation=='receipt-after-admission':x['row']['data']['ruling']['ruledAt']='2026-10-19T08:00:00Z'
    else:x['bytes']=b'{"value":99}'
    with pytest.raises(ValueError):RetainedDocumentResolver(lambda _:x).resolve('fixture:document')
