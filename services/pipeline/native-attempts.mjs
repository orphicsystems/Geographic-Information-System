/** Trusted owner capability for native accepted attempts.
 * No HTTP/MCP/browser route, replacement journal, asynchronous scheduler or replay authority.
 */
import {isAbsolute,resolve} from 'node:path';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {parseTime} from '../query-api/query.mjs';
import {requireExecutionAuthor} from './runtime.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {
 resolveNativeAttemptScope,recheckNativeAttemptScope,fenceNativeAttemptScope,
} from './native-attempt-scope.mjs';
import {
 decodeNativeAttemptReadback,
} from './native-attempt-readback.mjs';
import {nativeAttemptProcess} from './native-attempt-process.mjs';
import {retainNativeReadback,retainNativeOutcomeReadback} from './native-attempt-retention.mjs';

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function fields(v,required,optional=[]){
 return object(v)&&required.every(k=>Object.hasOwn(v,k))
  &&Reflect.ownKeys(v).every(k=>typeof k==='string'
   &&(required.includes(k)||optional.includes(k))
   &&'value'in Object.getOwnPropertyDescriptor(v,k));
}
const clone=v=>parseStrict(jsonWire(v));
const equal=(a,b)=>digest(a)===digest(b);
const failure=code=>Object.assign(Error(code),{code});
function freeze(v){
 if(v&&typeof v==='object'){
  for(const item of Object.values(v))freeze(item);
  Object.freeze(v);
 }
 return v;
}
function cancellation(signal){
 if(signal?.aborted)throw failure('NATIVE_ATTEMPT_CANCELLED');
}
async function boundedAuthorization(callback,context,signal){
 cancellation(signal);
 let timer,abort;
 const interrupted=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(failure('NATIVE_ATTEMPT_OWNER_AUTHORIZATION_TIMEOUT')),5000);
  abort=()=>reject(failure('NATIVE_ATTEMPT_CANCELLED'));
  signal?.addEventListener('abort',abort,{once:true});
 });
 try{
  // The optional trusted callback is read-only authorization, not a dispatch
  // hook. A timeout stops consumption; it never approves an absent result.
  return deliveryPermit(await Promise.race([
   Promise.resolve().then(()=>callback(context)),interrupted,
  ]));
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

export async function openNativeAttemptOwner(ledger,options){
 if(!fields(options,[
  'inputRef','product','cutoff','purpose','operation','nativeOutputRoot','mode',
  'authority','conditions','resourcePolicy',
 ],['authorizeOwner','timeoutMs','signal']))
  throw failure('NATIVE_ATTEMPT_OWNER_OPTIONS');
 if(options.operation!=='wls.geo.inspect-source.v1'
  ||options.resourcePolicy!=='wls.point-native-attempt-4k.fixed.v1'
  ||!['initialize','resume'].includes(options.mode)
  ||typeof options.nativeOutputRoot!=='string'||!options.nativeOutputRoot.isWellFormed()
  ||!isAbsolute(options.nativeOutputRoot)||resolve(options.nativeOutputRoot)!==options.nativeOutputRoot
  ||Buffer.byteLength(options.nativeOutputRoot)>4096||options.nativeOutputRoot.includes('\0')
  ||(options.authorizeOwner!==undefined&&typeof options.authorizeOwner!=='function')
  ||(options.signal!==undefined&&!(options.signal instanceof AbortSignal))
  ||(options.timeoutMs!==undefined&&(!Number.isSafeInteger(options.timeoutMs)
   ||options.timeoutMs<1||options.timeoutMs>60000)))
  throw failure('NATIVE_ATTEMPT_OWNER_OPTIONS');
 if(!ledger||typeof ledger.read!=='function'||typeof ledger.list!=='function'
  ||typeof ledger.admit!=='function')
  throw failure('NATIVE_ATTEMPT_OWNER_LEDGER');
 const fixed=freeze(clone({
  inputRef:options.inputRef,product:options.product,cutoff:options.cutoff,
  purpose:options.purpose,operation:options.operation,
  nativeOutputRoot:options.nativeOutputRoot,mode:options.mode,
  authority:options.authority,conditions:options.conditions,
  resourcePolicy:options.resourcePolicy,timeoutMs:options.timeoutMs??20000,
 }));
 requireExecutionAuthor(fixed.authority,fixed.conditions);
 const authorizeOwner=options.authorizeOwner,initialSignal=options.signal;
 const scope={
  inputRef:fixed.inputRef,product:fixed.product,cutoff:fixed.cutoff,
  purpose:fixed.purpose,operation:fixed.operation,
 };
 const context=(action,phase,attempt,intent=null,sourceScope=null)=>freeze({
  action,phase,attempt,intent:clone(intent),authority:fixed.authority,
  conditions:clone(fixed.conditions),scope:clone(scope),sourceScope:clone(sourceScope),
 });
 let openPermit=null;
 if(authorizeOwner)openPermit=await boundedAuthorization(authorizeOwner,
  context('open','construction',null),initialSignal);
 const pinned=await resolveNativeAttemptScope(ledger,scope,{signal:initialSignal});
 const initialSource=await fenceNativeAttemptScope(ledger,pinned,{signal:initialSignal});
 deliveryPermit(initialSource,...(openPermit===null?[]:[openPermit]));
 // mode describes native store construction, not execution status. A failed
 // process never resets it to initialize or attempts filesystem repair.
 let mode=fixed.mode,policy=null,busy=false,closed=false,retired=false;
 let active=null,activeAbort=null,closePromise=null;
 const live=()=>{
  if(closed)throw failure('NATIVE_ATTEMPT_OWNER_CLOSED');
  if(retired)throw failure('NATIVE_ATTEMPT_OWNER_RETIRED');
 };
 async function authorize(action,phase,attempt,signal,intent=null){
  live();cancellation(signal);
  requireExecutionAuthor(fixed.authority,fixed.conditions);
  const current=await recheckNativeAttemptScope(ledger,pinned,{signal});
  let ownerPermit=null;
  if(authorizeOwner)ownerPermit=await boundedAuthorization(authorizeOwner,
   context(action,phase,attempt,intent,pinned.nativeScope),signal);
  const sourcePermit=await fenceNativeAttemptScope(ledger,current,{signal});
  live();cancellation(signal);
  return {
   current,
   permit:deliveryPermit(sourcePermit,...(ownerPermit===null?[]:[ownerPermit])),
  };
 }
 async function native(action,attempt,signal,ownerAction=action,intent=null){
  if(mode==='initialize'&&action!=='execute')
   throw failure('NATIVE_ATTEMPT_INITIALIZE_REQUIRES_EXECUTE');
  const {current,permit}=await authorize(ownerAction,
   action==='execute'?'dispatch':'native-read',attempt,signal,intent);
  live();cancellation(signal);deliveryPermit(permit);
  let readback;
  try{
   const original=await nativeAttemptProcess({
    schema:'wls.native-attempt-request.v1',action,attempt,
    authorizationValidUntil:permit.validUntil,
    configuration:current.configuration,
   },{
    nativeOutputRoot:fixed.nativeOutputRoot,mode,signal,timeoutMs:fixed.timeoutMs,
   });
   readback=decodeNativeAttemptReadback(original,{
    attempt,nativeScope:pinned.nativeScope,prior:policy,
   });
   // An initial successful native readback proves construction occurred even
   // when a later current-rights fence withholds it from this caller.
   mode='resume';policy=freeze(clone(readback.policy));
  }catch{
   retired=true;
   // Never reveal native stderr, bytes, IDs or paths through a failed check.
   // Explicitly reconstruct with resume to inspect the durable native outcome.
   throw failure('NATIVE_ATTEMPT_NATIVE_RECOVERY_REQUIRED');
  }
  return readback;
 }
 async function deliver(readback,action,attempt,intent=null){
  // Native exit already won over stop races. Recheck rights with a fresh bounded
  // read, rather than relabelling its original terminal outcome from a late abort.
  const {permit}=await authorize(action,'delivery',attempt,undefined,intent);
  const inspection=readback.value.inspection;
  const result=freeze({
   schema:'wls.native-attempt-owner-result.v1',
   attempt,nativeState:readback.value.nativeState,
   nativeExecutionId:inspection?.executionId??null,
   nativeResultId:inspection?.resultId??null,
   nativeSessionId:inspection?.sessionId??null,
   progress:{fraction:null,stage:readback.value.nativeState==='claimed'?'unknown':'native-finished'},
   readback:clone(readback.value),
   authorization:permit,
  });
  live();deliveryPermit(permit);return result;
 }
 function operation(action,args,task){
  try{
   live();
   if(busy)throw failure('NATIVE_ATTEMPT_OWNER_BUSY');
   const retaining=action==='retain'||action==='retainOutcome';
   if(!fields(args,['attempt',...(retaining?['intent']:[])],['signal'])
    ||typeof args.attempt!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(args.attempt)
    ||(args.signal!==undefined&&!(args.signal instanceof AbortSignal)))
    throw failure('NATIVE_ATTEMPT_OWNER_ACTION');
   let intent=null;
   if(retaining){
    if(!fields(args.intent,['at','authority','conditions']))
     throw failure('NATIVE_ATTEMPT_RETENTION_INTENT');
    intent=freeze(clone(args.intent));
    requireExecutionAuthor(intent.authority,intent.conditions);
    if(intent.authority!==fixed.authority||!equal(intent.conditions,fixed.conditions)
     ||parseTime(intent.at)>Date.now())
     throw failure('NATIVE_ATTEMPT_RETENTION_INTENT');
   }
   const attempt=args.attempt,signal=args.signal;
   cancellation(signal);
   const controller=new AbortController();
   const abort=()=>controller.abort();
   signal?.addEventListener('abort',abort,{once:true});
   if(signal?.aborted)controller.abort();
   busy=true;activeAbort=controller;
   // Set busy synchronously before the task's first awaited read. There is no
   // Promise queue or status/attempt map hiding native store ownership.
   const work=Promise.resolve().then(()=>task(attempt,controller.signal,intent));
   const cleanup=()=>{
    signal?.removeEventListener('abort',abort);
    busy=false;activeAbort=null;
    if(active===completed)active=null;
   };
   const completed=work.then(value=>{
    cleanup();live();deliveryPermit(value.authorization);return value;
   },error=>{cleanup();throw error;});
   active=completed;return completed;
  }catch(error){return Promise.reject(error);}
 }
 async function retain(attempt,signal,intent,outcome=false){
  // This path has no call to native execute, regardless of missing records,
  // prior admission failure or a recovered unknown outcome.
  const readback=await native('reopen',attempt,signal,outcome?'retainOutcome':'retain',intent);
  return (outcome?retainNativeOutcomeReadback:retainNativeReadback)({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live});
 }
 return Object.freeze({
  execute:args=>operation('execute',args,async(attempt,signal)=>
   deliver(await native('execute',attempt,signal),'execute',attempt)),
  reopen:args=>operation('reopen',args,async(attempt,signal)=>
   deliver(await native('reopen',attempt,signal),'reopen',attempt)),
  retain:args=>operation('retain',args,retain),
  retainOutcome:args=>operation('retainOutcome',args,(attempt,signal,intent)=>retain(attempt,signal,intent,true)),
  close(){
   if(closePromise)return closePromise;
   closed=true;activeAbort?.abort();
   // Native process cancellation is bounded and preserves unknown recovery.
   // An already-started Ledger transaction is awaited, never retried here.
   closePromise=(active??Promise.resolve()).catch(()=>{}).then(()=>undefined);
   return closePromise;
  },
 });
}
