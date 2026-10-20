import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
async function fixture(t){
 const {scope,graph,detail}=corpus;let denied=false,hook=null,held=null;
 const original=new WeakSet(),calls=[],projection={id:'fixture:graph-view',releaseRef:'fixture:release',
  admissionRef:scope.projectionRef,cutoff:scope.cutoff,inputCutoff:scope.inputCutoff,dataMode:'recorded',rows:[]};
 const reader={hasDomainGraphPins:true,query:async params=>({...projection,cutoff:params.get('cutoff')}),
  currentPolicyEpoch:async()=>'policy:fixture',
  async authorizeDelivery(value,options){
   if(hook)await hook(value,options);
   if(denied&&original.has(value))throw Object.assign(Error('revoked'),{code:'rights-blocked'});
   calls.push({kind:'guard',value,options});return {validUntil:Date.now()+60000};
  },
  async domainContext(args,options){
   calls.push({kind:'read',args,options});
   if(held){const h=held;held=null;h.arrive();await h.wait;}
   const v=structuredClone(args.ref?detail:graph);original.add(v);return v;
  }};
 const app=createMapServer(reader,{initialCutoff:scope.cutoff});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>app.server.close(r)));
 const origin='http://127.0.0.1:'+app.server.address().port;
 let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body)=>{const r=await fetch(origin+path,{headers,...(body===undefined?{}:{method:'POST',body:jsonWire(body)})});return {status:r.status,value:await r.json()};};
 const session=await send('/api/session',{client:'map-workbench'});assert(session.value.capabilities.includes('retained-domain-graph'));
 headers={origin,'content-type':'application/json','x-wls-session':session.value.sessionToken};
 const load=()=>send('/api/projection?'+new URLSearchParams({product:scope.product,cutoff:scope.cutoff}));
 await load();
 return {send,load,calls,deny(){denied=true;},hook(fn){hook=fn;},
  hold(){let arrive,release;const arrived=new Promise(r=>arrive=r),wait=new Promise(r=>release=r);held={arrive,wait};return {arrived,release};}};
}
const record='/api/domain-record?ref='+encodeURIComponent(corpus.detail.record.id);
test('browser graph inspection requires its full delivered original graph and retains that broad guard',async t=>{
 const f=await fixture(t);assert.equal((await f.send(record)).status,400);
 assert.equal((await f.send('/api/domain-graph')).status,200);
 assert.equal((await f.send(record)).status,200);
 f.calls.length=0;assert.equal((await f.send('/api/state')).status,200);
 assert(f.calls.some(c=>c.kind==='guard'&&c.value.schema==='wls.domain-graph.v1'));
 assert(!f.calls.some(c=>c.kind==='guard'&&c.value.schema==='wls.domain-graph-record.v1'));
 for(const path of ['/api/domain-graph?execute=true',record+'&ref=other','/api/domain-record?ref=fixture:outside'])
  assert.equal((await f.send(path)).status,400);
 f.deny();assert.equal((await f.send('/api/state')).status,403);
});
test('graph read and every delivery fence share one bounded deadline',async t=>{
 const f=await fixture(t);f.calls.length=0;assert.equal((await f.send('/api/domain-graph')).status,200);
 const read=f.calls.find(c=>c.kind==='read');assert(read.options.signal instanceof AbortSignal);
 assert(Number.isFinite(read.options.deadline));assert(f.calls.every(c=>c.options?.deadline===read.options.deadline));
});
test('late graph response cannot overwrite a newly committed view',async t=>{
 const f=await fixture(t),h=f.hold(),pending=f.send('/api/domain-graph');await h.arrived;
 await f.load();h.release();assert.equal((await pending).status,400);assert.equal((await f.send(record)).status,400);
});
test('late record response cannot overwrite a newly delivered graph selection',async t=>{
 const f=await fixture(t);await f.send('/api/domain-graph');const h=f.hold(),pending=f.send(record);await h.arrived;
 assert.equal((await f.send('/api/domain-graph')).status,200);h.release();assert.equal((await pending).status,400);
});
test('graph-specific rights loss between record read and delivery removes the retained view',async t=>{
 const f=await fixture(t);await f.send('/api/domain-graph');
 f.hook(v=>{if(v.schema==='wls.domain-graph-record.v1')f.deny();});
 assert.equal((await f.send(record)).status,403);assert.equal((await f.send('/api/state')).value.state.projectionId,'unavailable');
});
