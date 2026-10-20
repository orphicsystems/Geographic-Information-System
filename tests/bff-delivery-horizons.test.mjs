/** Authored host-fence regressions; not a production/source qualification. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {writeSaved} from '../services/map-browser-bff/saved-investigation.mjs';
import {reviseNarrative} from '../services/map-browser-bff/narratives.mjs';

const now=Date.parse('2026-10-20T12:00:00Z');
const cutoff='2026-10-19T00:00:00Z';
const permitted=()=>Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});
const projection=id=>({id,admissionRef:'admission:'+id,dataMode:'recorded',cutoff,rows:[]});
const view=p=>({schema:'wls.map-saved-view.v2',state:{product:'corridor',cutoff,projectionId:p.id,selectedId:null,camera:{longitude:-0,latitude:43,zoom:6}},projectionRef:p.admissionRef,dataMode:'recorded',readOnly:true,narrative:{title:'Private '+p.id,note:'Secret '+p.id},read:null});
async function server(t,reader,options={}){
 t.mock.timers.enable({apis:['Date'],now});
 const root=await mkdtemp('/tmp/wls-bff-horizon-');
 const app=createMapServer(reader,{storageRoot:root,initialCutoff:cutoff,...options});
 t.after(async()=>{app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));await rm(root,{recursive:true,force:true});});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+app.server.address().port;
 const boot=await fetch(origin+'/api/session',{method:'POST',headers:{origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap},body:JSON.stringify({client:'map-workbench'})});
 assert.equal(boot.status,200);const session=await boot.json();
 const send=async(path,body)=>{
  const response=await fetch(origin+path,{headers:{origin,'content-type':'application/json','x-wls-session':session.sessionToken},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
  const text=await response.text();return {status:response.status,text,value:JSON.parse(text)};
 };
 return {root,app,send};
}

for(const endpoint of ['/api/findings','/api/analysis','/api/executions']){
 test('inspection keeps its own earlier expiry while view authorization waits: '+endpoint,{timeout:10000},async t=>{
  const p=projection('projection:inspection'),secret={schema:'fixture:private-inspection',value:'Do not disclose this inspection'};
  let afterValue=false;
  const reader={query:async()=>p,currentPolicyEpoch:async()=>'unchanged-policy',
   findingsContext:async()=>secret,analysisContext:async()=>secret,executionContext:async()=>secret,
   authorizeDelivery:async value=>{
    if(value===secret){afterValue=true;return {validUntil:now+10};}
    if(afterValue)t.mock.timers.setTime(now+10);
    return permitted();
   },
  };
  const {send,app}=await server(t,reader);
  assert.equal((await send('/api/projection?product=corridor&cutoff='+cutoff)).status,200);
  const denied=await send(endpoint);assert.equal(denied.status,403);
  assert(!denied.text.includes(secret.value));assert.equal(app.state().projectionId,'unavailable');
 });
}

test('state polling rechecks the original analysis guard and removes it on projection replacement',async t=>{
 const p=projection('projection:analysis-state'),value={schema:'fixture:analysis',private:'Original scoped outcome'};
 let refuse=false,checks=0;
 const reader={query:async()=>p,currentPolicyEpoch:async()=>'unchanged-policy',analysisContext:async()=>value,
  authorizeDelivery:async(v,options)=>{
   if(v===value){checks++;assert(options.signal instanceof AbortSignal);assert(Number.isFinite(options.deadline));
    if(refuse)throw Object.assign(Error('Analysis identity became unavailable'),{code:'rights-blocked'});}
   return permitted();
  }};
 const{send}=await server(t,reader);
 assert.equal((await send('/api/projection?product=corridor&cutoff='+cutoff)).status,200);
 assert.equal((await send('/api/analysis')).status,200);const delivered=checks;
 assert.equal((await send('/api/state')).status,200);assert.equal(checks,delivered+1);
 assert.equal((await send('/api/projection?product=corridor&cutoff='+cutoff)).status,200);
 refuse=true;assert.equal((await send('/api/state')).status,200,'The replacement view has no old analysis guard');
 refuse=false;assert.equal((await send('/api/analysis')).status,200);
 refuse=true;const denied=await send('/api/state');assert.equal(denied.status,403);
 assert(!denied.text.includes(value.private));assert(!denied.text.includes(p.id));
});

test('analysis and state polling budgets start before initial projection authorization',async t=>{
 let tick=100,phase='idle',deadline,initial=false;
 t.mock.method(performance,'now',()=>tick);
 const p=projection('projection:analysis-budget'),value={schema:'fixture:analysis',private:'Bounded original result'};
 const reader={query:async()=>p,currentPolicyEpoch:async()=>'unchanged-policy',
  analysisContext:async(_scope,options)=>{
   assert(initial);assert.equal(options.deadline,deadline);tick+=500;return value;
  },authorizeDelivery:async(v,options)=>{
   if(phase!=='idle'){
    assert(options.signal instanceof AbortSignal);assert.equal(options.deadline,deadline);
    if(v===p&&!initial){initial=true;tick+=500;}
    if(phase==='state'&&v===value)tick=deadline;
   }return permitted();
  }};
 const{send}=await server(t,reader);
 assert.equal((await send('/api/projection?product=corridor&cutoff='+cutoff)).status,200);
 phase='analysis';deadline=tick+8000;assert.equal((await send('/api/analysis')).status,200);
 phase='state';initial=false;deadline=tick+4000;const denied=await send('/api/state');
 assert(initial);assert.equal(denied.status,400);assert(!denied.text.includes(p.id));
});

for(const restore of [false,true]){
 test('saved view retains an earlier grant bound across later projection checks: '+(restore?'restore':'read'),{timeout:10000},async t=>{
  const p=projection('projection:saved');let calls=0;
  const reader={query:async()=>p,currentPolicyEpoch:async()=>'unchanged-policy',authorizeDelivery:async()=>{
   if(++calls===1)return {validUntil:now+10};
   t.mock.timers.setTime(now+10);return permitted();
  }};
  const {root,send}=await server(t,reader);await writeSaved(root,view(p));
  const denied=await send(restore?'/api/saved-view/restore':'/api/saved-view',restore?{}:undefined);
  assert.equal(denied.status,403);assert(!denied.text.includes('Secret '+p.id));assert(!denied.text.includes(p.id));
 });
}

test('final response fence checks rights after synchronous session-clock preparation',{timeout:10000},async t=>{
 const p=projection('projection:final');let armed=false,advanceOnClock=false;
 const reader={query:async()=>p,currentPolicyEpoch:async()=>'unchanged-policy',authorizeDelivery:async()=>{
  if(armed){advanceOnClock=true;return {validUntil:now+10};}return permitted();
 }};
 const {send}=await server(t,reader,{clock:()=>{if(advanceOnClock)t.mock.timers.setTime(now+10);return now;}});
 assert.equal((await send('/api/projection?product=corridor&cutoff='+cutoff)).status,200);
 armed=true;const denied=await send('/api/state');assert.equal(denied.status,403);assert(!denied.text.includes(p.id));
});

test('an expired earlier narrative step is hidden while independently permitted steps survive',{timeout:10000},async t=>{
 const first=projection('projection:first-secret'),second=projection('projection:second-visible');let firstChecks=0;
 const reader={currentPolicyEpoch:async()=>'unchanged-policy',query:async parameters=>{
  if(parameters.get('snapshot')===first.id)return first;
  t.mock.timers.setTime(now+10);return second;
 },authorizeDelivery:async value=>value===first&&++firstChecks===1?{validUntil:now+10}:permitted()};
 const {root,send}=await server(t,reader,{enableNarratives:true});
 let revision=await reviseNarrative(root,null,{action:'append',title:'Private combined title',view:view(first),annotations:[]});
 revision=await reviseNarrative(root,revision.ref,{action:'append',title:'Private combined title',view:view(second),annotations:[]});
 const read=await send('/api/narrative');assert.equal(read.status,200);
 assert.equal(read.value.steps[0].status,'unavailable');assert.equal(read.value.steps[1].status,'available');
 assert(!read.text.includes(first.id));assert(!read.text.includes('Private combined title'));
 assert(read.text.includes(second.id));
});
