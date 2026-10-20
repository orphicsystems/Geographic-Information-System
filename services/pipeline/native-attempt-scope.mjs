/** Read-only immutable source/rights scope for one owner-bound native attempt.
 * NCP remains the accepted-attempt authority.
 */
import {performance} from 'node:perf_hooks';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {resolveRetainedSpatialSource,retainedSpatialLimits} from './spatial-source.mjs';
import {recordClosure,assertGuard} from './lineage.mjs';
import {boundedRead} from './read-budget.mjs';
import {deliveryPermit} from './delivery-permit.mjs';

const OPERATION='wls.geo.inspect-source.v1';
const PROFILE='wls:retained-point-geojson-small.v1';
const NATIVE_SOURCE_BYTES=4096;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,names)=>object(v)&&Reflect.ownKeys(v).length===names.length
 &&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const clone=v=>parseStrict(jsonWire(v));
const text=v=>typeof v==='string'&&v.isWellFormed()&&v.trim().length>0
 &&Buffer.byteLength(v)<=256&&!v.includes('\0');
function freeze(value){
 if(value&&typeof value==='object'){
  for(const item of Object.values(value))freeze(item);
  Object.freeze(value);
 }
 return value;
}

/** The callback scope is private to an owner, never accepted from a read route.
 * Current global policy inventory is deliberately absent from the identity.
 * Original retained candidate/ruling identities include grant and terms bytes.
 */
export async function resolveNativeAttemptScope(ledger,scope,{signal}={}){
 if(!fields(scope,['inputRef','product','cutoff','purpose','operation'])
  ||!text(scope.inputRef)||!text(scope.purpose)||scope.operation!==OPERATION)
  throw Error('NATIVE_ATTEMPT_OWNER_SCOPE');
 // Copy before the first await; neither a mutable caller object nor a changed
 // current epoch can silently choose a different frozen native command.
 const requested=clone(scope);
 const resolved=await resolveRetainedSpatialSource(ledger,{
  inputRef:requested.inputRef,product:requested.product,cutoff:requested.cutoff,signal,
 });
 if(resolved.profile!==PROFILE||resolved.request.operation!==OPERATION
  ||resolved.request.purpose!==requested.purpose)
  throw Error('NATIVE_ATTEMPT_POINT_SCOPE');
 const budget=boundedRead(ledger,{
  signal,deadline:performance.now()+retainedSpatialLimits.readWallMs,
 });
 let totalBytes=0;
 const seen=new Set();
 const closure=await recordClosure({
  async read(id){
   const item=await budget.ledger.read(id);
   if(item.row.recordId!==id||!Buffer.isBuffer(item.bytes)
    ||item.row.data.candidate.provenance.artifactDigest!==sha(item.bytes))
    throw Error('NATIVE_ATTEMPT_RETAINED_BYTE_BINDING');
   if(!seen.has(id)){
    seen.add(id);totalBytes+=item.bytes.length;
    if(seen.size>retainedSpatialLimits.closureRecords
     ||totalBytes>retainedSpatialLimits.closureBytes)
     throw Error('NATIVE_ATTEMPT_CLOSURE_BUDGET');
   }
   return item;
  },
 },[requested.inputRef],requested.cutoff);
 const input=closure.records.get(requested.inputRef);
 const source=closure.records.get(resolved.request.sourceRef);
 if(!input||!source||sha(source.bytes)!==resolved.request.sourceDigest
  ||input.bytes.length>retainedSpatialLimits.requestBytes
  ||source.bytes.length>NATIVE_SOURCE_BYTES)
  throw Error('NATIVE_ATTEMPT_ORIGINAL_INPUT_BINDING');
 const inputDocument=parseStrict(new TextDecoder('utf-8',{
  fatal:true,ignoreBOM:true,
 }).decode(input.bytes));
 if(digest(inputDocument)!==digest(resolved.request))
  throw Error('NATIVE_ATTEMPT_ORIGINAL_REQUEST_CHANGED');
 const closureIdentity=[...closure.records].map(([id,item])=>({
  id,kind:item.row.predicate,byteDigest:sha(item.bytes),
  candidate:clone(item.row.data.candidate),ruling:clone(item.row.data.ruling),
 }));
 const nativeScope={
  inputRef:requested.inputRef,
  sourceRef:resolved.request.sourceRef,
  sourceDigest:resolved.request.sourceDigest,
  product:requested.product,
  purpose:requested.purpose,
  cutoff:requested.cutoff,
  inputClosureDigest:digest(closureIdentity),
 };
 // Original ordered refs are not sorted or replaced by the closure traversal.
 const configuration={
  scope:nativeScope,
  payload:clone(resolved.payload),
  artifactRefs:[requested.inputRef,resolved.request.sourceRef],
  sourceBytesBase64:source.bytes.toString('base64'),
 };
 const identity=digest({
  operation:OPERATION,profile:PROFILE,...configuration,
 });
 // No cached permission: the current fence runs after the closure reads.
 // It also detects policy inventory changes while these reads were pending.
 const authorization=deliveryPermit(await assertGuard(budget.ledger,resolved.guard));
 budget.check();
 return freeze({
  requested,nativeScope,configuration,identity,
  guard:clone(resolved.guard),
  originalClosure:closureIdentity,
  authorization,
 });
}

/** A fresh resolve permits unrelated inventory changes on a later call, but
 * forbids a changed original source, request, metadata, grant, terms or purpose.
 * Do not pass a cached authorization or a caller-selected expected identity.
 */
export async function recheckNativeAttemptScope(ledger,pinned,{signal}={}){
 const current=await resolveNativeAttemptScope(ledger,pinned.requested,{signal});
 if(current.identity!==pinned.identity)
  throw Error('NATIVE_ATTEMPT_FROZEN_SCOPE_CHANGED');
 return current;
}

/** Use after other awaited work and immediately before a synchronous boundary.
 * This is a finite delivery horizon, not a permission cache or transaction.
 */
export async function fenceNativeAttemptScope(ledger,current,{signal}={}){
 const budget=boundedRead(ledger,{
  signal,deadline:performance.now()+retainedSpatialLimits.readWallMs,
 });
 const authorization=deliveryPermit(
  current.authorization,
  await assertGuard(budget.ledger,current.guard),
 );
 budget.check();
 return deliveryPermit(authorization);
}
