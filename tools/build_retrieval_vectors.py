"""Shared protocol conformance cases; these are not adjudicated search benchmarks."""
from pathlib import Path
import copy,json
ROOT=Path(__file__).resolve().parents[1]
request={'schema':'wls.retrieval-request.v1','contract_profile_ref':'wls:retrieval-cpu.v1','request_id':'request:fixture','intent':{'type':'text','text':'polymer steel'},'entity_refs':[],'relation_type_refs':[],
 'temporal_scope':{'mode':'system-available-as-of','system_cutoff':'2026-10-19T12:00:00Z'},'requested_scope':{'product':'materials','purpose':'investigation','action':'internal-display'},'snapshot_requirement':{'type':'resolve'},'data_mode':'synthetic','output_kind':'structured_result','budget_profile_ref':'wls:interactive.v1','analytical_operation_refs':[],'branch_policy_ref':'wls:baseline.v1'}
result={'schema':'wls.retrieval-result.v1','contract_profile_ref':'wls:retrieval-cpu.v1','request_id':'request:fixture','result_id':'result:fixture','attempt_id':'attempt:fixture','normalized_request_ref':'request-normalized:fixture',
 'operation_status':'unavailable','answer_disposition':'unavailable','branch_results':[],'coverage':{'state':'unavailable','reason_codes':['inputs-unavailable']},'budget_usage':{'budget_profile_ref':'wls:interactive.v1','stages':[]},'outputs':[],'limitations':[],'errors':[],'page':{'ordinal':0,'total':None,'terminal':True}}
vectors=[]
def add(name,v,accept):vectors.append({'name':name,'raw':json.dumps(v,ensure_ascii=False,separators=(',',':')),'accept':accept})
add('valid-request',request,True);add('preexecution-unavailable-omits-snapshot',result,True)
def mutate(name,base,fn,accept=False):
 v=copy.deepcopy(base);fn(v);add(name,v,accept)
