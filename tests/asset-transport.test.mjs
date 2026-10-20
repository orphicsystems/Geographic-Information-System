/** Trusted callback fixtures exercise the actual bounded transport.
 * Ledger/native source qualification is tested separately. */
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
 createAssetTransport,AssetTransportError,assetTransportLimits as limits,
} from '../services/map-browser-bff/assets.mjs';
import {digest} from '../contracts/codec.ts';

const test=(name,fn)=>nodeTest(name,{timeout:10000},fn);
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const copy=structuredClone;
const PURPOSE='fixture:asset-inspection';
const SOURCE_AT='2026-10-19T01:00:00Z';
const INPUT_AT='2026-10-19T02:00:00Z';
const RESULT_AT='2026-10-19T03:00:00Z';
const VIEW_AT='2026-10-19T04:00:00Z';
const ORIGINAL_CREATED='2026-10-19T03:00:00.123456+00:00';
const WALL=Date.parse('2026-10-20T00:00:00Z');
const SOURCE_PROFILE='wls:retained-point-geojson-small.v1';
const LIMITATIONS=[
 'Delivers the complete original source; selection metadata describes the retained computation.',
 'Retention, hashes and completed computation do not establish physical truth.',
];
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
const errorCode=code=>error=>{
 assert(error instanceof AssetTransportError);
 assert.equal(error.code,code);
 return true;
};
async function refuses(action,code){
 await assert.rejects(async()=>{await action();},
  typeof code==='string'?errorCode(code):code);
}

function asset(number,{length=512,bytes}={}){
 const json=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[
  {type:'Feature',id:'point-'+number,geometry:{type:'Point',coordinates:[1,-0]},
   properties:{label:'fixture '+number}},
 ]}));
 bytes??=Buffer.concat([json,Buffer.alloc(Math.max(0,length-json.length),0x20)]);
 const executionId='execution-'+number.toString(16).padStart(32,'0');
 const occurrenceRef='wls:ncp:'+executionId;
 const descriptor={
  schema:'wls.retained-spatial-source-asset.v1',representation:'original-retained-source',
  source:{ref:'fixture:source-'+number,digest:sha(bytes),byteLength:bytes.length,
   mediaType:'application/geo+json',profile:SOURCE_PROFILE,
   clocks:{publishedAt:SOURCE_AT,capturedAt:SOURCE_AT,availableAt:SOURCE_AT,admittedAt:SOURCE_AT},
   observationTime:null},
  request:{ref:'fixture:request-'+number,digest:sha(Buffer.from('request '+number)),
   inputCutoff:INPUT_AT,purpose:PURPOSE},
  execution:{occurrenceRef,occurrenceDigest:sha(Buffer.from('occurrence '+number)),
   executionId,resultId:'result-'+(1000+number).toString(16).padStart(32,'0'),
   resultDigest:sha(Buffer.from('result '+number)),operation:'wls.geo.read-features.v1',
   createdAt:ORIGINAL_CREATED,availableAt:RESULT_AT,admittedAt:RESULT_AT},
  frame:{horizontalCrs:'EPSG:4326',axisOrder:'longitude,latitude',coordinateUnits:'degree',
   verticalDatum:null,transformation:null},
  spatial:{kind:'points',sourceFeatureCount:1},
  selection:{bbox:[0,-1,2,1],fields:['label']},limitations:copy(LIMITATIONS),
 };
 return {occurrenceRef,descriptor,bytes,allowed:true};
}

