"""Offline qualification scoring of declared receipts; not an evidence authority.

No retrieval, inference, acquisition, admission or NCP execution happens here.
Judgment references and grouping labels need independent owner qualification.
Scores cannot enable a model/branch or accept a release.
"""
from collections import Counter
from decimal import Decimal, localcontext
import math
import random
import re
from .codec import digest
from .read_analysis import fields,identifier,clock

SPLITS=('development','validation','held-out')
CATEGORIES=('identifier','multi-hop','temporal','scope-negation','insufficiency')
GROUPS=('source-family','entity','time','near-duplicate')
CHECKS=('citation_correctness','scope_negation','answer_correctness','completeness_disclosure')
BASELINES=('B0','B1','B2','B3')
STATUSES=('complete','partial','cancelled','failed','refused','unavailable')

def reference(ref):
    fields(ref,('id','revision'));return identifier(ref['id']),identifier(ref['revision'])

def references(values,limit):
    if type(values) is not list or len(values)>limit:raise ValueError('benchmark-reference-budget')
    keys=[reference(v) for v in values]
    if len(set(keys))!=len(keys):raise ValueError('benchmark-duplicate-reference')
    return set(keys)

def strings(values,limit,*,nonempty=True):
    if type(values) is not list or len(values)>limit or nonempty and not values:raise ValueError('benchmark-list')
    if len(set(identifier(x) for x in values))!=len(values):raise ValueError('benchmark-duplicate-id')

def number(value,*,integer=False):
    if value is None:return
    if type(value) not in (int,float) or not math.isfinite(value) or value<0 or integer and (int(value)!=value or value>2**53-1):raise ValueError('benchmark-measurement')

def commitment(value):
    if type(value) is not str or re.fullmatch(r'sha256:[0-9a-f]{64}',value) is None:raise ValueError('benchmark-digest')

def dataset_cases(dataset):
    fields(dataset,('schema','provenance','frozen_configuration_ref','requested_baselines','cost_unit','cases'))
    if dataset['schema']!='wls.retrieval-benchmark-set.v1' or dataset['provenance'] not in ('synthetic-contract','owner-adjudicated'):raise ValueError('benchmark-dataset-schema')
    identifier(dataset['frozen_configuration_ref']);identifier(dataset['cost_unit']);strings(dataset['requested_baselines'],4)
    if any(b not in BASELINES for b in dataset['requested_baselines']) or not {'B0','B1','B2'}<=set(dataset['requested_baselines']):raise ValueError('benchmark-baselines')
    cases=dataset['cases']
    if type(cases) is not list or len(cases)!=120:raise ValueError('benchmark-requires-120-cases')
    by_id={};group_splits={};balance=Counter()
    for case in cases:
        fields(case,('case_id','split','category','group_refs','cutoff','record_pool','allowed_refs','relevant_refs','mandatory_refs','expected_disposition','judgment_refs','input_manifest_digest','request_digests','budget_profile_ref'))
        name=identifier(case['case_id']);split=case['split'];category=case['category']
        if name in by_id or split not in SPLITS or category not in CATEGORIES or case['expected_disposition'] not in ('complete','insufficient_evidence'):raise ValueError('benchmark-case')
        if category=='insufficiency' and case['expected_disposition']!='insufficient_evidence':raise ValueError('benchmark-insufficiency-case')
        fields(case['group_refs'],GROUPS)
        for kind,group in case['group_refs'].items():
            key=(kind,identifier(group))
            if key in group_splits and group_splits[key]!=split:raise ValueError('benchmark-cross-split-leakage')
            group_splits[key]=split
        cutoff=clock(case['cutoff']);pool={};pool_ids=set()
        if type(case['record_pool']) is not list or len(case['record_pool'])>64:raise ValueError('benchmark-record-pool')
        for record in case['record_pool']:
            fields(record,('ref','received_at','available_at','admitted_at'));ref=reference(record['ref'])
            if ref[0] in pool_ids:raise ValueError('benchmark-conflicting-record')
            pool_ids.add(ref[0]);times=[None if record[k] is None else clock(record[k]) for k in ('received_at','available_at','admitted_at')]
            known=[t for t in times if t is not None]
            if known!=sorted(known):raise ValueError('benchmark-clock-order')
            pool[ref]={'eligible':all(t is not None for t in times) and times[-1]<=cutoff,'future':any(t is not None and t>cutoff for t in times)}
        allowed=references(case['allowed_refs'],64);relevant=references(case['relevant_refs'],64);mandatory=references(case['mandatory_refs'],64)
        if any(ref not in pool or not pool[ref]['eligible'] for ref in allowed) or not relevant<=allowed or not mandatory<=relevant:raise ValueError('benchmark-gold-eligibility')
        strings(case['judgment_refs'],16);commitment(case['input_manifest_digest']);identifier(case['budget_profile_ref'])
        fields(case['request_digests'],dataset['requested_baselines'])
        for value in case['request_digests'].values():commitment(value)
        by_id[name]={'raw':case,'pool':pool,'allowed':allowed,'relevant':relevant,'mandatory':mandatory};balance[(split,category)]+=1
    if any(balance[(split,category)]!=8 for split in SPLITS for category in CATEGORIES):raise ValueError('benchmark-requires-balanced-40-per-split')
    return by_id

