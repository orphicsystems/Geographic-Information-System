"""Strict D1 wire reader. Parsing is not authorization or feature activation."""
import json
from pathlib import Path
from datetime import datetime
from jsonschema import Draft202012Validator
from .codec import native_loads
ROOT=Path(__file__).resolve().parents[2]/'contracts/retrieval'
SCHEMAS={k:Draft202012Validator(json.loads((ROOT/('wls.retrieval-'+k+'.v1.json')).read_text())) for k in ('request','result')}
def bounds(value,key=''):
    if type(value) is str:
        limit=4096 if key=='text' else 2048 if key in ('continuation_token','next_token') else 512 if key=='message' else 256
        if len(value.encode('utf-8'))>limit:raise ValueError('retrieval-string-budget')
    elif type(value) is list:
        for x in value:bounds(x,key)
    elif type(value) is dict:
        for k,x in value.items():bounds(x,k)
def clock(t):
    if len(t)!=20 or not t.endswith('Z') or datetime.fromisoformat(t.replace('Z','+00:00')).isoformat(timespec='seconds').replace('+00:00','Z')!=t:raise ValueError('retrieval-time-profile')
def request(raw):
    v=native_loads(raw);SCHEMAS['request'].validate(v);bounds(v)
    clock(v['temporal_scope']['system_cutoff'])
    if 'effective_at' in v['temporal_scope']:clock(v['temporal_scope']['effective_at'])
    for key in ('entity_refs','relation_type_refs','analytical_operation_refs'):
        if len(set(v[key]))!=len(v[key]):raise ValueError('duplicate-request-reference')
    if v['intent']['type']=='typed_plan':
        seen=set()
        for n in v['intent']['nodes']:
            if n['node_id'] in seen or any(r not in seen for r in n['input_refs']):raise ValueError('retrieval-ast-order')
            seen.add(n['node_id'])
        if any(n['kind']=='Semantic' for n in v['intent']['nodes']) and 'model_profile_ref' not in v:raise ValueError('model-profile-required')
    return v

def result(raw):
    v=native_loads(raw);SCHEMAS['result'].validate(v);bounds(v)
    if any(b['requirement']=='required' and b['operation_status']!='complete' for b in v['branch_results']) and (v['operation_status']=='complete' or v['answer_disposition']=='complete'):raise ValueError('required-branch-incomplete')
    if len({v['request_id'],v['result_id'],v['attempt_id']})!=3:raise ValueError('retrieval-identity-collision')
    if v['operation_status']=='cancelled' and v['coverage']['state']=='complete':raise ValueError('cancelled-coverage')
    if v['operation_status']=='complete' and v['coverage']['state']!='complete':raise ValueError('required-coverage-incomplete')
    if v['outputs'] and not all(k in v for k in ('semantic_snapshot_ref','build_manifest_ref','current_access_attestation_ref','exposure_manifest_ref')):raise ValueError('delivery-binding-required')
    if v['answer_disposition']=='complete' and v['operation_status']!='complete':raise ValueError('answer-status-binding')
    if v['page']['terminal']==('next_token' in v['page']):raise ValueError('retrieval-page-binding')
    return v