function host(t){
 const state={wall:WALL,mono:0,epoch:0,rightsExpiresAt:WALL+3600000,
  records:new Map(),guards:new WeakMap(),live:new Set(),hooks:{},sent:[],events:[],
  reads:new Map(),keys:[],clonedDescriptors:[],pending:new Set(),releases:[],contexts:0};
 const context={session:{},expiresAt:WALL+3600000,scope:scope(),connected:true,camera:0};
 state.live.add(context.session);
 const track=promise=>{
  state.pending.add(promise);
  promise.then(()=>state.pending.delete(promise),()=>state.pending.delete(promise));
  return promise;
 };
 function guard(context,descriptor,key){
  const g=state.guards.get(key);
  assert(g,'Transport must preserve the original opaque WeakMap key');
  if(g.session!==context.session||g.scopeDigest!==digest(context.scope))
   throw Error('host-view-unavailable');
  assert.equal(g.descriptorDigest,digest(descriptor));
  assert(Object.isFrozen(descriptor));
  assert.notEqual(descriptor,g.originalDescriptor,'Transport owns a frozen descriptor clone');
  if(g.epoch!==state.epoch)throw Error('host-policy-epoch-expired');
  const record=state.records.get(g.occurrenceRef);
  if(!record?.allowed)throw Error('rights-blocked');
  return record;
 }
 const callbacks={
  inspectContext(ctx){
   state.contexts++;
   if(!state.live.has(ctx.session))throw Error('host-session-unavailable');
   if(!ctx.connected)throw Error('host-disconnected');
   state.hooks.inspectContext?.(ctx);
   return {session:ctx.session,expiresAt:ctx.expiresAt,scope:ctx.scope};
  },
  async resolve(ctx,ref,options){
   state.events.push('resolve:'+ref);
   assert(options.signal instanceof AbortSignal);
   assert(Number.isFinite(options.deadline));
   await state.hooks.resolve?.(ctx,ref,options);
   const record=state.records.get(ref);
   if(!record)throw Error('host-allowlist-denied');
   const authorization=Object.freeze({});
   state.keys.push(authorization);
   state.guards.set(authorization,{
    session:ctx.session,scopeDigest:digest(ctx.scope),descriptorDigest:digest(record.descriptor),
    epoch:state.epoch,occurrenceRef:ref,originalDescriptor:record.descriptor,
   });
   return state.hooks.resolution?.(record,authorization)
    ?? {descriptor:record.descriptor,authorization};
  },
  async authorize(ctx,descriptor,key,options){
   guard(ctx,descriptor,key);
   state.clonedDescriptors.push(descriptor);
   state.events.push('authorize:start');
   await state.hooks.authorize?.(ctx,descriptor,key,options);
   guard(ctx,descriptor,key);
   state.events.push('authorize:end');
   // This explicit deadline lets the transport fence expiration occurring
   // while a native/rights callback was awaited, without another asynchronous gap.
   return {validUntil:state.rightsExpiresAt};
  },
  async readBytes(ctx,descriptor,key,options){
   const record=guard(ctx,descriptor,key);
   assert.equal(options.maxBytes,limits.sourceBytes);
   assert(options.signal instanceof AbortSignal);
   state.reads.set(record.occurrenceRef,(state.reads.get(record.occurrenceRef)??0)+1);
   state.events.push('read');
   const override=await state.hooks.read?.(ctx,record,options);
   return override??record.bytes;
  },
  send(ctx,response,options){
   assert(ctx.connected);
   assert(options.signal instanceof AbortSignal);
   assert(Number.isFinite(options.deadline));
   assert(Number.isSafeInteger(options.validUntil)&&options.validUntil>state.wall,
    'The synchronous HTTP sender receives the final finite access/session/handle horizon');
   state.events.push('send:'+response.kind);
   state.sent.push({context:ctx,...response});
   return state.hooks.send?.(ctx,response,options)??{finished:Promise.resolve()};
  },
  wallClock:()=>state.hooks.wallClock?.()??state.wall,
  monotonicClock:()=>state.mono,
 };
 const transport=createAssetTransport(callbacks);
 t.after(async()=>{
  transport.close();
  for(const release of state.releases)release.resolve();
  await Promise.allSettled([...state.pending]);
 });
 const h={
  state,context,callbacks,transport,track,
  add(number,options){
   const record=asset(number,options);
   state.records.set(record.occurrenceRef,record);
   return record;
  },
  gate(){
   const entered=deferred(),release=deferred();
   state.releases.push(release);
   return {entered,release};
  },
  advance(ms){state.wall+=ms;state.mono+=ms;},
  reads(record){return state.reads.get(record.occurrenceRef)??0;},
  async issue(record,ctx=context,options){
   const before=state.sent.length;
   await track(transport.issue(ctx,record.occurrenceRef,options));
   return state.sent.slice(before).find(r=>r.kind==='descriptor'&&r.context===ctx
    &&r.body.descriptor.execution.occurrenceRef===record.occurrenceRef).body;
  },
  async serve(handle,range=null,ctx=context,options){
   const before=state.sent.length;
   await track(transport.serve(ctx,handle,range,options));
   return state.sent.slice(before).find(r=>r.kind==='bytes'&&r.context===ctx);
  },
 };
 return h;
}

