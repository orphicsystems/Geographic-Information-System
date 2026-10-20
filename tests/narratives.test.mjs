import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,readdir,stat} from 'node:fs/promises';
import {jsonWire} from '../contracts/json-wire.ts';
import {readNarrative,reviseNarrative} from '../services/map-browser-bff/narratives.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
const cutoff='2026-10-18T17:00:00Z';
const view=(id='fixture:projection')=>({schema:'wls.map-saved-view.v2',state:{product:'corridor',cutoff,projectionId:id,selectedId:null,camera:{longitude:-0,latitude:43,zoom:6}},projectionRef:null,dataMode:'synthetic-main',readOnly:true,narrative:{title:'Private fixture',note:'Original note'},read:null});
const append=v=>({action:'append',title:'Private investigation',view:v,annotations:[]});

test('private narrative revisions preserve old bytes, ordering and signed zero; stale writers and corruption refuse',async()=>{
 const root=await mkdtemp('/tmp/wls-narrative-');
 try{
  const first=await reviseNarrative(root,null,append(view('fixture:1'))),bytes=await readFile(root+'/narratives/'+first.ref.slice(7)+'.json');
  const second=await reviseNarrative(root,first.ref,append(view('fixture:2')));
  const reordered=await reviseNarrative(root,second.ref,{action:'move',index:1,direction:-1});
  assert.equal(reordered.value.steps[0].view.state.projectionId,'fixture:2');
  assert.equal((await readNarrative(root,first.ref)).value.steps.length,1);
  assert.deepEqual(await readFile(root+'/narratives/'+first.ref.slice(7)+'.json'),bytes);
  assert.ok(Object.is((await readNarrative(root)).value.steps[1].view.state.camera.longitude,-0));
  await assert.rejects(reviseNarrative(root,first.ref,{action:'remove',index:0}),/revision-conflict/);
  assert.equal((await readNarrative(root)).ref,reordered.ref);
  assert.equal((await stat(root+'/narratives/head.json')).mode&0o777,0o600);
  await writeFile(root+'/narratives/'+first.ref.slice(7)+'.json','{}');
  await assert.rejects(readNarrative(root),/narrative-contract/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('narrative state excludes commands, transient sessions, external URLs and unbounded growth',async()=>{
 const root=await mkdtemp('/tmp/wls-narrative-contract-');
 try{
  for(const mutate of [v=>v.command='run',v=>v.state.session='old',v=>v.state.camera.url='https://example.invalid',v=>v.readOnly=false]){
   const v=view();mutate(v);await assert.rejects(reviseNarrative(root,null,append(v)));
  }
  let current=null;
  for(let i=0;i<8;i++)current=await reviseNarrative(root,current?.ref??null,append(view('fixture:'+i)));
  await assert.rejects(reviseNarrative(root,current.ref,append(view('fixture:9'))),/narrative-contract/);
  assert.equal((await readNarrative(root)).value.steps.length,8);
  await assert.rejects(readNarrative(root,'../../secret'),/narrative-reference/);
  const attempts=await Promise.allSettled([reviseNarrative(root,current.ref,{action:'remove',index:0}),reviseNarrative(root,current.ref,{action:'remove',index:1})]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await readNarrative(root)).value.revision,8);
 }finally{await rm(root,{recursive:true,force:true});}
});

async function server(t,reader,options={}){
 const root=options.storageRoot??await mkdtemp('/tmp/wls-narrative-bff-');
 const app=createMapServer(reader,{storageRoot:root,enableNarratives:true,...options});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body)=>{const r=await fetch(origin+path,{headers,...(body?{method:'POST',body:jsonWire(body)}:{})});return {status:r.status,value:await r.json()};};
 const session=await send('/api/session',{client:'map-workbench'});headers={origin,'content-type':'application/json','x-wls-session':session.value.sessionToken};
 t.after(async()=>{await new Promise(r=>app.server.close(r));if(!options.storageRoot)await rm(root,{recursive:true,force:true});});
 return {send,root,app,session:session.value};
}

test('ordered browser steps retain exact products/cutoffs and restore old revisions with a fresh session',async t=>{
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const {send,root,session}=await server(t,reader);assert(session.capabilities.includes('private-narrative'));
 let current=null,first;
 for(const product of ['corridor','materials']){
  const loaded=await send('/api/projection?'+new URLSearchParams({product,cutoff}));
  assert.equal((await send('/api/saved-view',{projectionId:loaded.value.projection.id,narrative:{title:product,note:'Private '+product},readRequestId:null})).status,200);
  const r=await send('/api/narrative',{action:'append',parentRef:current?.ref??null,title:'Two product investigation'});assert.equal(r.status,200);current=r.value;first??=r.value;
 }
 assert.equal(current.steps.length,2);
 const old=await send('/api/narrative?'+new URLSearchParams({ref:first.ref}));assert.equal(old.value.steps.length,1);
 const fresh=await server(t,reader,{storageRoot:root});
 const restored=await fresh.send('/api/narrative/restore',{ref:first.ref,index:0});assert.equal(restored.status,200);
 assert.equal(restored.value.projection.id,first.steps[0].saved.state.projectionId);assert.equal(restored.value.state.product,'corridor');
 assert.equal(restored.value.saved.narrative.note,'Private corridor');assert.equal(restored.value.state.cutoff,cutoff);
 assert.notEqual(restored.value.state.session,session.state.session);
 const conflict=await send('/api/narrative',{action:'remove',parentRef:first.ref,index:0});assert.equal(conflict.status,400);
 assert.equal((await readNarrative(root)).ref,current.ref);
});

test('recorded narrative reopen calls only retained reads; revocation hides notes and never substitutes data',async t=>{
 let readCalls=0,reopenCalls=0,denied=false,epoch='policy:1',result;
 const projection={id:'projection:retained',admissionRef:'admission:retained',dataMode:'recorded',cutoff,rows:[]};
 const reader={query:async()=>projection,currentPolicyEpoch:async()=>epoch,
  authorizeDelivery:async()=>{if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});},
  retrieval:async raw=>{readCalls++;return result={schema:'wls.retrieval-result.v1',request_id:JSON.parse(raw).request_id,attempt_id:'attempt:original',semantic_snapshot_ref:'snapshot:original',operation_status:'partial',outputs:[{ref:'artifact:original'}]};},
  reopenRetrieval:async()=>{reopenCalls++;return result;}};
 const {send,root}=await server(t,reader,{retrievalPurpose:'fixture:purpose'});
 await send('/api/projection?product=corridor&cutoff='+cutoff);
 const id='web-read:00000000-0000-4000-8000-000000000003';assert.equal((await send('/api/retrieval',{requestId:id,text:'fixture retained search'})).status,200);
 assert.equal((await send('/api/saved-view',{projectionId:projection.id,narrative:{title:'Private title',note:'Do not disclose'},readRequestId:id})).status,200);
 const revision=await send('/api/narrative',{action:'append',parentRef:null,title:'Private title'});assert.equal(revision.status,200);
 const count=readCalls;
 const restored=await send('/api/narrative/restore',{ref:revision.value.ref,index:0});assert.equal(restored.status,200);
 assert.equal(restored.value.result.attempt_id,'attempt:original');assert.equal(readCalls,count);assert(reopenCalls>=3);
 denied=true;epoch='policy:2';
 assert.equal((await send('/api/state')).status,403);
 // After clearing the revoked current view, list can show a neutral unavailable step.
 const blocked=await send('/api/narrative');assert.equal(blocked.status,200);assert.equal(blocked.value.steps[0].status,'unavailable');
 assert(!JSON.stringify(blocked.value).includes('Do not disclose'));assert(!JSON.stringify(blocked.value).includes(projection.id));
 assert.equal((await send('/api/narrative/restore',{ref:revision.value.ref,index:0})).status,403);
 assert.equal(readCalls,count);assert.equal((await readNarrative(root)).ref,revision.value.ref);
});

