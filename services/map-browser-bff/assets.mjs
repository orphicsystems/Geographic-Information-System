/** Bounded disposable original-source transport. Trusted host callbacks own
 * session, projection and source authorization; send commits synchronously. */
import {randomBytes,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {
 AssetContractError as AssetTransportError,
 assetContractLimits,validateAssetScope as viewScope,validateAssetDescriptor,
} from '../../contracts/map-workbench/assets.ts';
export {AssetTransportError,validateAssetDescriptor};

export const assetTransportLimits=Object.freeze({
 sourceBytes:assetContractLimits.sourceBytes,rangeBytes:16384,
 handles:32,cacheEntries:8,cacheBytes:262144,
 concurrency:2,requestMs:3000,handleTtlMs:60000,cacheTtlMs:30000,
 descriptorBytes:assetContractLimits.descriptorBytes,
});
const HANDLE=/^asset_[A-Za-z0-9_-]{43}$/;
const fail=(code,status)=>{throw new AssetTransportError(code,status);};
function object(value){
 return value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&[Object.prototype,null].includes(Object.getPrototypeOf(value));
}
function exact(value,keys){
 if(!object(value)||Object.keys(value).sort().join('\0')!==[...keys].sort().join('\0'))
  fail('asset-contract');
 // Refuse accessors before reading fields, including on trusted-host output.
 if(Object.values(Object.getOwnPropertyDescriptors(value)).some(d=>!('value' in d)))
  fail('asset-contract');
 return value;
}
function text(value,max=256){
 if(typeof value!=='string'||!value.trim()||!value.isWellFormed()||value.includes('\0')
  ||Buffer.byteLength(value,'utf8')>max)fail('asset-text');
 return value;
}
function integer(value,min,max){
 if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<min||value>max)
  fail('asset-integer');
 return value;
}
function finite(value){
 if(typeof value!=='number'||!Number.isFinite(value)
  ||Number.isInteger(value)&&!Number.isSafeInteger(value))fail('asset-number');
 return value;
}
const sha=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex');
const clone=value=>parseStrict(jsonWire(value));

/** One canonical explicit inclusive byte range; null means the full source. */
export function assetByteRange(value,length){
 integer(length,1,assetTransportLimits.sourceBytes);
 if(value===null)return Object.freeze({start:0,end:length-1,length,status:200});
 if(typeof value!=='string'||value.length>64)fail('asset-range-unavailable',416);
 const match=/^bytes=(0|[1-9][0-9]*)-(0|[1-9][0-9]*)$/.exec(value);
 if(!match)fail('asset-range-unavailable',416);
 const start=Number(match[1]),end=Number(match[2]),count=end-start+1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||end>=length
  ||count>assetTransportLimits.rangeBytes)fail('asset-range-unavailable',416);
 return Object.freeze({start,end,length:count,status:206});
}

function validateSourceBytes(bytes,descriptor){
 const source=descriptor.source;
 if(!Buffer.isBuffer(bytes)||bytes.length!==source.byteLength||bytes.length>assetTransportLimits.sourceBytes
  ||sha(bytes)!==source.digest)fail('asset-original-byte-binding');
 // This is only an additional content/MIME consistency check. The trusted
 // resolver MUST run the full retained Point/single-image TIFF profile first.
 // Nothing in this transport decodes pixels or follows TIFF offset chains.
 if(source.mediaType==='application/geo+json'){
  const parsed=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
  if(parsed?.type!=='FeatureCollection'||!Array.isArray(parsed.features)
   ||parsed.features.length!==descriptor.spatial.sourceFeatureCount)
   fail('asset-media-mismatch');
 }else if(source.mediaType==='image/tiff'){
  if(bytes.length<8||bytes[0]!==0x49||bytes[1]!==0x49||bytes.readUInt16LE(2)!==42)
   fail('asset-media-mismatch');
 }else fail('asset-media-mismatch');
}