test('original bytes, bounded ranges and provenance survive opaque authorization cloning',async t=>{
 const h=host(t),record=h.add(1,{length:32768}),original=Buffer.from(record.bytes);
 const clocks=copy(record.descriptor.source.clocks),issued=await h.issue(record);
 assert.match(issued.handle,/^asset_[A-Za-z0-9_-]{43}$/);
 assert.equal(issued.descriptorDigest,digest(record.descriptor));
 assert.equal(digest(issued.descriptor.source.clocks),digest(clocks));
 assert.equal(issued.descriptor.execution.createdAt,ORIGINAL_CREATED);
 assert.equal('authorization' in issued,false);
 assert.equal(h.reads(record),0,'Issuance resolves metadata, not raw source bytes');
 const full=await h.serve(issued.handle);
 assert.equal(full.status,200);assert.deepEqual(full.body,original);
 assert.equal(full.headers['Content-Type'],'application/geo+json');
 assert.equal(full.headers['Content-Length'],'32768');
 assert.equal(full.headers['X-Content-Type-Options'],'nosniff');
 assert.equal(full.headers['Cache-Control'],'no-store');
 assert.equal(full.headers['Content-Disposition'],'attachment; filename="retained-source.geojson"');
 assert.equal('Content-Encoding' in full.headers,false);
 assert.equal('Content-Range' in full.headers,false);
 const first=await h.serve(issued.handle,'bytes=0-16383');
 const last=await h.serve(issued.handle,'bytes=16384-32767');
 assert.equal(first.status,206);assert.equal(last.status,206);
 assert.equal(first.headers['Content-Range'],'bytes 0-16383/32768');
 assert.equal(last.headers['Content-Range'],'bytes 16384-32767/32768');
 assert.equal(sha(Buffer.concat([first.body,last.body])),sha(original));
 const single=await h.serve(issued.handle,'bytes=32767-32767');
 assert.equal(single.body.length,1);assert.equal(h.reads(record),1);
 // Neither callback-owned nor response-owned bytes may mutate retained cache.
 record.bytes.fill(0);full.body.fill(1);first.body.fill(2);
 assert.deepEqual((await h.serve(issued.handle)).body,original);
 record.bytes=Buffer.from(original);
 h.advance(1000);const again=await h.issue(record);
 assert.equal(again.handle,issued.handle);assert.equal(again.expiresAt,issued.expiresAt);
 assert.equal(digest(again.descriptor.source.clocks),digest(clocks));
 assert.equal(again.descriptor.execution.createdAt,ORIGINAL_CREATED);
});

test('malformed ranges fail after authorization and before source reading',async t=>{
 const h=host(t),record=h.add(1,{length:32768}),issued=await h.issue(record);
 const sent=h.state.sent.length;
 for(const value of ['',[],{},'Bytes=0-1','items=0-1','bytes=01-2','bytes=0-01',
  'bytes=-1','bytes=1-','bytes=+1-2','bytes=0.0-1','bytes=0-1,2-3',
  'bytes= 0-1','bytes=2-1','bytes=32768-32768','bytes=0-16384',
  'bytes=9007199254740992-9007199254740992']){
  await refuses(()=>h.serve(issued.handle,value),'asset-range-unavailable');
 }
 assert.equal(h.reads(record),0);assert.equal(h.state.sent.length,sent);
 record.allowed=false;
 await refuses(()=>h.serve(issued.handle,'bytes=32768-32768'),/rights-blocked/);
 assert.equal(h.reads(record),0,'Unauthorized range checks disclose no source size or bytes');
});

test('corrupt original bytes never populate cache or send a response',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 const before=h.state.sent.length;
 h.state.hooks.read=()=>Buffer.alloc(record.bytes.length,0);
 await refuses(()=>h.serve(issued.handle),'asset-original-byte-binding');
 assert.equal(h.state.sent.length,before);
 delete h.state.hooks.read;
 assert.deepEqual((await h.serve(issued.handle)).body,record.bytes);
 assert.equal(h.reads(record),2,'A failed cold read must not create a cache hit');
});

test('matching digest does not override original MIME/content consistency',async t=>{
 const h=host(t),record=h.add(1,{bytes:Buffer.from('{"type":"not-GeoJSON","features":[]}')});
 const issued=await h.issue(record),before=h.state.sent.length;
 await refuses(()=>h.serve(issued.handle),'asset-media-mismatch');
 assert.equal(h.state.sent.length,before);
});

