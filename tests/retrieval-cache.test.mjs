import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,writeFile,readFile} from 'node:fs/promises';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {digest} from '../contracts/codec.ts';
const request={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'request:cache',intent:{type:'text',text:'polymer'},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:'2026-10-19T01:08:00Z'},requested_scope:{product:'materials',purpose:'fixture',action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
function harness(root){
 let denied=false,calls=0,changed=false;
 const records=[{record:{id:'fixture:ontology',revision:'r:1'},kind:'wls:retrieval-ontology',value:{schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]}},{record:{id:'fixture:roles',revision:'r:1'},kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}}];
 const bindings={principalRef:'fixture:principal',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'};
 const kernel={semanticAdapterVersion:'fixture:adapter',codeDigest:'fixture:code',async execute(){calls++;return {rerank_candidates:[{id:'fixture:doc',revision:'r:1'}],generation_candidates:[{id:'fixture:doc',revision:'r:1'}]};}};
 const fresh=()=>attachRetrieval({async frozenRetrieval(){if(denied)throw Object.assign(Error('no access'),{code:'rights-blocked'});return {records,documents:[{record:{id:'fixture:doc',revision:changed?'r:2':'r:1'},text:'polymer',embedding:[-0,1]}],prerequisites:[],relations:[],coverage:{state:'complete'},currentAccessEpoch:'epoch:current',guardProjectionRef:'fixture:projection'};},async authorizeDelivery(){if(denied)throw Object.assign(Error('no access'),{code:'rights-blocked'});}},{...bindings,kernel,cache:retrievalCache(root)});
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
