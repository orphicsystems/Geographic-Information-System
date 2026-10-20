/** Bounded opaque choice and current-status transport checks.
 * The small trusted-host fixture follows asset-transport.test.mjs because its
 * helpers are private. These tests qualify transport behavior, not Ledger/NCP. */
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
 createAssetTransport,AssetTransportError,assetTransportLimits as limits,
} from '../services/map-browser-bff/assets.mjs';
import {digest} from '../contracts/codec.ts';

const test=(name,fn)=>nodeTest(name,{timeout:10000},fn);
const sha=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex');
const copy=structuredClone;
const WALL=Date.parse('2026-10-20T00:00:00Z');
const PURPOSE='fixture:asset-inspection';
const SOURCE_AT='2026-10-19T01:00:00Z';
const INPUT_AT='2026-10-19T02:00:00Z';
const RESULT_AT='2026-10-19T03:00:00Z';
const VIEW_AT='2026-10-19T04:00:00Z';
const SCHEMA={
 list:'wls.retained-spatial-asset-choices.v1',
 handle:'wls.spatial-asset-handle.v1',
 status:'wls.spatial-asset-status.v1',
};
const scope=()=>({
 purpose:PURPOSE,
 projection:{product:'corridor',cutoff:VIEW_AT,projectionId:'projection:fixture',
  projectionRef:'fixture:projection',dataMode:'recorded'},
 comparison:null,
});
const deferred=()=>{
 let resolve,reject;
 const promise=new Promise((a,b)=>{resolve=a;reject=b;});
 return {promise,resolve,reject};
};
const refusal=(code,status)=>error=>{
 assert(error instanceof AssetTransportError);
 assert.equal(error.code,code);
 if(status!==undefined)assert.equal(error.status,status);
 return true;
};
async function refuses(action,code,status){
 await assert.rejects(async()=>{await action();},refusal(code,status));
}
function asset(number){
 const bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[
  {type:'Feature',id:'point-'+number,geometry:{type:'Point',coordinates:[1,0]},
   properties:{label:'fixture '+number}},
 ]}));
 const executionId='execution-'+number.toString(16).padStart(32,'0');
 const occurrenceRef='wls:ncp:'+executionId;
 return {occurrenceRef,bytes,allowed:true,descriptor:{
  schema:'wls.retained-spatial-source-asset.v1',representation:'original-retained-source',
  source:{ref:'fixture:source-'+number,digest:sha(bytes),byteLength:bytes.length,
   mediaType:'application/geo+json',profile:'wls:retained-point-geojson-small.v1',
   clocks:{publishedAt:SOURCE_AT,capturedAt:SOURCE_AT,availableAt:SOURCE_AT,admittedAt:SOURCE_AT},
   observationTime:null},
  request:{ref:'fixture:request-'+number,digest:sha(Buffer.from('request '+number)),
   inputCutoff:INPUT_AT,purpose:PURPOSE},
  execution:{occurrenceRef,occurrenceDigest:sha(Buffer.from('occurrence '+number)),
   executionId,resultId:'result-'+(1000+number).toString(16).padStart(32,'0'),
   resultDigest:sha(Buffer.from('result '+number)),operation:'wls.geo.read-features.v1',
   createdAt:'2026-10-19T03:00:00.123456+00:00',availableAt:RESULT_AT,admittedAt:RESULT_AT},
  frame:{horizontalCrs:'EPSG:4326',axisOrder:'longitude,latitude',coordinateUnits:'degree',
   verticalDatum:null,transformation:null},
  spatial:{kind:'points',sourceFeatureCount:1},
  selection:{bbox:[0,-1,2,1],fields:['label']},
  limitations:[
   'Delivers the complete original source; selection metadata describes the retained computation.',
   'Retention, hashes and completed computation do not establish physical truth.',
  ],
 }};
}
function host(t){
 const state={wall:WALL,mono:0,rightsExpiresAt:WALL+3600000,viewExpiresAt:WALL+3600000,
  records:new Map(),pins:[],guards:new WeakMap(),live:new Set(),hooks:{},
  sent:[],events:[],resolveRefs:[],authorizations:0,lists:0,contexts:0,reads:new Map(),
  pending:new Set(),releases:[]};
 const context={session:{},expiresAt:WALL+3600000,scope:scope(),connected:true,camera:0};
 state.live.add(context.session);
 function track(promise){
  state.pending.add(promise);
  promise.then(()=>state.pending.delete(promise),()=>state.pending.delete(promise));
  return promise;
 }
 function guard(ctx,descriptor,key){
  const binding=state.guards.get(key);
  assert(binding,'The original private authorization key must survive transport cloning');
  assert.equal(binding.session,ctx.session);
  assert.equal(binding.scopeDigest,digest(ctx.scope));
  assert.equal(binding.descriptorDigest,digest(descriptor));
  assert(Object.isFrozen(descriptor));
  const record=state.records.get(binding.ref);
  if(!record?.allowed)throw new AssetTransportError('rights-blocked',403);
  return record;
 }
 const callbacks={
  inspectContext(ctx){
   state.contexts++;
   assert(state.live.has(ctx.session));
   assert(ctx.connected);
   state.hooks.inspectContext?.(ctx);
   return {session:ctx.session,expiresAt:ctx.expiresAt,scope:ctx.scope};
  },
  async listChoices(ctx,options){
   state.lists++;state.events.push('list:start');
   assert(options.signal instanceof AbortSignal);
   assert(Number.isFinite(options.deadline));
   const replacement=await state.hooks.list?.(ctx,options);
   state.events.push('list:end');
   return replacement??{scope:copy(ctx.scope),occurrenceRefs:[...state.pins],
    validUntil:state.viewExpiresAt};
  },
  async resolve(ctx,ref,options){
   state.resolveRefs.push(ref);state.events.push('resolve:start');
   assert(options.signal instanceof AbortSignal);
   assert(Number.isFinite(options.deadline));
   await state.hooks.resolve?.(ctx,ref,options);
   const record=state.records.get(ref);
   assert(record,'The trusted resolver accepts only its private record allowlist');
   const authorization=Object.freeze({});
   state.guards.set(authorization,{session:ctx.session,scopeDigest:digest(ctx.scope),
    descriptorDigest:digest(record.descriptor),ref});
   state.events.push('resolve:end');
   return {descriptor:record.descriptor,authorization};
  },
  async authorize(ctx,descriptor,key,options){
   guard(ctx,descriptor,key);state.authorizations++;state.events.push('authorize:start');
   assert(options.signal instanceof AbortSignal);
   await state.hooks.authorize?.(ctx,descriptor,key,options);
   guard(ctx,descriptor,key);state.events.push('authorize:end');
   return {validUntil:state.rightsExpiresAt};
  },
  async readBytes(ctx,descriptor,key,options){
   const record=guard(ctx,descriptor,key);
   assert.equal(options.maxBytes,limits.sourceBytes);
   state.reads.set(record.occurrenceRef,(state.reads.get(record.occurrenceRef)??0)+1);
   return Buffer.from(record.bytes);
  },
  send(ctx,response,options){
   assert(options.signal instanceof AbortSignal);
   assert(options.validUntil>state.wall);
   assert(options.deadline>state.mono);
   state.sent.push({context:ctx,...response,options});state.events.push('send');
   return state.hooks.send?.(ctx,response,options)??{finished:Promise.resolve()};
  },
  wallClock:()=>state.wall,
  monotonicClock:()=>state.mono,
 };
 const transport=createAssetTransport(callbacks);
 t.after(async()=>{
  transport.close();
  for(const release of state.releases)release.resolve();
  await Promise.allSettled([...state.pending]);
 });
 async function response(ctx,schema,operation){
  const before=state.sent.length;
  await track(operation());
  const sent=state.sent.slice(before).find(row=>row.context===ctx&&row.body?.schema===schema);
  assert(sent,'The successful operation must commit its expected JSON response');
  return sent.body;
 }
 return {
  state,context,callbacks,transport,track,
  add(number){const record=asset(number);state.records.set(record.occurrenceRef,record);return record;},
  pin(...records){state.pins=records.map(record=>record.occurrenceRef);},
  advance(ms){state.wall+=ms;state.mono+=ms;},
  other(){const ctx={...context,session:{},scope:copy(context.scope)};state.live.add(ctx.session);return ctx;},
  gate(){const entered=deferred(),release=deferred();state.releases.push(release);return {entered,release};},
  reads(record){return state.reads.get(record.occurrenceRef)??0;},
  list(ctx=context){return response(ctx,SCHEMA.list,()=>transport.list(ctx));},
  issue(record,ctx=context){return response(ctx,SCHEMA.handle,()=>transport.issue(ctx,record.occurrenceRef));},
  choice(choice,ctx=context){return response(ctx,SCHEMA.handle,()=>transport.issueChoice(ctx,choice));},
  status(handle,ctx=context){return response(ctx,SCHEMA.status,()=>transport.status(ctx,handle));},
  serve(handle,ctx=context){return track(transport.serve(ctx,handle));},
 };
}

