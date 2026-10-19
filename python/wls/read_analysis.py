"""Bounded NCP arithmetic/time predicates over independently resolved records.

Exact values use explicit rational strings and an identical retained quantity
basis. These are reported quantities, not calibrated measurements. Time joins use
declared half-open UTC intervals; unknown is never an open-ended interval.
"""
from datetime import datetime
from fractions import Fraction
import re

def fields(value, expected):
    if type(value) is not dict or set(value)!=set(expected):raise ValueError('read-analysis-fields')

def identifier(value):
    if type(value) is not str or not value or len(value.encode())>256 or '\0' in value:raise ValueError('read-analysis-id')
    return value

def records(payload):
    fields(payload,('schema','records','parameters','coverage'))
    if payload['schema']!='wls.read-analysis-input.v1' or payload['coverage'] not in ('complete','partial'):raise ValueError('read-analysis-profile')
    rs=payload['records']
    if type(rs) is not list or len(rs)>100:raise ValueError('read-analysis-record-budget')
    seen=set()
    for r in rs:
        fields(r,('record','quantity','interval'));fields(r['record'],('id','revision'))
        identity=identifier(r['record']['id']);identifier(r['record']['revision'])
        if identity in seen:raise ValueError('read-analysis-duplicate-id')
        seen.add(identity)
    return sorted(rs,key=lambda r:(r['record']['id'],r['record']['revision']))

def rational(value):
    if type(value) is not str or len(value)>256 or re.fullmatch(r'0|-?[1-9][0-9]*',value) is None:raise ValueError('read-analysis-exact-number')
    return int(value)

def aggregate(payload):
    rs=records(payload);p=payload['parameters']
    if payload['coverage']!='complete':raise ValueError('read-analysis-complete-coverage-required')
    if type(p) is not dict or p.get('method') not in ('count-records','sum'):raise ValueError('read-analysis-aggregate-method')
    out={'schema':'wls.read-aggregate-result.v1','coverage':'complete','method':p['method'],'input_record_refs':[r['record'] for r in rs],'record_refs':[r['record'] for r in rs],
         'scope':'Exact total of the explicitly bound complete input set only; no global coverage or uncertainty assertion.'}
    if p['method']=='count-records':
        fields(p,('method',));out['count']=len(rs);return out
    fields(p,('method','basis_ref'));basis=identifier(p['basis_ref'])
    if not rs:raise ValueError('read-analysis-empty-quantity-scope')
    total=Fraction()
    for r in rs:
        q=r['quantity'];fields(q,('numerator','denominator','basis_ref'))
        if q['basis_ref']!=basis:raise ValueError('read-analysis-quantity-basis-mismatch')
        n,d=rational(q['numerator']),rational(q['denominator'])
        if d<=0:raise ValueError('read-analysis-denominator')
        total+=Fraction(n,d)
        if max(total.numerator.bit_length(),total.denominator.bit_length())>2048:raise ValueError('read-analysis-arithmetic-budget')
    out['value']={'numerator':str(total.numerator),'denominator':str(total.denominator),'basis_ref':basis}
    return out

def clock(value):
    if type(value) is not str or re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z',value) is None:raise ValueError('read-analysis-time')
    try:return datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError:raise ValueError('read-analysis-time') from None

def interval(r):
    i=r['interval']
    if i is None:return None
    fields(i,('start','end','end_kind'));a=clock(i['start']);b=None
    if i['end'] is None:
        if i['end_kind']!='declared-open':raise ValueError('read-analysis-unknown-end')
    else:
        if i['end_kind']!='declared':raise ValueError('read-analysis-end-kind')
        b=clock(i['end'])
        if b<=a:raise ValueError('read-analysis-empty-interval')
    return a,b

def temporal_join(payload):
    rs=records(payload);by_id={r['record']['id']:r for r in rs};p=payload['parameters']
    fields(p,('predicate','left_refs','right_refs'))
    if p['predicate']!='overlaps-half-open':raise ValueError('read-analysis-temporal-predicate')
    for side in ('left_refs','right_refs'):
        ids=p[side]
        if type(ids) is not list or len(ids)>32 or len(set(ids))!=len(ids) or any(identifier(i) not in by_id for i in ids):raise ValueError('read-analysis-temporal-side')
    if set(p['left_refs'])|set(p['right_refs'])!=set(by_id):raise ValueError('read-analysis-temporal-membership')
    intervals={r['record']['id']:interval(r) for r in rs};unknown=[r['record'] for r in rs if intervals[r['record']['id']] is None]
    pairs=[];matched=set()
    for left in sorted(p['left_refs']):
        for right in sorted(p['right_refs']):
            a,b=intervals[left],intervals[right]
            if a is None or b is None:continue
            if (a[1] is None or b[0]<a[1]) and (b[1] is None or a[0]<b[1]):
                pairs.append({'left':by_id[left]['record'],'right':by_id[right]['record']});matched.update((left,right))
    if len(pairs)>256:raise ValueError('read-analysis-pair-budget')
    return {'schema':'wls.read-temporal-result.v1','coverage':'partial' if unknown or payload['coverage']=='partial' else 'complete','predicate':p['predicate'],
            'input_record_refs':[r['record'] for r in rs],'record_refs':[r['record'] for r in rs if r['record']['id'] in matched],'pairs':pairs,'unknown_refs':unknown,
            'scope':'Declared simultaneous interval overlap; not chronological reachability, causality or source-known time.'}
