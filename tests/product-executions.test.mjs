import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {executionHistory,executionDetail} from '../contracts/map-workbench/executions.ts';
const at='2026-10-19T01:00:00Z',purpose='fixture:execution-inspection',authority='fixture:execution-reviewer';
const conditions=['Authored test scope only; no real source qualification or physical acceptance.'];
test('actual admitted terminal product history is scoped, immutable and read-only across restart',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-product-executions-');let ledger=await openLedger(root),web;
 const doc=(id,kind,value,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  const raw=await readFile('fixtures/recorded-source/eccc-water.json'),capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:at,artifactDigest:sha(raw)};
  await doc('fixture:source','wls:collector-document',raw,{capture});await doc('fixture:terms','wls:source-terms',{terms:'Authored declarations only.'});
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc('fixture:rights','wls:rights-qualification',{sourceId:'eccc-water',allowedProducts:['corridor'],allowedPurposes:[purpose,'fixture:other-purpose'],gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))});
  const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
  const metadata={rawRecordRef:'fixture:source',qualificationRecordRef:'fixture:rights',sourceId:'eccc-water'};
  await doc('fixture:rows','wls:normalized-source-rows',normalized,metadata);
  await doc('fixture:other-rows','wls:normalized-source-rows',normalized,metadata);
  const args={inputRefs:['fixture:rows'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,purpose,authority,conditions};
  const first=await analyzeRetained(ledger,args),second=await analyzeRetained(ledger,{...args,parameters:{...args.parameters,route_nodes:['402']}});
  const failed=await analyzeRetained(ledger,{...args,parameters:{...args.parameters,unknown_parameter:true}});
  assert.equal(first.status,'completed');assert.equal(second.status,'completed');assert.equal(failed.status,'refused');assert.equal(failed.disposition,'failed');
  const cancelled=await analyzeRetained(ledger,{...args,signal:AbortSignal.abort()});assert.equal(cancelled.disposition,'cancelled');
  const otherPurpose=await analyzeRetained(ledger,{...args,purpose:'fixture:other-purpose'});
  const otherInputs=await analyzeRetained(ledger,{...args,inputRefs:['fixture:other-rows']});
  await retainProjection(ledger,{id:'fixture:projection',occurrenceRef:second.id,inputRefs:args.inputRefs,product:'corridor',inputCutoff:at,authority,conditions});
  const scope={product:'corridor',projectionRef:'fixture:projection',cutoff:new Date(Date.now()+1000).toISOString()};
  const makeReader=()=>recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'},purpose});
  let reader=makeReader();const count=(await ledger.list()).length;
  const history=await reader.executionContext(scope);assert.equal(history.entries.length,4);
  assert.equal(history.entries.filter(e=>e.currentProjection).length,1);
  assert.deepEqual(new Set(history.entries.map(e=>e.occurrenceRef)),new Set([first.id,second.id,failed.id,cancelled.id]));
  const detail=await reader.executionContext(scope,{ref:first.id});assert.equal(detail.entry.executionId,first.occurrence.execution.execution_id);assert.equal(detail.entry.resultRef,first.occurrence.result.result_id);
  const clientScope={...scope,inputCutoff:at},client=executionHistory(history,clientScope),selected=client.entries.find(e=>e.occurrenceRef===first.id);
  assert.equal(executionDetail(detail,clientScope,selected).executionId,detail.entry.executionId);
  assert.throws(()=>executionDetail(detail,{...clientScope,cutoff:at},selected),/view_binding/);
  const changed=structuredClone(detail);changed.entry.progress.fraction=1;assert.throws(()=>executionDetail(changed,clientScope,selected),/progress/);
  assert.equal(detail.entry.resourcePolicy.cpu_seconds,10);assert.deepEqual(detail.entry.parameters,first.occurrence.execution.parameters);assert.equal(detail.entry.physicalAcceptance,'not-established');
  for(const ref of [failed.id,cancelled.id]){const e=(await reader.executionContext(scope,{ref})).entry;assert.equal(e.nativeStatus,'refused');assert.equal(e.resultRef,null);assert.equal(e.resourcePolicy,null);assert.equal(e.workerReceipt,null);assert.equal(e.output,null);}
  for(const ref of [otherPurpose.id,otherInputs.id,'unissued:reference'])await assert.rejects(reader.executionContext(scope,{ref}),/reference-unavailable/);
  await assert.rejects(reader.executionContext({...scope,projectionRef:'unrelated'}),e=>e.code==='unavailable');
  await assert.rejects(reader.executionContext({...scope,cutoff:at}),e=>e.code==='unavailable');
  await assert.rejects(reader.executionContext(scope,{signal:AbortSignal.abort()}),/cancelled/);
  let reads=0;
  const counted=recordedReader({...ledger,read:async(...args)=>{reads++;return ledger.read(...args);}},{projectionRefs:{corridor:'fixture:projection'},purpose});
  await assert.rejects(counted.executionContext(scope,{signal:AbortSignal.abort()}),/cancelled/);
  assert.equal(reads,0,'An already cancelled read stops before Ledger preflight or normalization');
  const cancellation=new AbortController(),scanned=[];
  const revocations=['fixture:scan-first','fixture:scan-second'].map(id=>({id,kind:'wls:rights-revocation',availableAt:at,admittedAt:at}));
  const midRead=recordedReader({...ledger,list:async()=>[...await ledger.list(),...revocations],read:async id=>{
   scanned.push(id);if(id==='fixture:scan-first'){cancellation.abort();return {bytes:Buffer.from('{"qualificationRef":"unrelated"}')};}
   if(id==='fixture:scan-second')throw Error('CANCELLED_SCAN_CONTINUED');return ledger.read(id);
  }},{projectionRefs:{corridor:'fixture:projection'},purpose});
  await assert.rejects(midRead.executionContext(scope,{signal:cancellation.signal}),/cancelled/);
  assert(scanned.includes('fixture:scan-first'));assert(!scanned.includes('fixture:scan-second'),'Cancellation inside rights scanning stops before the next Ledger read');
  assert.equal((await ledger.list()).length,count,'Inspection appends no attempt, result, admission or journal');
  await ledger.close();ledger=await openLedger(root);reader=makeReader();
  const reopened=await reader.executionContext(scope);assert.deepEqual(reopened.entries,history.entries);
  web=createMapServer(reader,{initialCutoff:scope.cutoff});await new Promise(r=>web.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+web.server.address().port;
  const boot=await(await fetch(origin+'/api/session',{method:'POST',headers:{origin,'content-type':'application/json','x-wls-bootstrap':web.bootstrap},body:JSON.stringify({client:'map-workbench'})})).json();
  const headers={'x-wls-session':boot.sessionToken},get=p=>fetch(origin+p,{headers});
  assert.equal((await get('/api/projection?'+new URLSearchParams({product:scope.product,cutoff:scope.cutoff}))).status,200);
  const response=await get('/api/executions');assert.equal(response.status,200);assert.equal((await response.json()).entries.length,4);
  assert.equal((await get('/api/execution?'+new URLSearchParams({ref:first.id}))).status,200);
  assert.equal((await get('/api/execution?ref='+encodeURIComponent(first.id)+'&ref='+encodeURIComponent(second.id))).status,400);
  assert.equal((await get('/api/execution?ref='+encodeURIComponent(otherPurpose.id))).status,400);
  assert.equal((await ledger.list()).length,count);
  // A separately admitted document cannot relabel an existing native occurrence.
  const retained=await ledger.read(first.id);
  await doc('wls:ncp:execution-'+'a'.repeat(32),'wls:ncp-occurrence',retained.bytes,retained.row.data.candidate.assertion.metadata);
  await assert.rejects(reader.executionContext(scope),/native-binding/);
  await retainProjection(ledger,{id:'fixture:bad-projection',occurrenceRef:'wls:ncp:execution-'+'a'.repeat(32),inputRefs:args.inputRefs,product:'corridor',inputCutoff:at,authority,conditions});
  const badReader=recordedReader(ledger,{projectionRefs:{corridor:'fixture:bad-projection'},purpose});
  await assert.rejects(badReader.executionContext({...scope,projectionRef:'fixture:bad-projection',cutoff:new Date(Date.now()+1000).toISOString()},{ref:first.id}),/native-binding/,'Older detail still validates the displayed projection occurrence');
  await doc('fixture:revocation','wls:rights-revocation',{qualificationRef:'fixture:rights'});
  await assert.rejects(reader.authorizeDelivery(reopened),e=>e.code==='rights-blocked');
  const denied=await get('/api/executions');assert.equal(denied.status,403);assert.equal((await denied.json()).code,'access-revoked');
 }finally{if(web?.server.listening)await new Promise(r=>web.server.close(r));await ledger.close();await rm(root,{recursive:true,force:true});}
});