for key in request:mutate('missing-request-'+key,request,lambda v,key=key:v.pop(key))
for name,key,value in [('principal-spoof','principal_ref','admin'),('sql-command','sql','DELETE FROM records'),('shell-command','shell','sh'),('arbitrary-url','url','http://localhost/admin'),('schema-upgrade','schema','wls.retrieval-request.v9'),('unknown-data-mode','data_mode','recorded'),('profile-null','model_profile_ref',None)]:mutate(name,request,lambda v,k=key,x=value:v.update({k:x}))
mutate('effective-at-required',request,lambda v:v['temporal_scope'].update(mode='valid-at-system-as-of'))
mutate('unexpected-effective-at',request,lambda v:v['temporal_scope'].update(effective_at='2026-10-19T11:00:00Z'))
mutate('unsupported-source-knowledge',request,lambda v:v['temporal_scope'].update(mode='WHAT_THE_SOURCE_KNEW'))
mutate('invalid-calendar-date',request,lambda v:v['temporal_scope'].update(system_cutoff='2026-02-30T12:00:00Z'))
mutate('timezone-not-in-profile',request,lambda v:v['temporal_scope'].update(system_cutoff='2026-10-19T12:00:00+00:00'))
mutate('duplicate-reference',request,lambda v:v.update(entity_refs=['record:x','record:x']))
mutate('too-many-seeds',request,lambda v:v.update(entity_refs=['record:'+str(i) for i in range(33)]))
mutate('utf8-byte-query-budget',request,lambda v:v['intent'].update(text='😀'*1025))
mutate('exact-snapshot-ref-missing',request,lambda v:v.update(snapshot_requirement={'type':'exact'}))
mutate('unknown-ast-tag',request,lambda v:v.update(intent={'type':'typed_plan','ast_profile_ref':'ast:v1','nodes':[{'node_id':'node:1','kind':'ExecuteShell','input_refs':[],'arguments_ref':'args:1'}]}))
mutate('semantic-model-profile-required',request,lambda v:v.update(intent={'type':'typed_plan','ast_profile_ref':'ast:v1','nodes':[{'node_id':'node:1','kind':'Semantic','input_refs':[],'arguments_ref':'args:1'}]}))
mutate('cyclic-plan',request,lambda v:v.update(intent={'type':'typed_plan','ast_profile_ref':'ast:v1','nodes':[{'node_id':'node:1','kind':'Filter','input_refs':['node:1'],'arguments_ref':'args:1'}]}))
mutate('valid-effective-mode',request,lambda v:v.update(temporal_scope={'mode':'valid-at-system-as-of','system_cutoff':'2026-10-19T12:00:00Z','effective_at':'2026-10-18T11:00:00Z'}),True)
complete=copy.deepcopy(result);complete.update(operation_status='complete',answer_disposition='insufficient_evidence',coverage={'state':'complete','reason_codes':[]})
add('complete-zero-matches-insufficient-support',complete,True)
branch={'branch_id':'branch:lexical','requirement':'required','operation_status':'failed','coverage':'unavailable','budget_usage':[]}
mutate('failed-required-branch-cannot-complete',complete,lambda v:v.update(branch_results=[branch]))
mutate('incomplete-required-coverage-cannot-complete',complete,lambda v:v['coverage'].update(state='partial'))
optional={**branch,'branch_id':'branch:spectral','requirement':'optional','operation_status':'unavailable'}
mutate('optional-spectral-omission-preserves-complete-baseline',complete,lambda v:v.update(branch_results=[optional]),True)
mutate('cancelled-operation-cannot-complete-answer',result,lambda v:v.update(operation_status='cancelled',answer_disposition='complete'))
mutate('delivery-requires-bindings',complete,lambda v:v.update(outputs=[{'kind':'evidence_candidates','ref':'artifact:x','provenance_refs':[],'operation_refs':[]}]))
mutate('null-conditional-ref-is-not-omission',result,lambda v:v.update(semantic_snapshot_ref=None))
mutate('terminal-page-cannot-have-token',result,lambda v:v['page'].update(next_token='token:x'))
mutate('nonterminal-page-requires-token',result,lambda v:v['page'].update(terminal=False))
mutate('integer-page-not-boolean',result,lambda v:v['page'].update(ordinal=True))
mutate('hidden-count-field-refused',result,lambda v:v['coverage'].update(hidden_record_count=3))
mutate('unknown-operation-status',result,lambda v:v.update(operation_status='successful'))
mutate('negative-budget-consumption',result,lambda v:v['budget_usage']['stages'].append({'stage':'lexical','elapsed_ms':-1,'examined_count':None}))
mutate('small-year-utc-profile',request,lambda v:v['temporal_scope'].update(system_cutoff='0001-01-01T00:00:00Z'),True)
mutate('execution-result-id-collision',result,lambda v:v.update(result_id=v['attempt_id']))
mutate('cancelled-result-cannot-complete-coverage',complete,lambda v:v.update(operation_status='cancelled',answer_disposition='cancelled'))
mutate('temporal-profile-valid-at',request,lambda v:v.update(contract_profile_ref='wls:retrieval-temporal-cpu.v1',data_mode='admitted',temporal_scope={'mode':'valid-at-system-as-of','system_cutoff':'2026-10-19T12:00:00Z','effective_at':'2026-10-18T11:00:00Z'}),True)
mutate('temporal-profile-current-retained',request,lambda v:v.update(contract_profile_ref='wls:retrieval-temporal-cpu.v1',data_mode='admitted',temporal_scope={'mode':'current-retained','system_cutoff':'2026-10-19T12:00:00Z'}),True)
mutate('retained-chronological-plan',request,lambda v:v.update(contract_profile_ref='wls:retrieval-temporal-cpu.v1',data_mode='admitted',analytical_operation_refs=['wls.read.chronological-paths.v1'],intent={'type':'typed_plan','ast_profile_ref':'wls:retrieval-retained-science-ast.v1','nodes':[{'node_id':'events','kind':'ResolveEntity','input_refs':[],'arguments_ref':'fixture:seed-args'},{'node_id':'paths','kind':'TemporalJoin','input_refs':['events'],'arguments_ref':'fixture:chrono-args'}]}),True)
vectors.append({'name':'duplicate-wire-key','raw':'{"schema":"wls.retrieval-request.v1","schema":"wls.retrieval-result.v1"}','accept':False})
(ROOT/'contracts/retrieval/conformance.json').write_text(json.dumps(vectors,ensure_ascii=False,indent=2)+'\n');print(len(vectors),'protocol vectors')