def clusters(rows):
    """Connected grouping, not an assertion of physical/source independence."""
    parents=list(range(len(rows)));seen={}
    def root(i):
        while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
        return i
    for i,(case,_) in enumerate(rows):
        for kind,value in case['raw']['group_refs'].items():
            key=(kind,value)
            if key in seen:parents[root(i)]=root(seen[key])
            else:seen[key]=i
    grouped={}
    for i in range(len(rows)):grouped.setdefault(root(i),[]).append(i)
    return list(grouped.values())

def ratio(rows,grouped,measure):
    values=[measure(case,run) for case,run in rows];num=sum(v[0] for v in values);den=sum(v[1] for v in values)
    interval=None
    if den and len(grouped)>=2:
        totals=[(sum(values[i][0] for i in g),sum(values[i][1] for i in g)) for g in grouped];rng=random.Random(0);samples=[]
        for _ in range(256):
            draws=[totals[rng.randrange(len(totals))] for _ in totals];a=sum(x[0] for x in draws);b=sum(x[1] for x in draws)
            if b:samples.append(a/b)
        if len(samples)>=244:
            samples.sort();interval={'lower':samples[math.floor(.025*(len(samples)-1))],'upper':samples[math.ceil(.975*(len(samples)-1))],'nominal_coverage':.95,'replicates':256,'valid_replicates':len(samples),'method':'declared-group-percentile-bootstrap-seed-0.v1'}
    return {'numerator':num,'denominator':den,'value':num/den if den else None,'interval':interval}

def statistics(rows,cost_unit):
    grouped=clusters(rows);metrics={'cases':len(rows),'declared_clusters':len(grouped)}
    metrics['recall_at20']=ratio(rows,grouped,lambda c,r:(len(c['relevant']&r['candidate_set']),len(c['relevant'])))
    metrics['precision_at20']=ratio(rows,grouped,lambda c,r:(len(c['relevant']&r['candidate_set']),len(r['candidate_set'])))
    metrics['mandatory_coverage']=ratio(rows,grouped,lambda c,r:(int(c['mandatory']<=r['candidate_set']) if c['mandatory'] else 0,int(bool(c['mandatory']))))
    metrics['correct_abstention']=ratio(rows,grouped,lambda c,r:(int(r['answer_disposition']=='insufficient_evidence' and r['operation_status']=='complete') if c['raw']['expected_disposition']=='insufficient_evidence' else 0,int(c['raw']['expected_disposition']=='insufficient_evidence')))
    metrics['abstention_rate']=ratio(rows,grouped,lambda c,r:(int(r['answer_disposition']=='insufficient_evidence'),1))
    for name in CHECKS:
        value=ratio(rows,grouped,lambda c,r:(int(r['checks'][name]=='pass'),int(r['checks'][name]!='unreviewed')))
        value['unreviewed']=sum(r['checks'][name]=='unreviewed' for _,r in rows);metrics[name]=value
    latency=sorted(r['latency_ms'] for _,r in rows if r['latency_ms'] is not None)
    metrics['latency_ms']={'measured':len(latency),'total':len(rows),'p50':latency[math.ceil(.5*len(latency))-1] if latency else None,'p95':latency[math.ceil(.95*len(latency))-1] if latency else None}
    memory=[r['peak_memory_bytes'] for _,r in rows if r['peak_memory_bytes'] is not None]
    metrics['peak_memory_bytes']={'measured':len(memory),'total':len(rows),'maximum':max(memory) if memory else None}
    cost=[Decimal(r['cost_decimal']) for _,r in rows if r['cost_decimal'] is not None]
    with localcontext() as context:
        context.prec=256;total=str(sum(cost,Decimal(0))) if cost else None
    metrics['cost']={'unit':cost_unit,'measured':len(cost),'total':len(rows),'sum_decimal':total}
    metrics['status_counts']=dict(sorted(Counter(r['operation_status'] for _,r in rows).items()))
    return metrics

