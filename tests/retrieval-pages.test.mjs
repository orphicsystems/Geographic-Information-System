import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';
const request={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'request:paged',intent:{type:'text',text:'polymer'},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:'2026-10-19T01:08:00Z'},requested_scope:{product:'materials',purpose:'fixture',action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive-paged.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
function harness(root){
 let denied=false,calls=0;
 const refs=Array.from({length:17},(_,i)=>({id:'record:'+String(i).padStart(2,'0'),revision:'fixture:1'}));
 const records=[{record:{id:'ontology:fixture',revision:'r:1'},kind:'wls:retrieval-ontology',value:{schema:'wls.document-retrieval-ontology.v1',revision:'r:1',relation_types:[]}},{record:{id:'roles:fixture',revision:'r:1'},kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}}];
 const kernel={semanticAdapterVersion:'fixture:adapter',codeDigest:'fixture:code',async execute(){calls++;return {rerank_candidates:refs,generation_candidates:refs};}};
 const fresh=()=>attachRetrieval({async frozenRetrieval(){return {records,documents:refs.map(record=>({record,text:'polymer',embedding:null})),prerequisites:[],relations:[],coverage:{state:'complete'},currentAccessEpoch:'epoch:fixture',guardProjectionRef:'projection:fixture'};},async authorizeDelivery(){if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});}},{principalRef:'principal:fixture',ontologyRef:'ontology:fixture',roleRegistryRef:'roles:fixture',kernel,cache:retrievalCache(root)});
 return {fresh,refs,calls:()=>calls,deny:()=>denied=true};
}
test('opaque candidate pages reopen after restart without reranking and recheck current rights',async()=>{
 const root=await mkdtemp('/tmp/wls-pages-');try{
  const h=harness(root),firstReader=h.fresh(),first=await firstReader.retrieval(JSON.stringify(request));
  assert.equal(first.page.ordinal,0);assert.equal(first.page.total,2);assert.equal(first.page.terminal,false);assert.equal(first.outputs[0].provenance_refs.length,10);
  const secondRequest={...request,page_request:{continuation_token:first.page.next_token}};
  const reader=h.fresh(),second=await reader.retrieval(JSON.stringify(secondRequest));
  assert.equal(second.attempt_id,first.attempt_id);assert.equal(second.semantic_snapshot_ref,first.semantic_snapshot_ref);assert.notEqual(second.current_access_attestation_ref,first.current_access_attestation_ref);
  assert.equal(second.page.ordinal,1);assert.equal(second.page.terminal,true);assert.equal(second.outputs[0].provenance_refs.length,7);assert.equal(h.calls(),1);
  const page=await reader.retrievalArtifact(second.outputs[0].ref);assert.deepEqual(page.value.record_refs.map(r=>r.id),h.refs.slice(10).map(r=>r.id));
  await assert.rejects(reader.retrieval(JSON.stringify({...request,page_request:{continuation_token:'retrieval-page:forged'}})),/token/);
  await assert.rejects(reader.retrieval(JSON.stringify({...secondRequest,requested_scope:{...request.requested_scope,purpose:'another'}})),/conflicts/);
  h.deny();await assert.rejects(reader.retrieval(JSON.stringify(secondRequest)),/revoked/);await assert.rejects(reader.retrievalArtifact(second.outputs[0].ref),/revoked/);assert.equal(h.calls(),1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('an unknown page cannot start ranking or become a new request identity',async()=>{
 const root=await mkdtemp('/tmp/wls-page-missing-');try{
  const h=harness(root),result=await h.fresh().retrieval(JSON.stringify({...request,page_request:{continuation_token:'retrieval-page:missing'}}));assert.equal(result.operation_status,'unavailable');assert.deepEqual(result.outputs,[]);assert.equal(h.calls(),0);
 }finally{await rm(root,{recursive:true,force:true});}
});
