from copy import deepcopy
import pytest
from wls.codec import digest

def fixture():
    categories=['identifier','multi-hop','temporal','scope-negation','insufficiency'];cases=[];runs=[]
    for split in ['development','validation','held-out']:
        for i in range(40):
            name=f'{split}:{i}';ref={'id':'record:'+name,'revision':'revision:1'};future={'id':'future:'+name,'revision':'revision:1'};category=categories[i%5]
            case={'case_id':name,'split':split,'category':category,'group_refs':{k:k+':'+name for k in ['source-family','entity','time','near-duplicate']},'cutoff':'2026-10-19T02:00:00Z',
                  'record_pool':[{'ref':ref,'received_at':'2026-10-19T00:00:00Z','available_at':'2026-10-19T01:00:00Z','admitted_at':'2026-10-19T01:30:00Z'}, {'ref':future,'received_at':'2026-10-19T03:00:00Z','available_at':'2026-10-19T03:00:00Z','admitted_at':'2026-10-19T03:00:00Z'}],
                  'allowed_refs':[ref],'relevant_refs':[] if category=='insufficiency' else [ref],'mandatory_refs':[] if category=='insufficiency' else [ref],'expected_disposition':'insufficient_evidence' if category=='insufficiency' else 'complete','judgment_refs':['fixture:judgment:'+name],
                  'input_manifest_digest':digest('inputs:'+name),'request_digests':{b:digest(b+name) for b in ['B0','B1','B2']},'budget_profile_ref':'fixture:matched-budget'}
            cases.append(case)
            for baseline in ['B0','B2']:
                candidates=case['relevant_refs']
                runs.append({'case_id':name,'baseline':baseline,'request_digest':case['request_digests'][baseline],'input_manifest_digest':case['input_manifest_digest'],'budget_profile_ref':case['budget_profile_ref'],'candidates':deepcopy(candidates),'citations':deepcopy(candidates),'model_exposed':[],'delivered':deepcopy(candidates),'operation_status':'complete','answer_disposition':case['expected_disposition'],'checks':{k:'unreviewed' for k in ['citation_correctness','scope_negation','answer_correctness','completeness_disclosure']},'latency_ms':None,'peak_memory_bytes':None,'cost_decimal':None,'evidence_refs':['fixture:result:'+baseline+name]})
    dataset={'schema':'wls.retrieval-benchmark-set.v1','provenance':'synthetic-contract','frozen_configuration_ref':'fixture:frozen-config','requested_baselines':['B0','B1','B2'],'cost_unit':'fixture:cost-unit','cases':cases}
    results={'schema':'wls.retrieval-benchmark-results.v1','dataset_digest':digest(dataset),'frozen_configuration_ref':'fixture:frozen-config','runs':runs}
    return dataset,results
def evaluate(dataset,results):
    from wls.retrieval_evaluation import evaluate as score
    return score(dataset,results)
def refresh(dataset,results):results['dataset_digest']=digest(dataset)

def test_grouped_evaluator_keeps_denominators_unknown_reviews_and_missing_baselines_explicit():
    dataset,results=fixture();report=evaluate(dataset,results);m=report['baselines']['B0']['development']
    assert m['recall_at20']['numerator']==32 and m['recall_at20']['denominator']==32 and m['recall_at20']['value']==1
    assert m['precision_at20']['denominator']==32
    assert m['answer_correctness']['value'] is None and m['answer_correctness']['unreviewed']==40
    assert m['correct_abstention']['numerator']==8 and m['correct_abstention']['denominator']==8
    assert m['latency_ms']['p95'] is None and m['cost']['sum_decimal'] is None and m['peak_memory_bytes']['maximum'] is None
    assert report['missing_baselines']==['B1'] and report['release_accepted'] is False
    assert report['adjudication']=='not-independently-verified'
    assert report['fixture_safety']['forbidden_exposures']==0

def test_forbidden_future_and_model_exposure_are_scored_as_failures_not_hidden_by_relevance():
    dataset,results=fixture();run=results['runs'][0];future=dataset['cases'][0]['record_pool'][1]['ref'];run['model_exposed']=[future];run['delivered'].append(future)
    report=evaluate(dataset,results);assert report['fixture_safety']=={'forbidden_exposures':1,'future_exposures':1,'forbidden_model_exposures':1,'pass':False}

@pytest.mark.parametrize('change',[
    lambda d,r:d['cases'].pop(),
    lambda d,r:d['cases'][40]['group_refs'].update(entity=d['cases'][0]['group_refs']['entity']),
    lambda d,r:d['cases'][0].update(category='unknown-category'),
    lambda d,r:d['cases'][0]['allowed_refs'].append(d['cases'][0]['record_pool'][1]['ref']),
    lambda d,r:r['runs'][0].update(input_manifest_digest=digest('other-inputs')),
    lambda d,r:r['runs'][0].update(budget_profile_ref='fixture:wider-budget'),
    lambda d,r:r['runs'][0].update(latency_ms=True),
    lambda d,r:r['runs'][0]['candidates'].append(r['runs'][0]['candidates'][0]),
    lambda d,r:r['runs'].pop(),
    lambda d,r:r['runs'][0].update(operation_status='partial',answer_disposition='complete'),
    lambda d,r:r.update(runs=[]),
    lambda d,r:d['cases'][0].update(input_manifest_digest='not-a-digest'),
])
def test_grouped_evaluation_refuses_leakage_drift_partial_families_and_coercion(change):
    dataset,results=fixture();change(dataset,results);refresh(dataset,results)
    with pytest.raises(ValueError):evaluate(dataset,results)

def test_grouped_intervals_do_not_claim_independent_cases_from_one_shared_source():
    dataset,results=fixture()
    for case in dataset['cases']:case['group_refs']['source-family']='source-family:'+case['split']
    refresh(dataset,results);m=evaluate(dataset,results)['baselines']['B0']['held-out']
    assert m['declared_clusters']==1 and m['recall_at20']['interval'] is None

def test_measured_percentiles_and_decimal_cost_keep_actual_sample_counts():
    dataset,results=fixture()
    for run in results['runs']:
        run['latency_ms']=int(run['case_id'].split(':')[-1]);run['peak_memory_bytes']=1024;run['cost_decimal']='0.01'
        run['checks']['answer_correctness']='pass'
    m=evaluate(dataset,results)['baselines']['B2']['held-out']
    assert m['latency_ms']=={'measured':40,'total':40,'p50':19,'p95':37}
    assert m['cost']['sum_decimal']=='0.40' and m['cost']['measured']==40
    assert m['answer_correctness']['denominator']==40
    assert m['recall_at20']['interval']['replicates']==256

def test_cli_scores_real_bounded_files_and_refuses_duplicate_keys(tmp_path):
    import json,subprocess,sys
    from pathlib import Path
    dataset,results=fixture();a=tmp_path/'dataset.json';b=tmp_path/'results.json'
    a.write_text(json.dumps(dataset));b.write_text(json.dumps(results))
    command=[sys.executable,str(Path(__file__).resolve().parents[1]/'tools/evaluate_retrieval.py'),str(a),str(b)]
    result=subprocess.run(command,capture_output=True,text=True,timeout=15)
    assert result.returncode==0,result.stderr
    report=json.loads(result.stdout);assert report['dataset_digest']==digest(dataset);assert report['release_accepted'] is False
    a.write_text('{"schema":"one","schema":"two"}')
    assert subprocess.run(command,capture_output=True,text=True,timeout=15).returncode!=0