test('retained TIFF MIME cannot be assigned to non-TIFF bytes with matching hashes',async t=>{
 const h=host(t),record=h.add(1);
 Object.assign(record.descriptor.source,{
  mediaType:'image/tiff',profile:'wls:retained-single-image-gray8-tiff-small.v1',
 });
 record.descriptor.execution.operation='wls.geo.read-raster-window.v1';
 record.descriptor.spatial={
  kind:'raster',dimensions:[2,2],bands:1,sampleType:'uint8',overviewLevel:0,
  sourceTransform:{originX:0,originY:1,pixelWidth:.1,pixelHeight:-.1},resolutionUnit:'degree',
 };
 record.descriptor.selection={level:0,window:[0,0,1,1]};
 const issued=await h.issue(record),before=h.state.sent.length;
 await refuses(()=>h.serve(issued.handle),'asset-media-mismatch');
 assert.equal(h.state.sent.length,before);
});

test('a private cold-read snapshot precedes the post-read authorization await',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),original=Buffer.from(record.bytes);
 const gate=h.gate();let checks=0;
 h.state.hooks.authorize=async()=>{
  if(++checks===2){gate.entered.resolve();await gate.release.promise;}
 };
 const pending=h.track(h.serve(issued.handle));await gate.entered.promise;
 record.bytes.fill(0x58);
 gate.release.resolve();
 assert.deepEqual((await pending).body,original);
 delete h.state.hooks.authorize;
 assert.deepEqual((await h.serve(issued.handle)).body,original);
 assert.equal(h.reads(record),1);
});

test('eight maximum-size objects fit exactly; ninth evicts only the least recently used',async t=>{
 const h=host(t),records=[],handles=[];
 for(let n=1;n<=9;n++){records.push(h.add(n,{length:32768}));handles.push((await h.issue(records.at(-1))).handle);}
 for(let n=0;n<8;n++)await h.serve(handles[n]);
 assert.equal(limits.cacheEntries*32768,limits.cacheBytes);
 // A read of each resident would itself alter LRU, so probe only the target.
 await h.serve(handles[0]);assert.equal(h.reads(records[0]),1);
 await h.serve(handles[8]);
 await h.serve(handles[0]);assert.equal(h.reads(records[0]),1);
 await h.serve(handles[1]);assert.equal(h.reads(records[1]),2);
 assert(records.slice(2,8).every(record=>h.reads(record)===1));
});

test('cache hits update LRU but never extend the original cache TTL',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 await h.serve(issued.handle);h.advance(limits.cacheTtlMs-1);
 await h.serve(issued.handle);assert.equal(h.reads(record),1);
 h.advance(1);await h.serve(issued.handle);assert.equal(h.reads(record),2);
 assert.equal(digest((await h.issue(record)).descriptor.source.clocks),digest(record.descriptor.source.clocks));
});

test('handle quota is exact; reissue preserves expiry; monotonic expiry survives wall rollback',async t=>{
 const h=host(t),records=[];
 for(let n=1;n<=33;n++)records.push(h.add(n));
 const issued=[];
 for(let n=0;n<32;n++)issued.push(await h.issue(records[n]));
 await refuses(()=>h.issue(records[32]),'asset-handle-budget');
 h.state.mono=limits.handleTtlMs-1;h.state.wall-=3600000;
 const same=await h.issue(records[0]);
 assert.equal(same.handle,issued[0].handle);assert.equal(same.expiresAt,issued[0].expiresAt);
 h.state.mono++;
 await refuses(()=>h.serve(issued[0].handle),'asset-handle-unavailable');
 const renewed=await h.issue(records[32]);
 assert.notEqual(renewed.handle,issued[0].handle);
});

test('short session lifetime and forward wall jumps expire issued handles',async t=>{
 const h=host(t),record=h.add(1);
 h.context.expiresAt=h.state.wall+5000;
 const issued=await h.issue(record);
 assert.equal(issued.expiresAt,new Date(h.context.expiresAt).toISOString());
 h.advance(5000);
 await refuses(()=>h.serve(issued.handle),'asset-session-unavailable');
 const other=host(t),item=other.add(2),handle=await other.issue(item);
 other.state.wall+=limits.handleTtlMs;
 await refuses(()=>other.serve(handle.handle),'asset-handle-unavailable');
});