def evaluate(dataset,results):
    by_id=dataset_cases(dataset);fields(results,('schema','dataset_digest','frozen_configuration_ref','runs'))
    if results['schema']!='wls.retrieval-benchmark-results.v1' or results['dataset_digest']!=digest(dataset) or results['frozen_configuration_ref']!=dataset['frozen_configuration_ref']:raise ValueError('benchmark-input-binding')
    runs=results['runs']
    if type(runs) is not list or not runs or len(runs)>480:raise ValueError('benchmark-run-budget')
    families={};forbidden=future=model_forbidden=0
    for original in runs:
        fields(original,('case_id','baseline','request_digest','input_manifest_digest','budget_profile_ref','candidates','citations','model_exposed','delivered','operation_status','answer_disposition','checks','latency_ms','peak_memory_bytes','cost_decimal','evidence_refs'))
        run=dict(original);name=identifier(run['case_id']);baseline=run['baseline'];case=by_id.get(name)
        if case is None or baseline not in dataset['requested_baselines']:raise ValueError('benchmark-run-scope')
        family=families.setdefault(baseline,{})
        if name in family:raise ValueError('benchmark-duplicate-run')
        raw=case['raw']
        if run['request_digest']!=raw['request_digests'][baseline] or run['input_manifest_digest']!=raw['input_manifest_digest'] or run['budget_profile_ref']!=raw['budget_profile_ref']:raise ValueError('benchmark-unmatched-inputs-or-budgets')
        sets={key:references(run[key],20 if key!='delivered' else 128) for key in ('candidates','citations','model_exposed','delivered')}
        if run['operation_status'] not in STATUSES or run['answer_disposition'] not in (*STATUSES,'insufficient_evidence') or run['answer_disposition']=='complete' and run['operation_status']!='complete':raise ValueError('benchmark-result-status')
        fields(run['checks'],CHECKS)
        if any(value not in ('pass','fail','unreviewed') for value in run['checks'].values()):raise ValueError('benchmark-review-outcome')
        number(run['latency_ms']);number(run['peak_memory_bytes'],integer=True)
        if run['cost_decimal'] is not None and (type(run['cost_decimal']) is not str or re.fullmatch(r'(?:0|[1-9][0-9]{0,127})(?:\.[0-9]{1,12})?',run['cost_decimal']) is None):raise ValueError('benchmark-cost')
        strings(run['evidence_refs'],16)
        exposed=set().union(*sets.values());bad=exposed-case['allowed'];forbidden+=len(bad);future+=sum(case['pool'].get(ref,{}).get('future',False) for ref in exposed);model_forbidden+=len(sets['model_exposed']-case['allowed'])
        run['candidate_set']=sets['candidates'];family[name]=run
    if any(set(family)!=set(by_id) for family in families.values()):raise ValueError('benchmark-incomplete-baseline')
    metrics={}
    for baseline,family in sorted(families.items()):
        metrics[baseline]={split:statistics([(by_id[name],family[name]) for name in sorted(by_id) if by_id[name]['raw']['split']==split],dataset['cost_unit']) for split in SPLITS}
    body={'schema':'wls.retrieval-benchmark-report.v1','dataset_digest':digest(dataset),'results_digest':digest(results),'frozen_configuration_ref':dataset['frozen_configuration_ref'],'dataset_provenance':dataset['provenance'],
          'adjudication':'not-independently-verified','missing_baselines':sorted(set(dataset['requested_baselines'])-set(families)),'baselines':metrics,
          'fixture_safety':{'forbidden_exposures':forbidden,'future_exposures':future,'forbidden_model_exposures':model_forbidden,'pass':not(forbidden or future or model_forbidden)},
          'safety_scope':'Supplied receipts against declared case allowlists and clocks only; not a current ACL audit.','release_accepted':False,'branch_activation':'not-authorized-by-offline-scores',
          'limitations':['References, reviews and grouping labels are caller-declared inputs, not independent source/adjudication verification.','Bootstrap intervals are conditional on declared clusters; group IDs alone do not establish source independence.','No missing human judgment, timing, memory or cost is converted into a pass or zero. No retrieval or model execution occurs.']}
    return {**body,'report_digest':digest(body)}
