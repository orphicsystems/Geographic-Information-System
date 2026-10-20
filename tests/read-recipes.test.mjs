import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,recipeRequest} from '../contracts/retrieval/read-recipes.ts';
import {request} from '../contracts/retrieval/validate.ts';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {loadReadRecipes} from '../services/query-api/read-recipe-config.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const recipe=()=>({id:'recipe:exact',label:'Exact retained evidence',product:'corridor',contract_profile_ref:'wls:retrieval-temporal-cpu.v1',intent:{type:'typed_plan',ast_profile_ref:'wls:retrieval-read-ast.v1',nodes:[{node_id:'seed',kind:'ResolveEntity',input_refs:[],arguments_ref:'fixture:seed'}]},relation_type_refs:[],analytical_operation_refs:[],model_profile_ref:null,output_kind:'structured_result',budget_profile_ref:'wls:interactive-paged.v1'});
const scope={product:'corridor',purpose:'owner-qualified',cutoff:'2026-10-19T01:00:00Z',requestId:'web-read:00000000-0000-4000-8000-000000000001'};
test('closed host recipes bind typed reads without accepting principal, clocks, commands or source parameters',()=>{
 const r=recipe(),v=catalog({schema:'wls.read-recipe-catalog.v1',recipes:[r]});assert.equal(v.recipes.length,1);
 const first=recipeRequest(r,scope),next=recipeRequest(r,{...scope,continuationToken:'opaque:page'});
 assert.deepEqual(JSON.parse(JSON.stringify(request(JSON.stringify(first)).intent)),r.intent);assert.equal(first.requested_scope.purpose,scope.purpose);assert.equal(first.temporal_scope.system_cutoff,scope.cutoff);assert.equal(first.data_mode,'admitted');assert.equal(next.request_id,first.request_id);assert.equal(next.page_request.continuation_token,'opaque:page');
 assert.throws(()=>recipeRequest(r,{...scope,product:'materials'}));
 for(const change of [r=>r.purpose='caller-grant',r=>r.intent.nodes[0].kind='Execute',r=>r.intent.nodes[0].input_refs=['later'],r=>r.intent.nodes[0].arguments_ref='https://external.invalid',r=>r.model_profile_ref='unconsumed:model',r=>r.budget_profile_ref='wls:unbounded',r=>r.intent.nodes[0].parameters={shell:'no'},r=>r.contract_profile_ref='unknown',r=>r.label='x'.repeat(257)]){const r=recipe();change(r);assert.throws(()=>catalog({schema:'wls.read-recipe-catalog.v1',recipes:[r]}));}
 assert.throws(()=>catalog({schema:'wls.read-recipe-catalog.v1',recipes:[recipe(),recipe()]}));
 assert.throws(()=>catalog({schema:'wls.read-recipe-catalog.v1',recipes:Array.from({length:17},(_,i)=>({...recipe(),id:'recipe:'+i}))}));
});
test('packet recipes are terminal nonpaged read plans and never a replay or external-send capability',()=>{
 const r=recipe();r.intent.ast_profile_ref='wls:retrieval-packet-ast.v1';r.intent.nodes.push({node_id:'packet',kind:'AssemblePacket',input_refs:['seed'],arguments_ref:'fixture:packet'});r.output_kind='evidence_packet';r.budget_profile_ref='wls:interactive.v1';
 assert.equal(recipeRequest(r,scope).output_kind,'evidence_packet');assert.throws(()=>recipeRequest(r,{...scope,continuationToken:'page'}));
 for(const change of [r=>r.budget_profile_ref='wls:interactive-paged.v1',r=>r.intent.nodes.reverse(),r=>r.output_kind='structured_result',r=>r.intent.nodes.pop()]){const bad=structuredClone(r);change(bad);assert.throws(()=>catalog({schema:'wls.read-recipe-catalog.v1',recipes:[bad]}));}
});
test('shared native/browser fixture and bounded owner config reject duplicate keys, malformed UTF-8 and oversized files',async()=>{
 const root=await mkdtemp('/tmp/wls-recipe-config-');try{const path=root+'/config.json',bytes=await readFile('fixtures/synthetic/read-recipes.json');await writeFile(path,bytes);assert.equal((await loadReadRecipes(path)).recipes.length,2);for(const bytes of [Buffer.from('{"schema":"wls.read-recipe-catalog.v1","recipes":[],"recipes":[]}'),Buffer.from([0xff]),Buffer.alloc(16385,32)]){await writeFile(path,bytes);await assert.rejects(loadReadRecipes(path));}}finally{await rm(root,{recursive:true,force:true});}
});
test('browser recipes are product/session scoped and packet mapping handles cannot be supplied by the caller',async()=>{
 const r=recipe();let calls=0,last,denied=false;
 const reader={query:async()=>({id:'projection:1',dataMode:'recorded',admissionRef:'admission:1',cutoff:scope.cutoff,rows:[]}),currentPolicyEpoch:async()=>'fixture:recipe-policy',authorizeDelivery:async()=>{if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return {validUntil:Number.MAX_SAFE_INTEGER};},retrieval:async raw=>{calls++;last=JSON.parse(raw);return {outputs:[{ref:'packet:1'}],evidence_packet_adapter:{native_packet_ref:'packet:1',mapping_manifest_ref:'mapping:1',retrieval_sidecar_ref:'sidecar:1'},page:{next_token:'opaque:page'}};},retrievalArtifact:async ref=>({id:ref})};
 const app=createMapServer(reader,{retrievalPurpose:scope.purpose,readRecipes:{schema:'wls.read-recipe-catalog.v1',recipes:[r,{...r,id:'recipe:other',product:'materials'}]}});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+app.server.address().port;let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const post=(path,value)=>fetch(origin+path,{method:'POST',headers,body:JSON.stringify(value)}),get=path=>fetch(origin+path,{headers});
 try{const session=await(await post('/api/session',{client:'map-workbench'})).json();headers={origin,'content-type':'application/json','x-wls-session':session.sessionToken};assert.equal((await get('/api/read-recipes')).status,400);await get('/api/projection?product=corridor');const list=await(await get('/api/read-recipes')).json();assert.deepEqual(list.recipes.map(r=>r.id),[r.id]);assert.ok(!JSON.stringify(list).includes('fixture:seed'),'Template discovery cannot disclose a protected argument reference before Ledger authorization');assert.deepEqual(list.recipes[0].stages,['ResolveEntity']);
 const input={requestId:scope.requestId,recipeId:r.id};assert.equal((await post('/api/retrieval',input)).status,200);assert.equal(last.intent.type,'typed_plan');assert.equal(last.requested_scope.purpose,scope.purpose);assert.equal(last.temporal_scope.system_cutoff,scope.cutoff);assert.deepEqual(last.analytical_operation_refs,[]);
 for(const ref of ['packet:1','mapping:1','sidecar:1'])assert.equal((await get('/api/retrieval-artifact?ref='+ref)).status,200);
 for(const input of [{requestId:scope.requestId,recipeId:'recipe:other'},{requestId:scope.requestId,recipeId:r.id,purpose:'caller'},{requestId:scope.requestId,recipeId:r.id,intent:r.intent},{requestId:scope.requestId,recipeId:r.id,text:'mixed'}])assert.equal((await post('/api/retrieval',input)).status,400);assert.equal(calls,1);
 assert.equal((await post('/api/retrieval',{requestId:scope.requestId,text:'changed',continuationToken:'opaque:page'})).status,400);assert.equal(calls,1);assert.equal((await get('/api/retrieval-artifact?ref=forged:1')).status,400);
 await get('/api/projection?product=corridor');assert.equal((await get('/api/retrieval-artifact?ref=mapping:1')).status,400);denied=true;assert.equal((await post('/api/retrieval',input)).status,403);assert.equal(calls,1);
 }finally{await new Promise(r=>app.server.close(r));}
});