test('cross-session/view/server use fails before bytes and never destroys the real handle',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 const other={...h.context,session:{},scope:copy(h.context.scope)};
 h.state.live.add(other.session);
 await refuses(()=>h.serve(issued.handle,null,other),'asset-handle-unavailable');
 for(const mutate of [
  s=>s.purpose='fixture:other-purpose',
  s=>s.projection.product='materials',
  s=>s.projection.cutoff='2026-10-19T05:00:00Z',
  s=>s.projection.projectionId='projection:replacement',
  s=>s.projection.projectionRef='fixture:replacement',
  s=>s.comparison={...s.projection,projectionRef:'fixture:comparison'},
 ]){
  const wrong={...h.context,scope:copy(h.context.scope)};mutate(wrong.scope);
  await refuses(()=>h.serve(issued.handle,null,wrong),'asset-handle-unavailable');
 }
 assert.equal(h.reads(record),0);
 const second=createAssetTransport(h.callbacks);t.after(()=>second.close());
 await refuses(()=>second.serve(h.context,issued.handle),'asset-handle-unavailable');
 h.context.camera++;
 assert.deepEqual((await h.serve(issued.handle)).body,record.bytes);
});

test('cache sharing remains content-only; each descriptor still needs its own current authorization',async t=>{
 const h=host(t),first=h.add(1),second=h.add(2,{bytes:Buffer.from(first.bytes)});
 const a=await h.issue(first),b=await h.issue(second);
 await h.serve(a.handle);assert.equal(h.reads(first),1);
 assert.deepEqual((await h.serve(b.handle)).body,first.bytes);
 assert.equal(h.reads(second),0);
 second.allowed=false;const sent=h.state.sent.length;
 await refuses(()=>h.serve(b.handle),/rights-blocked/);
 assert.equal(h.state.sent.length,sent);
 assert.deepEqual((await h.serve(a.handle)).body,first.bytes);
});

test('reissued handle replaces an obsolete authorization key without extending TTL',async t=>{
 const h=host(t),record=h.add(1),first=await h.issue(record);
 await h.serve(first.handle);
 const oldKey=h.state.keys.at(-1);
 h.state.epoch++;h.advance(1000);
 await refuses(()=>h.serve(first.handle),/host-policy-epoch-expired/);
 const second=await h.issue(record);
 assert.equal(first.handle,second.handle);assert.equal(first.expiresAt,second.expiresAt);
 assert.notEqual(oldKey,h.state.keys.at(-1));
 assert.deepEqual((await h.serve(second.handle)).body,record.bytes);
 assert.equal(h.reads(record),1);
});

test('session invalidation removes its handles and disposable cache while preserving another session',async t=>{
 const h=host(t),record=h.add(1),first=await h.issue(record);
 const other={...h.context,session:{},scope:copy(h.context.scope)};
 h.state.live.add(other.session);
 const second=await h.issue(record,other);
 await h.serve(first.handle);await h.serve(second.handle,null,other);
 assert.equal(h.reads(record),1);
 h.transport.invalidateSession(h.context.session);
 await refuses(()=>h.serve(first.handle),'asset-handle-unavailable');
 assert.deepEqual((await h.serve(second.handle,null,other)).body,record.bytes);
 assert.equal(h.reads(record),2,'Session invalidation cleared the shared disposable byte cache');
});

for(const cold of [true,false]){
 test(`current access is fenced after final awaited authorization (${cold?'cold':'cached'})`,async t=>{
  const h=host(t),record=h.add(1),issued=await h.issue(record);
  if(!cold)await h.serve(issued.handle);
  const before=h.state.sent.length,gate=h.gate();let checks=0;
  h.state.hooks.authorize=async()=>{
   if(++checks===(cold?3:2)){gate.entered.resolve();await gate.release.promise;}
  };
  const pending=h.track(h.serve(issued.handle));await gate.entered.promise;
  record.allowed=false;gate.release.resolve();
  await refuses(()=>pending,/rights-blocked/);
  assert.equal(h.state.sent.length,before);
 });
}

test('access expiry during final authorization refuses even a successful callback result',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 await h.serve(issued.handle);
 const before=h.state.sent.length,gate=h.gate();let checks=0;
 h.state.rightsExpiresAt=h.state.wall+1;
 h.state.hooks.authorize=async()=>{
  if(++checks===2){gate.entered.resolve();await gate.release.promise;}
 };
 const pending=h.track(h.serve(issued.handle));await gate.entered.promise;
 h.state.wall++;gate.release.resolve();
 await refuses(()=>pending,error=>{
  assert(error instanceof AssetTransportError);
  assert.equal(error.code,'rights-blocked');assert.equal(error.status,403);
  return true;
 });
 assert.equal(h.state.sent.length,before);
});