for(const endpoint of ['/api/analysis','/api/findings','/api/executions','/api/execution?ref=fixture:occurrence']){
 test('final delivery fences session and view after authorization: '+endpoint,async()=>{
  let time=0,hold=false,entered,release;
  const projection={id:'projection:inspection',admissionRef:'fixture:projection',dataMode:'recorded',cutoff:at,rows:[]},value={schema:'fixture:inspection',private:'retained private outcome'};
  const reader={query:async()=>projection,currentPolicyEpoch:async()=>'fixture:inspection-policy',analysisContext:async()=>value,findingsContext:async()=>value,executionContext:async()=>value,authorizeDelivery:async v=>{if(v===value&&hold){entered();await new Promise(r=>release=r);}return Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});}};
  const app=createMapServer(reader,{clock:()=>time,sessionTtlMs:1000});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
  try{
   const boot=await(await fetch(origin+'/api/session',{method:'POST',headers:{origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap},body:JSON.stringify({client:'map-workbench'})})).json();
   const headers={'x-wls-session':boot.sessionToken},get=p=>fetch(origin+p,{headers});
   const loaded=await(await get('/api/projection?product=corridor&cutoff='+at)).json();
   hold=true;const waiting=new Promise(r=>entered=r),pending=get(endpoint);await waiting;time=1001;release();
   const expired=await pending;assert.equal(expired.status,400);assert.equal((await expired.json()).code,'session-expired-or-absent');
   time=0;const waitingAgain=new Promise(r=>entered=r),stale=get(endpoint);await waitingAgain;
   const s=loaded.state,event={schema:'wls.map-time-event.v1',requestId:'fixture:advance',session:s.session,generation:s.generation+1,capability:'view',origin:'web',action:'set-cutoff',payload:{cutoff:'2026-10-19T02:00:00Z',mode:'system-available-as-of'}};
   assert.equal((await fetch(origin+'/api/event',{method:'POST',headers:{...headers,origin,'content-type':'application/json'},body:JSON.stringify(event)})).status,200);
   release();const refused=await stale;assert.equal(refused.status,400);assert.equal((await refused.json()).code,'stale-inspection-view');
   await get('/api/projection?product=corridor&cutoff='+at);
   const cameraWaiting=new Promise(r=>entered=r),sameScope=get(endpoint);await cameraWaiting;
   const current=app.state(),camera={...event,schema:'wls.map-event.v1',requestId:'fixture:camera',generation:current.generation+1,action:'camera',payload:{longitude:1,latitude:1,zoom:2}};
   assert.equal((await fetch(origin+'/api/event',{method:'POST',headers:{...headers,origin,'content-type':'application/json'},body:JSON.stringify(camera)})).status,200);
   release();const stable=await sameScope;assert.equal(stable.status,200);assert.equal((await stable.json()).private,value.private,'Presentation changes preserve an otherwise identical authorized read scope');
  }finally{release?.();await new Promise(r=>app.server.close(r));}
 });
}