test('configured choices expose only opaque selectors and do not qualify source access',async t=>{
 const h=host(t),a=h.add(1),b=h.add(2);h.pin(a,b);b.allowed=false;
 const listed=await h.list();
 assert.deepEqual(Object.keys(listed).sort(),['choices','expiresAt','schema','scope']);
 assert.equal(listed.schema,SCHEMA.list);assert.equal(digest(listed.scope),digest(h.context.scope));
 assert.equal(listed.choices.length,2);
 for(const [index,choice] of listed.choices.entries()){
  assert.deepEqual(Object.keys(choice).sort(),['choice','ordinal']);
  assert.match(choice.choice,/^choice_[A-Za-z0-9_-]{43}$/);
  assert.equal(choice.ordinal,index+1);
 }
 assert.notEqual(listed.choices[0].choice,listed.choices[1].choice);
 const wire=JSON.stringify(listed);
 for(const record of [a,b]){
  assert(!wire.includes(record.occurrenceRef));
  assert(!wire.includes(record.descriptor.source.ref));
  assert(!wire.includes(record.descriptor.source.digest));
 }
 assert.deepEqual(h.state.resolveRefs,[]);assert.equal(h.state.authorizations,0);
 assert.equal(h.state.reads.size,0);
 const issued=await h.choice(listed.choices[0].choice);
 assert.equal(issued.descriptor.execution.occurrenceRef,a.occurrenceRef);
 assert.deepEqual(h.state.resolveRefs,[a.occurrenceRef]);
 await refuses(()=>h.choice(listed.choices[1].choice),'rights-blocked',403);
 assert.equal(h.state.sent.filter(row=>row.body?.schema===SCHEMA.handle).length,1);
});

