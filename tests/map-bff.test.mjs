import {jsonWire} from '../contracts/json-wire.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
test('browser and native capabilities stay separate; drafts and saved views cannot admit evidence',async()=>{
 const root=await mkdtemp('/tmp/wls-map-test-');let time=0;
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const app=createMapServer(reader,{storageRoot:root,sessionTtlMs:1000,clock:()=>time});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 const send=async(path,{body,headers={}}={})=>{const response=await fetch(origin+path,{...(body?{method:'POST',body:jsonWire(body)}:{}),headers:{...(body?{'content-type':'application/json',origin}:{}),...headers}});return {status:response.status,value:await response.json(),headers:response.headers};};
 try{
  assert.equal((await send('/api/state')).status,400);
  assert.equal((await send('/api/session',{body:{client:'map-workbench'},headers:{origin:'https://attacker.invalid','x-wls-bootstrap':app.bootstrap}})).status,400);
  const handshake=await send('/api/session',{body:{client:'map-workbench'},headers:{'x-wls-bootstrap':app.bootstrap}});
  assert.equal(handshake.status,200);assert(!handshake.value.capabilities.includes('canonical-write'));
  assert.equal((await send('/api/session',{body:{client:'map-workbench'},headers:{'x-wls-bootstrap':app.bootstrap}})).status,400);
  const headers={'x-wls-session':handshake.value.sessionToken};
  const projection=await send('/api/projection?product=corridor&cutoff=2026-10-18T17:00:00Z',{headers});assert.equal(projection.status,200);
  const p=projection.value.projection,s=projection.value.state;
  const event={schema:'wls.map-event.v1',requestId:'test:select',session:s.session,generation:s.generation+1,capability:'view',origin:'web',action:'select',payload:{domainId:p.rows[0].id,projectionId:p.id}};
  const selected=await send('/api/event',{body:event,headers});assert.equal(selected.value.state.selectedId,p.rows[0].id);
  assert.equal((await send('/api/event',{body:event,headers})).status,200,'Exact retry is idempotent');
  assert.equal((await send('/native/event',{body:{...event,origin:'native'},headers})).status,400,'Browser cannot use native route');
  assert.equal((await send('/api/event',{body:{...event,requestId:'bad',action:'shell',payload:{command:'echo denied'}},headers})).status,400);
  assert.equal((await send('/api/event',{body:{...event,requestId:'old',session:'old'},headers})).status,400);
  const draft={id:'draft:test',parentRevision:null,author:'fixture:user',reason:'Fixture annotation',geometry:{type:'Point',coordinates:[-81,43]},frame:'EPSG:4326/lon-lat',evidenceRefs:[p.rows[0].id],status:'draft'};
  const saved=await send('/api/annotation',{body:draft,headers});assert.equal(saved.value.canonicalAdmission,false);assert.equal(saved.value.revision,0);
  assert.equal((await send('/api/annotation',{body:draft,headers})).status,400,'Parent revision cannot be silently overwritten');
  assert.equal((await send('/api/annotation',{body:{...draft,parentRevision:0,status:'admitted'},headers})).status,400);
  assert.equal((await send('/api/saved-view',{body:{projectionId:p.id},headers})).status,200);
  const restored=await send('/api/saved-view',{headers});assert.equal(restored.value.state.selectedId,p.rows[0].id);
  assert.equal(restored.value.readOnly,true);
  assert.match(handshake.headers.get('content-security-policy'),/connect-src 'self'/);
  assert.equal((await send('/api/projection?url=http://localhost/admin',{headers})).status,400);
  time=1001;assert.equal((await send('/api/state',{headers})).status,400,'Expiry is enforced');
 }finally{await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});
test('draft revisions survive restart and corrupt history refuses without partial recovery',async()=>{
 const root=await mkdtemp('/tmp/wls-map-reopen-');
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 let app;
 const start=async()=>{
  app=createMapServer(reader,{storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+app.server.address().port;
  const post=async(path,body,headers)=>fetch(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:jsonWire(body)});
  const session=await (await post('/api/session',{client:'map-workbench'},{'x-wls-bootstrap':app.bootstrap})).json();
  return {origin,headers:{'x-wls-session':session.sessionToken},post};
 };
 try{
  let client=await start();
  const draft={id:'draft:reopen',parentRevision:null,author:'fixture:user',reason:'Restart fixture',geometry:{type:'Point',coordinates:[-0,43]},frame:'EPSG:4326/lon-lat',evidenceRefs:[],status:'draft'};
  assert.equal((await client.post('/api/annotation',draft,client.headers)).status,200);
  assert.equal((await client.post('/api/annotation',{...draft,parentRevision:0,reason:'Second revision'},client.headers)).status,200);
  await new Promise(r=>app.server.close(r));client=await start();
  const state=await (await fetch(client.origin+'/api/state',{headers:client.headers})).json();assert.equal(state.annotations.length,1);assert.equal(state.annotations[0].revision,1);assert.ok(Object.is(state.annotations[0].geometry.coordinates[0],-0),'Signed zero must survive draft persistence and HTTP');
  await new Promise(r=>app.server.close(r));
  const {readdir,writeFile}=await import('node:fs/promises');const files=(await readdir(root)).filter(f=>/^[a-f0-9]{64}\.json$/.test(f));await writeFile(root+'/'+files[0],'{}');
  client=await start();assert.equal((await fetch(client.origin+'/api/state',{headers:client.headers})).status,400);
 }finally{if(app?.server.listening)await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});

test('saved views reauthorize their own projection after restart before disclosing identifiers',async()=>{
 const root=await mkdtemp('/tmp/wls-saved-rights-');let denied=false,app;
 const base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const reader={...base,authorizeDelivery:async value=>{if(denied||value.id?.startsWith('forged:'))throw Object.assign(Error('revoked'),{code:'rights-blocked'});}};
 async function start(){app=createMapServer(reader,{storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
  const boot=await fetch(origin+'/api/session',{method:'POST',headers:{origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap},body:JSON.stringify({client:'map-workbench'})});const session=await boot.json();
  return async(path,body)=>fetch(origin+path,{headers:{origin,'content-type':'application/json','x-wls-session':session.sessionToken},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 }
 try{let send=await start();const p=await (await send('/api/projection?product=materials&cutoff=2026-10-18T17:00:00Z')).json();assert.equal((await send('/api/saved-view',{projectionId:p.projection.id})).status,200);
  await new Promise(r=>app.server.close(r));denied=true;send=await start();const blocked=await send('/api/saved-view');assert.equal(blocked.status,403);const raw=await blocked.text();assert(!raw.includes(p.projection.id));
 }finally{if(app?.server.listening)await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});

test('saved-view schema rejects executable fields, malformed clocks, cross-product reads and session copies',async()=>{
 const {savedInvestigation}=await import('../services/map-browser-bff/saved-investigation.mjs');
 const value={schema:'wls.map-saved-view.v2',state:{product:'corridor',cutoff:'2026-10-18T17:00:00Z',projectionId:'fixture-projection:1',selectedId:null,camera:{longitude:-0,latitude:43,zoom:6}},projectionRef:null,dataMode:'synthetic-main',readOnly:true,narrative:{title:'Private note',note:'<script>not executed</script>'},read:null};
 assert.ok(Object.is(savedInvestigation(value).state.camera.longitude,-0));
 for(const mutate of [v=>v.command='execute',v=>v.state.session='stale',v=>v.state.cutoff='2026-02-30T00:00:00Z',v=>v.state.camera.zoom=23,v=>v.readOnly=false,v=>v.dataMode='admitted',v=>v.narrative.note='x'.repeat(2049),v=>v.projectionRef='forged:admission',v=>v.state.product='unknown',v=>v.read={request:{}}]){const changed=structuredClone(value);mutate(changed);assert.throws(()=>savedInvestigation(changed));}
});

test('a saved read revoked while its view is persisted is not delivered',async()=>{
 const root=await mkdtemp('/tmp/wls-save-race-');let result,trip=false,projectionChecks=0,readDenied=false;
 const projection={id:'projection:race',admissionRef:'admission:race',dataMode:'recorded',cutoff:'2026-10-19T00:00:00Z',rows:[]};
 const reader={query:async()=>projection,currentPolicyEpoch:async()=>'fixture-policy',authorizeDelivery:async v=>{if(v===projection&&trip&&++projectionChecks===2)readDenied=true;if(v?.attempt_id&&readDenied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return {validUntil:Number.MAX_SAFE_INTEGER};},retrieval:async raw=>result={schema:'wls.retrieval-result.v1',request_id:JSON.parse(raw).request_id,attempt_id:'attempt:1',semantic_snapshot_ref:'snapshot:1',operation_status:'partial',outputs:[{ref:'artifact:1'}]},reopenRetrieval:async()=>result};
 const app=createMapServer(reader,{storageRoot:root,retrievalPurpose:'test-purpose'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const post=(p,b)=>fetch(origin+p,{method:'POST',headers,body:JSON.stringify(b)});
 try{const session=await(await post('/api/session',{client:'map-workbench'})).json();headers={origin,'content-type':'application/json','x-wls-session':session.sessionToken};await fetch(origin+'/api/projection?product=corridor&cutoff='+projection.cutoff,{headers});const requestId='web-read:00000000-0000-4000-8000-000000000003';assert.equal((await post('/api/retrieval',{requestId,text:'retained query'})).status,200);trip=true;
 const saved=await post('/api/saved-view',{projectionId:projection.id,narrative:{title:'Private',note:'Do not disclose after revocation'},readRequestId:requestId});assert.equal(saved.status,403);assert(!(await saved.text()).includes('Do not disclose'));
 }finally{await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});}
});