/**
 * Trusted callback contract:
 * inspectContext(context) -> {session: opaque live host object, expiresAt, scope}
 *   Synchronous; assert live session membership, exact committed projection/
 *   comparison/purpose/cutoff and writable response. Never trust request fields.
 * resolve(context, occurrenceRef, {signal,deadline}) -> {descriptor,authorization}
 *   Pinned owner allowlist + actual strong retained source/occurrence inspection.
 *   authorization is a frozen empty opaque key held in the host's WeakMap.
 * authorize(context, descriptor, authorization, {signal,deadline}) -> {validUntil}
 *   Full current source/purpose/product/closure AND projection access fence.
 *   validUntil bounds every known access expiry/activation in epoch milliseconds.
 * readBytes(context, descriptor, authorization, {signal,deadline,maxBytes}) -> Buffer
 *   Read the exact original immutable Ledger source, no URL, execution or writes.
 * send(context, response, {signal,deadline,validUntil}) -> {finished:Promise}
 *   Synchronous HTTP commit, listeners registered before write; no awaits.
 *   Serialize first, then recheck actual time against both supplied horizons
 *   immediately before headers/bytes are written.
 *   finished settles on HTTP finish/close. Abort destroys an unfinished response.
 */
export function createAssetTransport({
 inspectContext,resolve,authorize,readBytes,send,
 wallClock=()=>Date.now(),monotonicClock=()=>performance.now(),
}){
 for(const callback of [inspectContext,resolve,authorize,readBytes,send,wallClock,monotonicClock])
  if(typeof callback!=='function')fail('asset-trusted-host-contract');
 if(send.constructor?.name==='AsyncFunction')fail('asset-async-sender-forbidden');
 const handles=new Map(),cache=new Map();
 let cacheBytes=0,active=0,disposed=false,invalidation=0;
 let generationAbort=new AbortController();
 function invalidateWork(){
  invalidation++;
  generationAbort.abort();
  generationAbort=new AbortController();
 }
 function times(){
  const wall=wallClock(),mono=monotonicClock();
  integer(wall,0,Number.MAX_SAFE_INTEGER);finite(mono);
  if(mono<0)fail('asset-clock');
  return {wall,mono};
 }
 function contextBinding(context){
  const value=inspectContext(context);
  exact(value,['session','expiresAt','scope']);
  if(!value.session||typeof value.session!=='object')fail('asset-session-context');
  integer(value.expiresAt,0,Number.MAX_SAFE_INTEGER);
  const scope=viewScope(value.scope);
  if(value.expiresAt<=times().wall)fail('asset-session-unavailable',410);
  return {session:value.session,expiresAt:value.expiresAt,scope,scopeDigest:digest(scope)};
 }
 function dropCache(key){
  const entry=cache.get(key);
  if(entry){cacheBytes-=entry.bytes.length;cache.delete(key);}
 }
 function sweep(){
  const {wall,mono}=times();
  for(const [handle,entry] of handles)
   if(entry.expiresAt<=wall||entry.expiresMono<=mono)handles.delete(handle);
  for(const [key,entry] of cache)if(entry.expiresMono<=mono)dropCache(key);
 }
 function assertWork(work,entry=null){
  if(disposed)fail('asset-transport-closed',410);
  if(work.invalidation!==invalidation)fail('asset-view-unavailable',410);
  if(work.signal.aborted)fail('asset-read-cancelled');
  if(times().mono>=work.deadline)fail('asset-read-time-budget',408);
  const binding=contextBinding(work.context);
  if(binding.session!==work.binding.session||binding.scopeDigest!==work.binding.scopeDigest)
   fail('asset-view-unavailable',410);
  // inspectContext, validation and canonical scope hashing are synchronous,
  // but elapsed time is still real. Resample after all of them.
  if(disposed)fail('asset-transport-closed',410);
  if(work.invalidation!==invalidation)fail('asset-view-unavailable',410);
  if(work.signal.aborted)fail('asset-read-cancelled');
  const {wall,mono}=times();
  if(work.validUntil!==undefined&&wall>=work.validUntil)fail('rights-blocked',403);
  if(mono>=work.deadline)fail('asset-read-time-budget',408);
  const sessionUntil=Math.min(work.binding.expiresAt,binding.expiresAt);
  if(wall>=sessionUntil)fail('asset-session-unavailable',410);
  if(entry&&(handles.get(entry.handle)!==entry||entry.session!==binding.session
   ||entry.scopeDigest!==binding.scopeDigest||entry.expiresAt<=wall||entry.expiresMono<=mono)){
   // A wrong-session request must not invalidate another session's handle.
   // Expiry and explicit host invalidation own removal.
   if(handles.get(entry.handle)===entry&&(entry.expiresAt<=wall||entry.expiresMono<=mono))
    handles.delete(entry.handle);
   fail('asset-handle-unavailable',410);
  }
  return {
   validUntil:Math.min(work.validUntil??Number.MAX_SAFE_INTEGER,sessionUntil,
    entry?.expiresAt??Number.MAX_SAFE_INTEGER),
   deadline:Math.min(work.deadline,entry?.expiresMono??Number.MAX_SAFE_INTEGER),
  };
 }
 async function authorized(work,descriptor,authorization,entry=null){
  assertWork(work,entry);
  const horizon=await authorize(work.context,descriptor,authorization,{signal:work.signal,deadline:work.deadline});
  exact(horizon,['validUntil']);
  work.validUntil=Math.min(work.validUntil??Number.MAX_SAFE_INTEGER,
   integer(horizon.validUntil,0,Number.MAX_SAFE_INTEGER));
  assertWork(work,entry);
 }
 function commit(work,response,entry){
  // This is the final synchronous interval after the final authorization await.
  // The host's sender MUST NOT be an async function or defer res.end().
  if(work.validUntil===undefined)fail('asset-authorization-required');
  const horizons=assertWork(work,entry);
  const returned=send(work.context,response,{signal:work.signal,...horizons});
  if(returned&&typeof returned.then==='function')fail('asset-async-sender-forbidden');
  exact(returned,['finished']);
  if(!(returned.finished instanceof Promise))fail('asset-response-lifetime-required');
  return returned.finished;
 }
 async function run(context,signal,fn){
  if(disposed)fail('asset-transport-closed',410);
  if(signal!==undefined&&!(signal instanceof AbortSignal))fail('asset-signal');
  if(signal?.aborted)fail('asset-read-cancelled');
  // Acquisition happens synchronously before context resolution or any await.
  // There is no unbounded queue; unfinished work retains its permit.
  if(active>=assetTransportLimits.concurrency)fail('asset-read-busy',429);
  active++;
  try{
   sweep();
   const timeout=AbortSignal.timeout(assetTransportLimits.requestMs);
   const work={context,invalidation,signal:AbortSignal.any([generationAbort.signal,timeout,...(signal?[signal]:[])]),
    deadline:times().mono+assetTransportLimits.requestMs,binding:contextBinding(context)};
   assertWork(work);
   return await fn(work);
  }finally{active--;}
 }
 function cacheGet(key){
  sweep();
  const entry=cache.get(key);
  if(!entry)return null;
  // Access updates only LRU order, never the fixed cache expiry.
  cache.delete(key);cache.set(key,entry);
  return entry.bytes;
 }
 function cachePut(key,bytes){
  dropCache(key);sweep();
  while(cache.size>=assetTransportLimits.cacheEntries
   ||cacheBytes+bytes.length>assetTransportLimits.cacheBytes){
   const oldest=cache.keys().next().value;
   if(oldest===undefined)fail('asset-cache-budget');
   dropCache(oldest);
  }
  // Private copy: trusted callback-owned buffers cannot mutate a cache entry.
  const retained=Buffer.from(bytes);
  cache.set(key,{bytes:retained,expiresMono:times().mono+assetTransportLimits.cacheTtlMs});
  cacheBytes+=retained.length;
  return retained;
 }
 function publicHandle(entry){
  return {
   schema:'wls.spatial-asset-handle.v1',handle:entry.handle,
   expiresAt:new Date(entry.expiresAt).toISOString(),
   scope:clone(entry.scope),descriptorDigest:entry.descriptorDigest,
   descriptor:clone(entry.descriptor),
  };
 }
 return Object.freeze({
  issue(context,occurrenceRef,{signal}={}){
   // Occurrence reference is the ONLY browser-selectable asset input here.
   // resolve() must check it against the exact owner-pinned view allowlist.
   text(occurrenceRef);
   return run(context,signal,async work=>{
    const value=await resolve(context,occurrenceRef,{signal:work.signal,deadline:work.deadline});
    assertWork(work);
    exact(value,['descriptor','authorization']);
    const authorization=value.authorization;
    // Preserve original WeakMap identity separately from the descriptor clone.
    // The key owns no payload/bytes; its private guard remains in the host.
    if(!object(authorization)||!Object.isFrozen(authorization)||Reflect.ownKeys(authorization).length)
     fail('asset-authorization-key');
    const descriptor=validateAssetDescriptor(value.descriptor,work.binding.scope);
    if(descriptor.execution.occurrenceRef!==occurrenceRef)fail('asset-occurrence-binding');
    await authorized(work,descriptor,authorization);
    const descriptorDigest=digest(descriptor);
    sweep();
    let entry=[...handles.values()].find(h=>h.session===work.binding.session
     &&h.scopeDigest===work.binding.scopeDigest&&h.descriptorDigest===descriptorDigest);
    if(!entry){
     if(handles.size>=assetTransportLimits.handles)fail('asset-handle-budget',429);
     const {wall,mono}=times();
     const expiresAt=Math.min(wall+assetTransportLimits.handleTtlMs,work.binding.expiresAt);
     let handle;
     do{handle='asset_'+randomBytes(32).toString('base64url');}while(handles.has(handle));
     entry={handle,session:work.binding.session,scope:work.binding.scope,
      scopeDigest:work.binding.scopeDigest,descriptor,descriptorDigest,authorization,
      expiresAt,expiresMono:mono+(expiresAt-wall)};
     handles.set(handle,entry);
    }else{
     // Same immutable descriptor/scope, independently requalified now. Preserve
     // handle expiry while replacing an obsolete host policy-epoch guard.
     entry.authorization=authorization;
    }
    // Existing handle reuse preserves its original expiry; it cannot keep a
    // prior access grant or extend a TTL through repeated requests.
    await commit(work,{kind:'descriptor',status:200,
     headers:{'Content-Type':'application/json'},body:publicHandle(entry)},entry);
   });
  },
  serve(context,handle,range=null,{signal}={}){
   if(typeof handle!=='string'||!HANDLE.test(handle))fail('asset-handle-unavailable',410);
   return run(context,signal,async work=>{
    const entry=handles.get(handle);
    if(!entry)fail('asset-handle-unavailable',410);
    // Scope checks precede descriptor disclosure, cache lookup and Ledger IO.
    assertWork(work,entry);
    await authorized(work,entry.descriptor,entry.authorization,entry);
    const selected=assetByteRange(range,entry.descriptor.source.byteLength);
    const key=entry.descriptor.source.digest;
    let bytes=cacheGet(key);
    if(!bytes){
     const loaded=await readBytes(context,entry.descriptor,entry.authorization,
      {signal:work.signal,deadline:work.deadline,maxBytes:assetTransportLimits.sourceBytes});
     assertWork(work,entry);
     if(!Buffer.isBuffer(loaded)||loaded.length>assetTransportLimits.sourceBytes)
      fail('asset-original-byte-binding');
     // A callback may own/reuse its Buffer after return. Take the bounded
     // private snapshot BEFORE validation and the next authorization await.
     const privateBytes=Buffer.from(loaded);
     validateSourceBytes(privateBytes,entry.descriptor);
     // Do not publish the preview copy while current access is unresolved.
     await authorized(work,entry.descriptor,entry.authorization,entry);
     bytes=cachePut(key,privateBytes);
    }else{
     // Cache reuse never grants access or treats bytes from another descriptor
     // as its provenance. Original digest/length/MIME consistency still holds.
     validateSourceBytes(bytes,entry.descriptor);
    }
    // Copy prevents response code from mutating cache bytes or leaking their
    // larger backing allocation. Full response <=32 KiB; explicit range <=16 KiB.
    const body=Buffer.from(bytes.subarray(selected.start,selected.end+1));
    const headers={
     'Content-Type':entry.descriptor.source.mediaType,
     'Content-Length':String(body.length),
     'Accept-Ranges':'bytes',
     'Content-Disposition':'attachment; filename="'+(entry.descriptor.source.mediaType==='image/tiff'?'retained-source.tif':'retained-source.geojson')+'"',
     'Cache-Control':'no-store',
     'X-Content-Type-Options':'nosniff',
     ...(selected.status===206?{'Content-Range':'bytes '+selected.start+'-'+selected.end+'/'+bytes.length}:{}),
    };
    await authorized(work,entry.descriptor,entry.authorization,entry);
    await commit(work,{kind:'bytes',status:selected.status,headers,body},entry);
   });
  },
  invalidateSession(session){
   invalidateWork();
   for(const [handle,entry] of handles)if(entry.session===session)handles.delete(handle);
   // Byte cache has no permissions/session ownership. Clear it conservatively
   // on session invalidation so private leftovers are not reused accidentally.
   cache.clear();cacheBytes=0;
  },
  invalidateAll(){
   invalidateWork();
   handles.clear();cache.clear();cacheBytes=0;
  },
  close(){
   disposed=true;invalidateWork();handles.clear();cache.clear();cacheBytes=0;
   // Active callbacks retain their permits until settlement. The invalidation
   // signal also closes responses already committed but still awaiting finish.
  },
 });
}
