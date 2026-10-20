import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,writeFile,readFile} from 'node:fs/promises';
import {retrievalIndex} from '../services/query-api/retrieval-index.mjs';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {digest} from '../contracts/codec.ts';
const request={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'request:cache',intent:{type:'text',text:'polymer'},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:'2026-10-19T01:08:00Z'},requested_scope:{product:'materials',purpose:'fixture',action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
function harness(root,{indexed=false}={}){
 let denied=false,calls=0,changed=false;
 const records=[{record:{id:'fixture:ontology',revision:'r:1'},kind:'wls:retrieval-ontology',value:{schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]}},{record:{id:'fixture:roles',revision:'r:1'},kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}}];
 const bindings={principalRef:'fixture:principal',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'};
 const kernel={semanticAdapterVersion:'fixture:adapter',codeDigest:'fixture:code',async execute(){calls++;return {rerank_candidates:[{id:'fixture:doc',revision:'r:1'}],generation_candidates:[{id:'fixture:doc',revision:'r:1'}]};}};
 const fresh=()=>attachRetrieval({async frozenRetrieval(){if(denied)throw Object.assign(Error('no access'),{code:'rights-blocked'});return {records,documents:[{record:{id:'fixture:doc',revision:changed?'r:2':'r:1'},text:'polymer',embedding:indexed?null:[-0,1]}],prerequisites:[],relations:[],coverage:{state:'complete'},currentAccessEpoch:'epoch:current',guardProjectionRef:'fixture:projection'};},async authorizeDelivery(){if(denied)throw Object.assign(Error('no access'),{code:'rights-blocked'});return Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});}},{...bindings,kernel,cache:retrievalCache(indexed?root+'/cache':root),...(indexed?{index:retrievalIndex(root+'/index')}:{})});
 return {fresh,calls:()=>calls,deny:()=>denied=true,change:()=>changed=true,bindings};
}
test('atomic retrieval publication survives restart without ranking and reattests delivery',async()=>{
 const root=await mkdtemp('/tmp/wls-retrieval-cache-');try{
  const h=harness(root),first=await h.fresh().retrieval(JSON.stringify(request));assert.equal(first.operation_status,'complete');assert.equal(h.calls(),1);
  const reader=h.fresh(),restored=await reader.retrieval(JSON.stringify(request));assert.equal(restored.operation_status,'complete',JSON.stringify(restored));assert.equal(h.calls(),1);
  assert.equal(restored.attempt_id,first.attempt_id);assert.notEqual(restored.result_id,first.result_id);assert.notEqual(restored.current_access_attestation_ref,first.current_access_attestation_ref);
  assert.equal((await reader.retrievalArtifact(restored.candidate_manifest_ref)).value.generation_candidates[0].id,'fixture:doc');
  h.deny();await assert.rejects(reader.authorizeDelivery(restored),/no access/);
  const denied=await h.fresh().retrieval(JSON.stringify(request));assert.equal(denied.operation_status,'refused');assert.deepEqual(denied.outputs,[]);assert.equal(h.calls(),1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('interrupted, missing, corrupted or changed publications never silently rerank',async()=>{
 for(const mode of ['interrupted','missing','corrupt','changed','request-conflict']){
  const root=await mkdtemp('/tmp/wls-retrieval-loss-');try{
   const h=harness(root),cache=retrievalCache(root);
   if(mode==='interrupted')await cache.claim(cache.key(h.bindings,request.request_id),digest(request));
   else {assert.equal((await h.fresh().retrieval(JSON.stringify(request))).operation_status,'complete');
    const file=(await readdir(root)).find(n=>n.endsWith('.result'));
    if(mode==='missing')await rm(root+'/'+file);
    if(mode==='corrupt')await writeFile(root+'/'+file,(await readFile(root+'/'+file,'utf8')).replace('polymer','tampered'));
    if(mode==='changed')h.change();
   }
   const before=h.calls(),r=await h.fresh().retrieval(JSON.stringify(mode==='request-conflict'?{...request,intent:{type:'text',text:'changed'}}:request));
   assert.equal(r.operation_status,mode==='request-conflict'?'refused':'unavailable',mode);assert.deepEqual(r.outputs,[]);assert.equal(h.calls(),before,mode);
  }finally{await rm(root,{recursive:true,force:true});}
 }
});
test('cache preserves signed zero, refuses mutation, and claims once across writers',async()=>{
 const root=await mkdtemp('/tmp/wls-cache-wire-');try{
  const a=retrievalCache(root),b=retrievalCache(root),key='a'.repeat(64);
  assert.equal((await Promise.all([a.claim(key,'request:digest'),b.claim(key,'request:digest')])).filter(Boolean).length,1);
  await a.publish(key,{requestDigest:'request:digest',zero:-0});assert.ok(Object.is((await b.lookup(key)).result.zero,-0));
  await assert.rejects(b.publish(key,{requestDigest:'request:digest',zero:0}),/already-published/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('index-bound retrieval honors exact generations, restart, missing publication and rights before ranking',async()=>{
 const root=await mkdtemp('/tmp/wls-retrieval-index-service-');try{
  const h=harness(root,{indexed:true}),reader=h.fresh();
  const first=await reader.retrieval(JSON.stringify(request));assert.equal(first.operation_status,'complete',JSON.stringify(first));const generationRef=(await reader.retrievalArtifact(first.build_manifest_ref)).value.index_generation_ref;assert.ok(generationRef);
  const exact={...request,request_id:'request:exact-index',snapshot_requirement:{type:'exact',semantic_snapshot_ref:first.semantic_snapshot_ref,index_generation_ref:generationRef}};
  const pinned=await h.fresh().retrieval(JSON.stringify(exact));assert.equal(pinned.operation_status,'complete',JSON.stringify(pinned));assert.equal(h.calls(),2);assert.equal(pinned.build_manifest_ref===undefined,false);
  const restart=await h.fresh().retrieval(JSON.stringify(exact));assert.equal(restart.attempt_id,pinned.attempt_id);assert.equal(h.calls(),2);
  const file=(await readdir(root+'/index')).find(n=>n.endsWith('.publication'));await rm(root+'/index/'+file);
  const absent=await h.fresh().retrieval(JSON.stringify({...exact,request_id:'request:missing-index'}));assert.equal(absent.operation_status,'unavailable');assert.deepEqual(absent.outputs,[]);assert.equal(absent.index_generation_ref,undefined);assert.equal(h.calls(),2);
  await assert.rejects(reader.retrieval(JSON.stringify(request)),/index generation/);
  await assert.rejects(reader.retrievalArtifact(first.candidate_manifest_ref),/index generation/);
  h.deny();const denied=await h.fresh().retrieval(JSON.stringify(exact));assert.equal(denied.operation_status,'refused');assert.equal(h.calls(),2);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('retained-only reopen cannot create a ranking or claim when the saved result is absent',async()=>{
 const root=await mkdtemp('/tmp/wls-reopen-only-');try{
  const h=harness(root),reader=h.fresh();assert.equal(typeof reader.reopenRetrieval,'function');
  const missing=await reader.reopenRetrieval(JSON.stringify(request));assert.equal(missing.operation_status,'unavailable');assert.equal(h.calls(),0);assert.deepEqual(await readdir(root),[]);
  const fresh=h.fresh(),original=await fresh.retrieval(JSON.stringify(request));assert.equal(original.operation_status,'complete');assert.equal(h.calls(),1);
  const restored=await h.fresh().reopenRetrieval(JSON.stringify(request));assert.equal(restored.attempt_id,original.attempt_id);assert.equal(h.calls(),1);
  const conflict=await h.fresh().reopenRetrieval(JSON.stringify({...request,intent:{type:'text',text:'different'}}));assert.equal(conflict.operation_status,'refused');assert.equal(h.calls(),1);
  h.deny();const denied=await h.fresh().reopenRetrieval(JSON.stringify(request));assert.equal(denied.operation_status,'refused');assert.equal(h.calls(),1);
 }finally{await rm(root,{recursive:true,force:true});}
});