test('narrative routes require their feature gate and cannot accept arbitrary saved bodies',async t=>{
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const disabled=await server(t,reader,{enableNarratives:false});
 assert(!disabled.session.capabilities.includes('private-narrative'));
 assert.equal((await disabled.send('/api/narrative')).status,400);
 const enabled=await server(t,reader);
 assert.equal((await enabled.send('/api/narrative',{action:'append',parentRef:null,title:'Forged',view:view()})).status,400);
});

test('explicit narrative update pins new annotation revisions while older steps reopen original bytes',async t=>{
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const {send}=await server(t,reader);
 const p=(await send('/api/projection?product=corridor&cutoff='+cutoff)).value.projection;
 const draft={id:'draft:history',parentRevision:null,author:'fixture:author',reason:'Original hypothesis',
  geometry:{type:'Point',coordinates:[-0,42]},frame:'EPSG:4326/lon-lat',evidenceRefs:[p.rows[0].id],status:'draft'};
 const a=await send('/api/annotation',draft);assert.equal(a.status,200);
 assert.equal((await send('/api/saved-view',{projectionId:p.id,narrative:{title:'Original step',note:'Candidate interpretation'},readRequestId:null})).status,200);
 const first=await send('/api/narrative',{action:'append',parentRef:null,title:'Annotation history'});assert.equal(first.status,200);
 const b=await send('/api/annotation',{...draft,parentRevision:0,reason:'Later hypothesis',geometry:{type:'Point',coordinates:[1,43]}});assert.equal(b.status,200);
 const second=await send('/api/narrative',{action:'replace',parentRef:first.value.ref,index:0});assert.equal(second.status,200);
 assert.notEqual(first.value.ref,second.value.ref);
 const old=await send('/api/narrative/restore',{ref:first.value.ref,index:0});assert.equal(old.status,200);
 assert.equal(old.value.annotations[0].assertionId,a.value.assertionId);assert.equal(old.value.annotations[0].reason,'Original hypothesis');
 assert(Object.is(old.value.annotations[0].geometry.coordinates[0],-0));
 const current=await send('/api/narrative/restore',{ref:second.value.ref,index:0});assert.equal(current.status,200);
 assert.equal(current.value.annotations[0].assertionId,b.value.assertionId);assert.equal(current.value.annotations[0].reason,'Later hypothesis');
 assert.deepEqual((await send('/api/narrative?ref='+first.value.ref)).value.steps[0].annotationRefs,[a.value.assertionId]);
});
test('a narrative commit guard blocks head advancement after staging and leaves old bytes intact',async()=>{
 const root=await mkdtemp('/tmp/wls-narrative-guard-');try{
 const first=await reviseNarrative(root,null,append(view('fixture:guard'))),head=await readFile(root+'/narratives/head.json');let checks=0;
 await assert.rejects(reviseNarrative(root,first.ref,append(view('fixture:next')),async()=>{if(++checks===2)throw Error('stale-saved-generation');}),/stale-saved-generation/);
 assert.deepEqual(await readFile(root+'/narratives/head.json'),head);assert.equal((await readNarrative(root)).ref,first.ref);assert(!(await readdir(root+'/narratives')).some(p=>p.endsWith('.tmp')||p==='write.lock'));
 }finally{await rm(root,{recursive:true,force:true});}
});