test('empty configured choices remain empty and do not discover retained records',async t=>{
 const h=host(t);h.add(1);
 const listed=await h.list();
 assert.deepEqual(listed.choices,[]);
 assert.deepEqual(h.state.resolveRefs,[]);assert.equal(h.state.authorizations,0);
});

test('choice quota is global across sessions and repeated listing consumes no extra entries',async t=>{
 const h=host(t),records=Array.from({length:16},(_,index)=>h.add(index+1));
 h.pin(...records);
 const first=await h.list(),same=await h.list(),other=h.other();
 assert.equal(limits.choices,16);
 assert.deepEqual(same,first);
 await refuses(()=>h.list(other),'asset-choice-budget',429);
 assert.deepEqual(h.state.resolveRefs,[]);
 h.transport.invalidateSession(h.context.session);
 const next=await h.list(other);
 assert.equal(next.choices.length,16);
 assert(next.choices.every(item=>!first.choices.some(old=>old.choice===item.choice)));
 await refuses(()=>h.choice(first.choices[0].choice),'asset-choice-unavailable',410);
});

test('choice refresh preserves fixed expiry and monotonic expiry survives wall rollback',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 const first=await h.list();h.advance(1000);
 const refreshed=await h.list();
 assert.deepEqual(refreshed,first);
 h.state.wall-=3600000;h.state.mono=limits.choiceTtlMs;
 await refuses(()=>h.choice(first.choices[0].choice),'asset-choice-unavailable',410);
 assert.deepEqual(h.state.resolveRefs,[]);
 const renewed=await h.list();
 assert.notEqual(renewed.choices[0].choice,first.choices[0].choice);
});

