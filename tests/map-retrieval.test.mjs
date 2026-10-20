import test from 'node:test';
import assert from 'node:assert/strict';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
test('browser retrieval binds host purpose and pinned projection, limits artifact reads and rejects authority fields',async()=>{
 let calls=0,lastRequest,denied=false;
 const reader={query:async()=>({id:'projection:1',dataMode:'recorded',admissionRef:'admission:1',cutoff:'2026-10-19T00:00:00Z',rows:[{id:'record:1'}]}),
  currentPolicyEpoch:async()=>'fixture:stable-policy',
  authorizeDelivery:async()=>{if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return {validUntil:Number.MAX_SAFE_INTEGER};},
  retrieval:async raw=>{calls++;lastRequest=JSON.parse(raw);return {schema:'wls.retrieval-result.v1',operation_status:'partial',candidate_manifest_ref:'candidate:1',outputs:[{ref:'page:1'}],page:{ordinal:0,total:2,next_token:'page-token:fixture',terminal:false}};},
  retrievalArtifact:async ref=>({schema:'wls.retrieval-artifact.v1',id:ref,value:{generation_candidates:[{id:'record:1',revision:'r:1'}]}})};
 const app=createMapServer(reader,{retrievalPurpose:'owner-qualified-investigation'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 let headers={origin,'content-type':'application/json'};
 const post=async(path,value)=>fetch(origin+path,{method:'POST',headers,body:JSON.stringify(value)});
 const get=async path=>fetch(origin+path,{headers});
 try{
  const session=await (await post('/api/session',{client:'map-workbench'},{...headers})).json();
  // Bootstrap is a separate one-shot capability, never a retrieval assertion.
  assert.equal(session.code,'bootstrap-refused');
  headers={...headers,'x-wls-bootstrap':app.bootstrap};const authorized=await (await post('/api/session',{client:'map-workbench'})).json();
  assert(authorized.capabilities.includes('retrieval-read'));headers={'content-type':'application/json',origin,'x-wls-session':authorized.sessionToken};
  const input={requestId:'web-read:00000000-0000-4000-8000-000000000001',text:'polymer'};
  assert.equal((await post('/api/retrieval',input)).status,400);
  assert.equal((await get('/api/projection?product=materials&cutoff=2026-10-19T00:00:00Z')).status,200);
  assert.equal((await post('/api/retrieval',{...input,purpose:'arbitrary'})).status,400);assert.equal(calls,0);
  assert.equal((await post('/api/retrieval',input)).status,200);assert.equal(calls,1);
  assert.equal(lastRequest.budget_profile_ref,'wls:interactive-paged.v1');
  assert.equal((await post('/api/retrieval',{...input,continuationToken:'page-token:forged'})).status,400);assert.equal(calls,1);
  assert.equal((await post('/api/retrieval',{...input,continuationToken:'page-token:fixture'})).status,200);assert.equal(lastRequest.page_request.continuation_token,'page-token:fixture');
  assert.equal((await get('/api/retrieval-artifact?ref=page:1')).status,200);
  assert.equal(lastRequest.requested_scope.purpose,'owner-qualified-investigation');assert.equal(lastRequest.temporal_scope.system_cutoff,'2026-10-19T00:00:00Z');assert.deepEqual(lastRequest.analytical_operation_refs,[]);
  assert.equal((await get('/api/retrieval-artifact?ref=unbound:artifact')).status,400);
  assert.equal((await get('/api/retrieval-artifact?ref=candidate:1')).status,200);
  await get('/api/projection?product=materials&cutoff=2026-10-19T00:00:00Z');assert.equal((await get('/api/retrieval-artifact?ref=candidate:1')).status,400,'A view swap clears prior delivery capabilities');
  assert.equal((await post('/api/retrieval',{...input,continuationToken:'page-token:fixture'})).status,400,'A view swap clears old paging capabilities');
  denied=true;assert.equal((await post('/api/retrieval',input)).status,403);assert.equal(calls,2);
 }finally{await new Promise(r=>app.server.close(r));}
});