for(const cold of [true,false]){
 test(`a later grant cannot extend an earlier expired request horizon (${cold?'cold':'cached'})`,async t=>{
  const h=host(t),record=h.add(1),issued=await h.issue(record);
  if(!cold)await h.serve(issued.handle);
  const before=h.state.sent.length,gate=h.gate();let checks=0;
  const firstHorizon=h.state.wall+1;
  h.state.rightsExpiresAt=firstHorizon;
  h.state.hooks.authorize=async()=>{
   if(++checks===2){gate.entered.resolve();await gate.release.promise;}
  };
  const pending=h.track(h.serve(issued.handle));await gate.entered.promise;
  // The first successful callback bounded this request. A later callback
  // returning a longer grant cannot erase expiry while that callback awaited.
  h.state.wall=firstHorizon;
  h.state.rightsExpiresAt=Number.MAX_SAFE_INTEGER;
  gate.release.resolve();
  await refuses(()=>pending,error=>{
   assert(error instanceof AssetTransportError);
   assert.equal(error.code,'rights-blocked');assert.equal(error.status,403);
   return true;
  });
  assert.equal(checks,2);
  assert.equal(h.state.events.at(-1),'authorize:end',
   'The later callback completed successfully with its longer horizon');
  assert.equal(h.state.sent.length,before);
 });
}

test('a clock reaching the returned authorization horizon before commit prevents send',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 await h.serve(issued.handle);
 const before=h.state.sent.length;let checks=0,advanceOnRead=false;
 h.state.rightsExpiresAt=h.state.wall+1;
 h.state.hooks.authorize=()=>{if(++checks===2)advanceOnRead=true;};
 h.state.hooks.wallClock=()=>{
  if(advanceOnRead&&h.state.events.at(-1)==='authorize:end'){
   h.state.wall=h.state.rightsExpiresAt;advanceOnRead=false;
  }
  return h.state.wall;
 };
 await refuses(()=>h.serve(issued.handle),error=>{
  assert(error instanceof AssetTransportError);
  assert.equal(error.code,'rights-blocked');assert.equal(error.status,403);
  return true;
 });
 assert.equal(h.state.sent.length,before);
});

test('expiry during final synchronous inspectContext is resampled before send',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record);
 await h.serve(issued.handle);
 const before=h.state.sent.length;let authorizations=0,contextsAfterFinal=0;
 h.state.rightsExpiresAt=h.state.wall+1;
 h.state.hooks.authorize=()=>{authorizations++;};
 h.state.hooks.inspectContext=()=>{
  // Cached serving has two authorization awaits. After the second returns,
  // one context check fences that await; the next is the actual commit fence.
  if(authorizations===2&&h.state.events.at(-1)==='authorize:end'
   &&++contextsAfterFinal===2)h.state.wall=h.state.rightsExpiresAt;
 };
 await refuses(()=>h.serve(issued.handle),error=>{
  assert(error instanceof AssetTransportError);
  assert.equal(error.code,'rights-blocked');assert.equal(error.status,403);
  return true;
 });
 assert.equal(contextsAfterFinal,2,'Clock change occurred inside the final context check');
 assert.equal(h.state.sent.length,before);
});

test('capacity is acquired before context/resolve awaits and an ignored abort retains its permit',async t=>{
 const h=host(t),record=h.add(1),gate=h.gate(),cancel=new AbortController();
 let entered=0;
 h.state.hooks.resolve=async()=>{
  if(++entered===2)gate.entered.resolve();
  await gate.release.promise;
 };
 const first=h.track(h.transport.issue(h.context,record.occurrenceRef,{signal:cancel.signal}));
 const second=h.track(h.transport.issue(h.context,record.occurrenceRef));
 await gate.entered.promise;
 const contextCalls=h.state.contexts;
 await refuses(()=>h.transport.issue(h.context,record.occurrenceRef),'asset-read-busy');
 assert.equal(h.state.contexts,contextCalls);assert.equal(entered,2);
 cancel.abort();
 await refuses(()=>h.transport.issue(h.context,record.occurrenceRef),'asset-read-busy');
 gate.release.resolve();
 await refuses(()=>first,'asset-read-cancelled');await second;
 delete h.state.hooks.resolve;
 await h.issue(record);
});

