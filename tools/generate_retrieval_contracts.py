"""Generate the negotiated D1 wire schema; no profile grants authorization."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
def obj(props,optional=()):return {'type':'object','properties':props,'required':[k for k in props if k not in optional],'additionalProperties':False}
def ref():return {'type':'string','minLength':1,'maxLength':256}
def refs(n=32):return {'type':'array','items':ref(),'maxItems':n}
def enum(*v):return {'enum':list(v)}
def lit(s):return {'const':s}
def text(n):return {'type':'string','maxLength':n}
clock={'type':'string','minLength':20,'maxLength':20}
ast_tags=['ResolveEntity','Filter','Lexical','Semantic','Expand','TemporalJoin','SpatialFilter','Aggregate','Fuse','SelectEvidence','AssemblePacket']
node=obj({'node_id':ref(),'kind':enum(*ast_tags),'input_refs':refs(16),'arguments_ref':ref()})
intent={'oneOf':[obj({'type':lit('text'),'text':text(4096)}),obj({'type':lit('typed_plan'),'ast_profile_ref':ref(),'nodes':{'type':'array','items':node,'minItems':1,'maxItems':16}})]}
temporal={'oneOf':[obj({'mode':enum('system-available-as-of','current-retained'),'system_cutoff':clock}),obj({'mode':lit('valid-at-system-as-of'),'system_cutoff':clock,'effective_at':clock})]}
snapshot={'oneOf':[obj({'type':lit('exact'),'semantic_snapshot_ref':ref(),'index_generation_ref':ref()},['index_generation_ref']),obj({'type':lit('resolve'),'index_generation_ref':ref()},['index_generation_ref'])]}
request=obj({'schema':lit('wls.retrieval-request.v1'),'contract_profile_ref':ref(),'request_id':ref(),'intent':intent,'entity_refs':refs(),'relation_type_refs':refs(),
 'temporal_scope':temporal,'spatial_scope':obj({'predicate_ref':ref(),'geometry_ref':ref(),'crs_ref':ref(),'datum_ref':ref(),'axis_order_ref':ref(),'units_ref':ref(),'transformation_profile_ref':ref()}),
 'requested_scope':obj({'product':enum('materials','corridor','procurement'),'purpose':ref(),'action':enum('access','retention','transformation','internal-display','redistribution','commercial-use')}),
 'snapshot_requirement':snapshot,'data_mode':enum('admitted','synthetic','preview'),'output_kind':enum('evidence_packet','structured_result','graph_view','explanation'),
 'budget_profile_ref':ref(),'analytical_operation_refs':refs(16),'branch_policy_ref':ref(),'model_profile_ref':ref(),'page_request':obj({'continuation_token':text(2048)})},['spatial_scope','model_profile_ref','page_request'])
status=enum('complete','partial','cancelled','failed','refused','unavailable')
reason=obj({'code':ref(),'stage':ref(),'message':text(512)})
usage=obj({'stage':ref(),'elapsed_ms':{'type':['number','null'],'minimum':0},'examined_count':{'type':['integer','null'],'minimum':0}})
branch=obj({'branch_id':ref(),'requirement':enum('required','optional'),'operation_status':status,'occurrence_ref':ref(),'result_ref':ref(),
 'coverage':enum('complete','partial','unavailable'),'budget_usage':{'type':'array','items':usage,'maxItems':16},'reason':reason},['occurrence_ref','result_ref','reason'])
result=obj({'schema':lit('wls.retrieval-result.v1'),'contract_profile_ref':ref(),'request_id':ref(),'result_id':ref(),'attempt_id':ref(),'normalized_request_ref':ref(),
 'operation_status':status,'answer_disposition':enum(*status['enum'],'insufficient_evidence'),'semantic_snapshot_ref':ref(),'build_manifest_ref':ref(),'current_access_attestation_ref':ref(),
 'branch_results':{'type':'array','items':branch,'maxItems':16},'coverage':obj({'state':enum('complete','partial','unavailable'),'reason_codes':refs()}),
 'budget_usage':obj({'budget_profile_ref':ref(),'stages':{'type':'array','items':usage,'maxItems':16}}),'candidate_manifest_ref':ref(),'evidence_paths_ref':ref(),
 'evidence_packet_adapter':obj({'adapter_profile_ref':ref(),'target_schema':lit('wls.evidence-packet.v1'),'native_packet_ref':ref(),'native_packet_digest':ref(),'retrieval_sidecar_ref':ref(),'mapping_manifest_ref':ref()}),
 'outputs':{'type':'array','items':obj({'kind':enum('evidence_candidates','graph_view','structured_result','interpretation'),'ref':ref(),'provenance_refs':refs(128),'operation_refs':refs(16)}),'maxItems':16},
 'exposure_manifest_ref':ref(),'limitations':{'type':'array','items':reason,'maxItems':32},'errors':{'type':'array','items':reason,'maxItems':16},
 'page':obj({'ordinal':{'type':'integer','minimum':0,'maximum':10000},'total':{'type':['integer','null'],'minimum':0,'maximum':10000},'next_token':text(2048),'terminal':{'type':'boolean'}},['next_token'])},
 ['semantic_snapshot_ref','build_manifest_ref','current_access_attestation_ref','candidate_manifest_ref','evidence_paths_ref','evidence_packet_adapter','exposure_manifest_ref'])
for name,schema in [('request',request),('result',result)]:
 schema={'$schema':'https://json-schema.org/draft/2020-12/schema','$id':'wls.retrieval-'+name+'.v1',**schema}
 (ROOT/'contracts/retrieval'/('wls.retrieval-'+name+'.v1.json')).write_text(json.dumps(schema,indent=2)+'\n')