test('a shorter view horizon replaces choices without reusing their later advertised expiry',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 const first=await h.list();
 h.state.viewExpiresAt=h.state.wall+20000;
 const shorter=await h.list();
 assert.equal(shorter.expiresAt,new Date(h.state.viewExpiresAt).toISOString());
 assert.notEqual(shorter.choices[0].choice,first.choices[0].choice);
 await refuses(()=>h.choice(first.choices[0].choice),'asset-choice-unavailable',410);
 assert.deepEqual(h.state.resolveRefs,[]);
 await h.choice(shorter.choices[0].choice);
});

test('choice lookup binds actual session and every view scope field before source resolution',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 const {choices:[selected]}=await h.list();
 await refuses(()=>h.choice(selected.choice,h.other()),'asset-choice-unavailable',410);
 for(const mutate of [
  value=>value.purpose='fixture:other-purpose',
  value=>value.projection.product='materials',
  value=>value.projection.cutoff='2026-10-19T05:00:00Z',
  value=>value.projection.projectionId='projection:replacement',
  value=>value.projection.projectionRef='fixture:replacement',
  value=>value.comparison={...value.projection,projectionRef:'fixture:comparison'},
 ]){
  const wrong={...h.context,scope:copy(h.context.scope)};mutate(wrong.scope);
  await refuses(()=>h.choice(selected.choice,wrong),'asset-choice-unavailable',410);
 }
 assert.deepEqual(h.state.resolveRefs,[]);
 h.context.camera++;
 await h.choice(selected.choice);
 assert.deepEqual(h.state.resolveRefs,[record.occurrenceRef],
  'Wrong-session and wrong-scope attempts must preserve the legitimate selector');
});

for(const change of ['expires','is replaced']){
 test(`a choice that ${change} during a held resolver cannot create an undisclosed handle`,async t=>{
  const h=host(t),record=h.add(1);h.pin(record);
  const selected=(await h.list()).choices[0].choice,gate=h.gate();
  if(change==='expires')h.advance(limits.choiceTtlMs-1);
  h.state.hooks.resolve=async()=>{gate.entered.resolve();await gate.release.promise;};
  const pending=h.track(h.transport.issueChoice(h.context,selected));
  await gate.entered.promise;
  if(change==='expires')h.advance(1);
  else{
   h.state.viewExpiresAt=h.state.wall+20000;
   const replacement=await h.list();
   assert.notEqual(replacement.choices[0].choice,selected);
  }
  gate.release.resolve();
  await refuses(()=>pending,'asset-choice-unavailable',410);
  assert.equal(h.state.sent.filter(row=>row.body?.schema===SCHEMA.handle).length,0);
  delete h.state.hooks.resolve;
  // Fill every handle slot with OTHER records. A leaked undisclosed handle for
  // record 1 would make the final successful issue below fail one slot early.
  for(let index=0;index<limits.handles;index++)await h.issue(h.add(index+2));
  await refuses(()=>h.issue(h.add(1000)),'asset-handle-budget',429);
 });
}

test('a replaced choice cannot retire a previously issued handle while its resolver is held',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 const original=await h.issue(record),selected=(await h.list()).choices[0].choice,gate=h.gate();
 h.state.hooks.resolve=async()=>{gate.entered.resolve();await gate.release.promise;};
 const pending=h.track(h.transport.issueChoice(h.context,selected));
 await gate.entered.promise;
 h.state.rightsExpiresAt=h.state.wall+10000;
 h.state.viewExpiresAt=h.state.wall+20000;
 await h.list();gate.release.resolve();
 await refuses(()=>pending,'asset-choice-unavailable',410);
 delete h.state.hooks.resolve;h.state.rightsExpiresAt=WALL+3600000;
 assert.equal((await h.status(original.handle)).handle,original.handle);
});