test('already aborted work performs no host calls and failed callbacks release permits',async t=>{
 const h=host(t),record=h.add(1);
 await refuses(()=>h.transport.issue(h.context,record.occurrenceRef,{signal:AbortSignal.abort()}),
  'asset-read-cancelled');
 assert.equal(h.state.contexts,0);assert.equal(h.state.events.length,0);
 h.state.hooks.resolve=()=>{throw Error('fixture-resolver-failed');};
 await refuses(()=>h.issue(record),/fixture-resolver-failed/);
 delete h.state.hooks.resolve;
 await h.issue(record);
});

test('two held byte reads retain permits until the underlying reads settle',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),gate=h.gate();
 const cancel=new AbortController();let entered=0;
 h.state.hooks.read=async()=>{
  if(++entered===2)gate.entered.resolve();
  await gate.release.promise;
 };
 const first=h.track(h.transport.serve(h.context,issued.handle,null,{signal:cancel.signal}));
 const second=h.track(h.transport.serve(h.context,issued.handle));
 await gate.entered.promise;cancel.abort();
 await refuses(()=>h.transport.serve(h.context,issued.handle),'asset-read-busy');
 assert.equal(h.reads(record),2);
 gate.release.resolve();await refuses(()=>first,'asset-read-cancelled');await second;
 delete h.state.hooks.read;
 await h.serve(issued.handle);
 assert.equal(h.reads(record),2,'The successful second read becomes the only cached entry');
});

for(const point of ['resolve','read','final-authorization']){
 for(const change of ['disconnect','replace-view','invalidate','close']){
  test(`${change} during ${point} cannot commit or repopulate cleared handles`,async t=>{
   const h=host(t),record=h.add(1),gate=h.gate();
   let issued,checks=0;
   if(point!=='resolve')issued=await h.issue(record);
   const before=h.state.sent.length;
   const hold=async()=>{gate.entered.resolve();await gate.release.promise;};
   if(point==='resolve')h.state.hooks.resolve=hold;
   else if(point==='read')h.state.hooks.read=hold;
   else h.state.hooks.authorize=async()=>{if(++checks===3)await hold();};
   const pending=h.track(point==='resolve'
    ?h.transport.issue(h.context,record.occurrenceRef)
    :h.transport.serve(h.context,issued.handle));
   await gate.entered.promise;
   if(change==='disconnect')h.context.connected=false;
   else if(change==='replace-view')h.context.scope.projection.cutoff='2026-10-19T05:00:00Z';
   else if(change==='invalidate')h.transport.invalidateAll();
   else h.transport.close();
   gate.release.resolve();
   await refuses(()=>pending,/disconnected|(?:host|asset)-view-unavailable|asset-transport-closed/);
   assert.equal(h.state.sent.length,before);
   if(change==='invalidate'){
    delete h.state.hooks.resolve;delete h.state.hooks.read;delete h.state.hooks.authorize;
    if(issued)await refuses(()=>h.serve(issued.handle),'asset-handle-unavailable');
    await h.issue(record);
   }
  });
 }
}

test('a deadline passed while a callback ignores cancellation cannot commit',async t=>{
 const h=host(t),record=h.add(1),gate=h.gate();
 h.state.hooks.resolve=async()=>{gate.entered.resolve();await gate.release.promise;};
 const pending=h.track(h.transport.issue(h.context,record.occurrenceRef));
 await gate.entered.promise;h.state.mono+=limits.requestMs;gate.release.resolve();
 await refuses(()=>pending,'asset-read-time-budget');
 assert.equal(h.state.sent.length,0);
});

test('HTTP response finish, not header commit, releases bounded capacity',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),gate=h.gate();
 const finishes=[deferred(),deferred()];h.state.releases.push(...finishes);
 let committed=0;
 h.state.hooks.send=(_ctx,response)=>{
  assert.equal(response.kind,'bytes');
  const finished=finishes[committed++].promise;
  if(committed===2)gate.entered.resolve();
  return {finished};
 };
 const first=h.track(h.transport.serve(h.context,issued.handle));
 const second=h.track(h.transport.serve(h.context,issued.handle));
 await gate.entered.promise;
 await refuses(()=>h.transport.issue(h.context,record.occurrenceRef),'asset-read-busy');
 finishes[0].resolve();await first;
 delete h.state.hooks.send;
 await h.issue(record);
 finishes[1].reject(Error('fixture-response-closed'));
 await refuses(()=>second,/fixture-response-closed/);
 await h.serve(issued.handle);
});