test('list expiry during the final synchronous context check is 410 rather than rights revocation',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 await h.list();h.advance(limits.choiceTtlMs-1);
 const before=h.state.sent.length;let afterList=0;
 h.state.hooks.inspectContext=()=>{
  // After this list callback: callback-return fence, validated-result fence,
  // then synchronous commit. Cross the old selector TTL only in that last check.
  if(h.state.events.at(-1)==='list:end'&&++afterList===3)h.advance(1);
 };
 await refuses(()=>h.list(),'asset-choice-unavailable',410);
 assert.equal(afterList,3);
 assert.equal(h.state.sent.length,before);
 assert(h.state.wall<h.state.viewExpiresAt,'Actual view permission remains current');
});

test('choice issuance uses one permit and can proceed beside one unfinished status response',async t=>{
 const h=host(t),record=h.add(1);h.pin(record);
 const selected=(await h.list()).choices[0].choice,issued=await h.issue(record),gate=h.gate();
 h.state.hooks.send=(_ctx,response)=>{
  if(response.body?.schema!==SCHEMA.status)return {finished:Promise.resolve()};
  gate.entered.resolve();return {finished:gate.release.promise};
 };
 const pending=h.track(h.transport.status(h.context,issued.handle));
 await gate.entered.promise;
 assert.equal((await h.choice(selected)).descriptor.execution.occurrenceRef,record.occurrenceRef);
 gate.release.resolve();await pending;
});

test('status reauthorizes without resolving, reading bytes, or changing immutable handle expiry',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 const resolves=h.state.resolveRefs.length,checks=h.state.authorizations;
 h.advance(1000);
 const status=await h.status(issued.handle);
 assert.deepEqual(status,{schema:SCHEMA.status,handle:issued.handle,expiresAt:issued.expiresAt,
  scope:issued.scope,descriptorDigest:issued.descriptorDigest});
 assert.equal(h.state.resolveRefs.length,resolves);
 assert.equal(h.state.authorizations,checks+1);
 assert.equal(h.reads(record),0);
 await h.serve(issued.handle);assert.equal(h.reads(record),1);
});

test('status does not touch byte-cache LRU or create a cache hit',async t=>{
 const h=host(t),records=[],handles=[];
 for(let index=0;index<limits.cacheEntries+1;index++){
  const record=h.add(index+1);records.push(record);handles.push((await h.issue(record)).handle);
 }
 for(let index=0;index<limits.cacheEntries;index++)await h.serve(handles[index]);
 const resolves=h.state.resolveRefs.length,reads=h.reads(records[0]);
 await h.status(handles[0]);
 assert.equal(h.state.resolveRefs.length,resolves);assert.equal(h.reads(records[0]),reads);
 await h.serve(handles.at(-1));await h.serve(handles[0]);
 assert.equal(h.reads(records[0]),2,'Status must not rescue the oldest disposable byte entry');
});

test('status lookup refuses another session or comparison before authorization',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),checks=h.state.authorizations;
 await refuses(()=>h.status(issued.handle,h.other()),'asset-handle-unavailable',410);
 const wrong={...h.context,scope:copy(h.context.scope)};
 wrong.scope.comparison={...wrong.scope.projection,projectionRef:'fixture:comparison'};
 await refuses(()=>h.status(issued.handle,wrong),'asset-handle-unavailable',410);
 assert.equal(h.state.authorizations,checks);
 await h.status(issued.handle);
});

test('status cannot use an earlier byte-cache grant after current source access is refused',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 await h.serve(issued.handle);record.allowed=false;
 const before=h.state.sent.length,resolves=h.state.resolveRefs.length;
 await refuses(()=>h.status(issued.handle),'rights-blocked',403);
 assert.equal(h.state.sent.length,before);assert.equal(h.reads(record),1);
 assert.equal(h.state.resolveRefs.length,resolves);
});