for(const invalidation of ['all','session','close']){
 test(`${invalidation} invalidation cancels queued responses without releasing unfinished permits`,async t=>{
  const h=host(t),record=h.add(1),issued=await h.issue(record),gate=h.gate();
  const finishes=[deferred(),deferred()];h.state.releases.push(...finishes);
  const signals=[];let committed=0,aborted=0;
  h.state.hooks.send=(_ctx,response,{signal})=>{
   assert.equal(response.kind,'bytes');
   const completion=finishes[committed++],onAbort=()=>{aborted++;};
   signals.push(signal);signal.addEventListener('abort',onAbort,{once:true});
   // The sender sees cancellation immediately, while a controlled socket
   // teardown remains unfinished. Transport must retain both permits until
   // those completion events settle, even though no further bytes are allowed.
   const finished=completion.promise.then(()=>{
    if(signal.aborted)throw new AssetTransportError('asset-read-cancelled');
   }).finally(()=>signal.removeEventListener('abort',onAbort));
   if(committed===2)gate.entered.resolve();
   return {finished};
  };
  const first=h.track(h.transport.serve(h.context,issued.handle));
  const second=h.track(h.transport.serve(h.context,issued.handle));
  await gate.entered.promise;
  if(invalidation==='all')h.transport.invalidateAll();
  else if(invalidation==='session')h.transport.invalidateSession(h.context.session);
  else h.transport.close();
  assert.equal(aborted,2,'Both queued response owners receive invalidation');
  assert(signals.every(signal=>signal.aborted));
  await refuses(()=>h.transport.issue(h.context,record.occurrenceRef),
   invalidation==='close'?'asset-transport-closed':'asset-read-busy');
  finishes[0].resolve();
  await refuses(()=>first,'asset-read-cancelled');
  delete h.state.hooks.send;
  if(invalidation!=='close'){
   const renewed=await h.issue(record);
   assert.notEqual(renewed.handle,issued.handle,
    'Capacity recovers after completion, with newly authorized handle state');
  }else{
   await refuses(()=>h.transport.issue(h.context,record.occurrenceRef),'asset-transport-closed');
  }
  finishes[1].resolve();
  await refuses(()=>second,'asset-read-cancelled');
 });
}

test('final authorization and synchronous response commit precede deferred response completion',async t=>{
 const h=host(t),record=h.add(1),issued=await h.issue(record),gate=h.gate(),finished=deferred();
 h.state.releases.push(finished);
 h.state.hooks.send=(_ctx,response)=>{
  assert.equal(h.state.events.at(-2),'authorize:end');
  assert.equal(response.kind,'bytes');
  gate.entered.resolve();
  return {finished:finished.promise};
 };
 let resolved=false;
 const pending=h.track(h.transport.serve(h.context,issued.handle).then(()=>{resolved=true;}));
 await gate.entered.promise;
 assert.equal(resolved,false,'The transport still owns response memory/capacity after commit');
 finished.resolve();await pending;assert.equal(resolved,true);
});

test('an async sender is refused at construction, before any authorization or disclosure',t=>{
 const h=host(t);
 assert.throws(()=>createAssetTransport({...h.callbacks,send:async()=>{}}),
  errorCode('asset-async-sender-forbidden'));
 assert.equal(h.state.sent.length,0);assert.equal(h.state.events.length,0);
});

// Integration-only followups (not substitutes for actual BFF/Ledger tests):
// - Duplicate Range/If-Range/query rejection at HTTP parsing; fixed security
//   headers, exact Host/Origin/session and writable-response checks.
// - Authored Point/TIFF -> actual NCP -> original Ledger bytes -> issue/range;
//   no additional analysis or Ledger records during reopen/delivery.
// - Independently revoked source/request/transitive leaf/projection/comparison,
//   expiry after an awaited revocation scan, and exact configured occurrence
//   membership. No product-wide or browser-selected source enumeration.
// - HTTP send registers finish/close/error/abort/deadline handlers before write,
//   rejects a disconnected response, and terminates bounded in-flight output.
// - Full retained TIFF profile rejects hostile offsets/compression/overviews;
//   the transport's magic check cannot qualify or decode those bytes.