test('two status responses retain shared capacity through finish and explicit invalidation',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),entered=deferred();
 h.pin(record);
 const finishes=[deferred(),deferred()];h.state.releases.push(...finishes);
 const signals=[];let committed=0;
 h.state.hooks.send=(_ctx,response,{signal,validUntil,deadline})=>{
  assert.equal(response.body?.schema,SCHEMA.status);
  assert.equal(validUntil,Date.parse(issued.expiresAt));
  assert.equal(deadline,h.state.mono+limits.requestMs);
  const completion=finishes[committed++];
  signals.push(signal);
  if(committed===2)entered.resolve();
  return {finished:completion.promise.then(()=>{
   if(signal.aborted)throw new AssetTransportError('asset-read-cancelled');
  })};
 };
 const first=h.track(h.transport.status(h.context,issued.handle));
 const second=h.track(h.transport.status(h.context,issued.handle));
 await entered.promise;
 const contexts=h.state.contexts,resolves=h.state.resolveRefs.length;
 await refuses(()=>h.list(),'asset-read-busy',429);
 assert.equal(h.state.contexts,contexts);
 h.transport.invalidateAll();
 assert(signals.every(signal=>signal.aborted));
 await refuses(()=>h.list(),'asset-read-busy',429);
 finishes[0].resolve();await refuses(()=>first,'asset-read-cancelled');
 delete h.state.hooks.send;
 await h.list();
 assert.equal(h.state.resolveRefs.length,resolves);assert.equal(h.reads(record),0);
 finishes[1].resolve();await refuses(()=>second,'asset-read-cancelled');
});

test('new handles are clipped by rights and shorter reissue retires the old advertised expiry',async t=>{
 const h=host(t),record=h.add(1);
 h.state.rightsExpiresAt=h.state.wall+12000;
 const original=await h.issue(record);
 assert.equal(original.expiresAt,new Date(h.state.rightsExpiresAt).toISOString());
 h.advance(1000);
 assert.equal((await h.status(original.handle)).expiresAt,original.expiresAt);
 h.state.rightsExpiresAt=h.state.wall+5000;
 const shorter=await h.issue(record);
 assert.notEqual(shorter.handle,original.handle);
 assert.equal(shorter.expiresAt,new Date(h.state.rightsExpiresAt).toISOString());
 await refuses(()=>h.status(original.handle),'asset-handle-unavailable',410);
 h.state.rightsExpiresAt=WALL+3600000;
 const repeated=await h.issue(record);
 assert.equal(repeated.handle,shorter.handle);assert.equal(repeated.expiresAt,shorter.expiresAt);
});

test('status with a newly shorter rights horizon retires the handle with 410 and does not renew it',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 h.state.rightsExpiresAt=h.state.wall+10000;
 const before=h.state.sent.length;
 await refuses(()=>h.status(issued.handle),'asset-handle-unavailable',410);
 assert.equal(h.state.sent.length,before);
 h.state.rightsExpiresAt=WALL+3600000;
 await refuses(()=>h.status(issued.handle),'asset-handle-unavailable',410);
 const renewed=await h.issue(record);
 assert.notEqual(renewed.handle,issued.handle);
});

test('status cannot commit when its handle expires during authorization',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),gate=h.gate();
 h.advance(limits.handleTtlMs-1);
 h.state.hooks.authorize=async()=>{gate.entered.resolve();await gate.release.promise;};
 const before=h.state.sent.length,pending=h.track(h.transport.status(h.context,issued.handle));
 await gate.entered.promise;h.advance(1);gate.release.resolve();
 await refuses(()=>pending,'asset-handle-unavailable',410);
 assert.equal(h.state.sent.length,before);
 assert(h.state.wall<h.state.rightsExpiresAt);
});

for(const invalidate of ['session','all','close']){
 test(`${invalidate} invalidation discards opaque choices before resolution`,async t=>{
  const h=host(t),record=h.add(1);h.pin(record);
  const selected=(await h.list()).choices[0].choice;
  if(invalidate==='session')h.transport.invalidateSession(h.context.session);
  else if(invalidate==='all')h.transport.invalidateAll();
  else h.transport.close();
  await refuses(()=>h.choice(selected),
   invalidate==='close'?'asset-transport-closed':'asset-choice-unavailable',410);
  assert.deepEqual(h.state.resolveRefs,[]);
 });
}

// Separate executed backend/HTTP/browser qualification is still required for:
// exact constructor pins and original recorded-reader identities; authorized
// association-count disclosure; source/closure qualification on selection;
// duplicate query and conditional/range headers; actual HTTP finish/close;
// live view/session replacement; inert UI, expiry erasure and current status.
