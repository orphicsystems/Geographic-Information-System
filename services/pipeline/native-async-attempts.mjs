/** Bounded disposable job views over original native claims; no durable job journal. */
import {randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {isAbsolute,resolve} from 'node:path';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {requireExecutionAuthor} from './runtime.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {resolveNativeAttemptScope,recheckNativeAttemptScope,fenceNativeAttemptScope} from './native-attempt-scope.mjs';
import {nativeAsyncAttemptProcess} from './native-async-attempt-process.mjs';
import {decodeNativeAccepted,decodeNativeProviderDispatch} from './native-async-attempt-readback.mjs';
import {decodeNativeAsyncAttemptReadback} from './native-attempt-readback.mjs';
import {retainNativeReadback} from './native-attempt-retention.mjs';
import {parseTime} from '../query-api/query.mjs';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,required,optional=[])=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Reflect.ownKeys(v).every(k=>typeof k==='string'&&(required.includes(k)||optional.includes(k))&&'value'in Object.getOwnPropertyDescriptor(v,k));
const clone=v=>parseStrict(jsonWire(v)),failure=code=>Object.assign(Error(code),{code});
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
const cancelled=signal=>{if(signal?.aborted)throw failure('NATIVE_ASYNC_CANCELLED');};
const MAX_PENDING=2,MAX_CACHED_JOBS=8,CACHE_MS=300000,MAX_CACHE_BYTES=8388608;
const controllers=new Set(),roots=new Set();let running=0;
function notify(){for(const pump of [...controllers].sort((a,b)=>a.order()-b.order()))pump();}
async function ownerPermit(callback,context,signal){
 let timer,abort;
 const interrupted=new Promise((_,reject)=>{timer=setTimeout(()=>reject(failure('NATIVE_ASYNC_OWNER_AUTHORIZATION_TIMEOUT')),5000);abort=()=>reject(failure('NATIVE_ASYNC_CANCELLED'));signal?.addEventListener('abort',abort,{once:true});});
 try{cancelled(signal);return deliveryPermit(await Promise.race([Promise.resolve().then(()=>callback(context)),interrupted]));}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
async function waitOnly(done,signal){
 cancelled(signal);let abort;
 const interrupted=new Promise((_,reject)=>{abort=()=>reject(failure('NATIVE_ASYNC_WAIT_CANCELLED'));signal?.addEventListener('abort',abort,{once:true});});
 try{return await Promise.race([done,interrupted]);}finally{signal?.removeEventListener('abort',abort);}
}
export async function openNativeAttemptController(ledger,options){
 if(!fields(options,['inputRef','product','cutoff','purpose','operation','nativeOutputRoot','mode','authority','conditions','resourcePolicy'],['authorizeOwner','timeoutMs','signal'])||options.operation!=='wls.geo.inspect-source.v1'||options.resourcePolicy!=='wls.point-native-attempt-4k.async.v1'||!['initialize','resume'].includes(options.mode)||typeof options.nativeOutputRoot!=='string'||!options.nativeOutputRoot.isWellFormed()||!isAbsolute(options.nativeOutputRoot)||resolve(options.nativeOutputRoot)!==options.nativeOutputRoot||Buffer.byteLength(options.nativeOutputRoot)>4096||options.nativeOutputRoot.includes('\0')||options.authorizeOwner!==undefined&&typeof options.authorizeOwner!=='function'||options.signal!==undefined&&!(options.signal instanceof AbortSignal)||options.timeoutMs!==undefined&&(!Number.isSafeInteger(options.timeoutMs)||options.timeoutMs<1||options.timeoutMs>60000))throw failure('NATIVE_ASYNC_OWNER_OPTIONS');
 if(!ledger||typeof ledger.read!=='function'||typeof ledger.list!=='function')throw failure('NATIVE_ASYNC_OWNER_LEDGER');
 const fixed=freeze(clone({inputRef:options.inputRef,product:options.product,cutoff:options.cutoff,purpose:options.purpose,operation:options.operation,nativeOutputRoot:options.nativeOutputRoot,mode:options.mode,authority:options.authority,conditions:options.conditions,resourcePolicy:options.resourcePolicy,timeoutMs:options.timeoutMs??20000}));
 requireExecutionAuthor(fixed.authority,fixed.conditions);
 const principal=options.authorizeOwner,scope=freeze({inputRef:fixed.inputRef,product:fixed.product,cutoff:fixed.cutoff,purpose:fixed.purpose,operation:fixed.operation});
 const context=(action,phase,attempt)=>freeze({action,phase,attempt,authority:fixed.authority,conditions:clone(fixed.conditions),scope:clone(scope)});
 let constructionPermit=null;
 if(principal)constructionPermit=await ownerPermit(principal,context('open','construction',null),options.signal);
 const pinned=await resolveNativeAttemptScope(ledger,scope,{signal:options.signal});
 const sourcePermit=await fenceNativeAttemptScope(ledger,pinned,{signal:options.signal});deliveryPermit(sourcePermit,...(constructionPermit?[constructionPermit]:[]));
 if(roots.has(fixed.nativeOutputRoot)||controllers.size>=16)throw failure('NATIVE_ASYNC_OWNER_CAPACITY');
 roots.add(fixed.nativeOutputRoot);
 const jobs=new Map(),attempts=new Map(),queue=[],retentions=new Set();
 let mode=fixed.mode,policy=null,active=null,closed=false,retired=false,closePromise=null,pumping=false;
 const available=()=>{if(closed)throw failure('NATIVE_ASYNC_OWNER_CLOSED');};
 const live=()=>{available();if(retired)throw failure('NATIVE_ASYNC_RECOVERY_REQUIRED');};
 function releaseSignal(job){job.signal?.removeEventListener('abort',job.abortListener);job.signal=null;job.abortListener=null;}
 function finishUnsubmitted(job,reason){
  const at=queue.indexOf(job);if(at!==-1)queue.splice(at,1);
  clearTimeout(job.queueTimer);job.controller.abort();job.phase='not-submitted';job.error=reason;job.nativeAccepted=false;job.finished=true;job.settledAt=Date.now();job.expiresAt=job.settledAt+CACHE_MS;job.expiresMono=performance.now()+CACHE_MS;releaseSignal(job);job.resolveDone();
 }
 function removeExpired(){
  const now=Date.now();
  for(const [id,job] of jobs)if(job.finished&&(now>=job.expiresAt||performance.now()>=job.expiresMono)){
   jobs.delete(id);if(attempts.get(job.attempt)===job)attempts.delete(job.attempt);job.readback=null;job.accepted=null;
  }
 }
 function clearProtected(){
  for(const job of jobs.values()){job.readback=null;job.accepted=null;}
  active?.controller.abort();
  for(const job of [...queue])finishUnsubmitted(job,'NATIVE_ASYNC_ACCESS_UNAVAILABLE');
 }
 async function authorize(action,phase,attempt,signal,intent=null){
  available();cancelled(signal);
  try{
   requireExecutionAuthor(fixed.authority,fixed.conditions);
   const current=await recheckNativeAttemptScope(ledger,pinned,{signal});
   let privileged=null;if(principal)privileged=await ownerPermit(principal,freeze({...context(action,phase,attempt),intent:clone(intent)}),signal);
   const source=await fenceNativeAttemptScope(ledger,current,{signal});
   available();cancelled(signal);return {current,permit:deliveryPermit(source,...(privileged?[privileged]:[]))};
  }catch(error){
   if(signal?.aborted)throw failure('NATIVE_ASYNC_CANCELLED');
   if(!closed&&error.code!=='NATIVE_ASYNC_CANCELLED')clearProtected();
   throw error;
  }
 }
 function view(job,permit){
  const inspection=job.readback?.value.inspection;
  const value=freeze({schema:'wls.native-job-view.v1',job:job.id,attempt:job.attempt,phase:job.phase,durableAccepted:job.nativeAccepted,cancellationRequested:job.cancelRequested,
   lastObservedCheckpointDigest:job.accepted?.value.checkpointFile.sha256??null,
   nativeState:job.readback?.value.nativeState??null,nativeStatus:job.readback?.value.nativeResponse.status??null,
   nativeDisposition:inspection?.disposition??null,nativeSessionId:inspection?.sessionId??null,nativeExecutionId:inspection?.executionId??null,nativeResultId:inspection?.resultId??null,
   progress:{fraction:null,stage:job.phase},error:job.error,authorization:permit,
   limitation:'Disposable control observations; absent terminal readback is unknown. NCP alone owns durable acceptance and outcome.'});
  const original=clone(value);available();deliveryPermit(permit);return freeze(original);
 }
 function jobArgs(args,extra=[]){
  if(!fields(args,['job',...extra],['signal'])||typeof args.job!=='string'||!/^native-job-[0-9a-f]{32}$/.test(args.job)||args.signal!==undefined&&!(args.signal instanceof AbortSignal))throw failure('NATIVE_ASYNC_JOB_ARGUMENT');
  return {job:args.job,signal:args.signal};
 }
 function lookup(args,extra=[]){
  if(!fields(args,['job',...extra],['signal'])||typeof args.job!=='string'||!/^native-job-[0-9a-f]{32}$/.test(args.job)||args.signal!==undefined&&!(args.signal instanceof AbortSignal))throw failure('NATIVE_ASYNC_JOB_ARGUMENT');
  removeExpired();const job=jobs.get(args.job);if(!job)throw failure('NATIVE_ASYNC_JOB_UNAVAILABLE');return job;
 }
 function trimCache(){
  let bytes=[...jobs.values()].reduce((n,j)=>n+(j.readback?.wire.length??0),0);
  for(const job of jobs.values())if(bytes>MAX_CACHE_BYTES&&job.finished&&job.readback){bytes-=job.readback.wire.length;job.readback=null;}
 }
 async function run(job){
  let original;
  try{
   const {current,permit}=await authorize(job.action,job.action==='execute'?'dispatch':'native-read',job.attempt,job.controller.signal);
   live();cancelled(job.controller.signal);deliveryPermit(permit);
   job.phase='dispatching';job.nativeAccepted=null;job.started=true;job.dispatchMode=mode;
   original=await nativeAsyncAttemptProcess({schema:'wls.native-async-attempt-request.v1',action:job.action,attempt:job.attempt,authorizationValidUntil:permit.validUntil,configuration:current.configuration},{nativeOutputRoot:fixed.nativeOutputRoot,mode:job.dispatchMode,signal:job.controller.signal,timeoutMs:fixed.timeoutMs,onObservation(frame){
    if(frame.schema==='wls.native-attempt-accepted.v1'){
     if(job.action!=='execute'||job.accepted)throw failure('NATIVE_ASYNC_DUPLICATE_CLAIM');
     job.accepted=decodeNativeAccepted(frame,{attempt:job.attempt,nativeScope:pinned.nativeScope,prior:policy});
     policy=freeze(clone(job.accepted.policy));mode='resume';job.nativeAccepted=true;job.phase='native-claimed';
    }else{
     if(!job.accepted||job.dispatchObserved)throw failure('NATIVE_ASYNC_PROVIDER_ORDER');
     decodeNativeProviderDispatch(frame,job.accepted);job.dispatchObserved=true;job.phase='provider-dispatch-observed';
    }
   }});
   const readback=decodeNativeAsyncAttemptReadback(original,{attempt:job.attempt,nativeScope:pinned.nativeScope,prior:policy});
   if(job.dispatchMode==='initialize'&&!job.accepted)throw failure('NATIVE_ASYNC_INITIAL_CLAIM_MISSING');
   if(job.accepted&&(digest(readback.value.inputs.source.binding)!==digest(job.accepted.value.inputs.source)
    ||digest(readback.value.inputs.inspection.binding)!==digest(job.accepted.value.inputs.inspection)))
    throw failure('NATIVE_ASYNC_INPUT_BINDING_CHANGED');
   policy=freeze(clone(readback.policy));mode='resume';job.nativeAccepted=true;
   // Actual native exit/readback wins over a late cancel request. Rights are
   // separately checked for delivery, never used to rewrite the native outcome.
   await authorize(job.action,'delivery',job.attempt,undefined);
   job.readback=readback;job.phase='finished';job.error=null;
  }catch(error){
   job.readback=null;
   if(!job.started){job.nativeAccepted=false;job.phase='not-submitted';job.error=job.controller.signal.aborted?'NATIVE_ASYNC_CANCELLED_BEFORE_DISPATCH':'NATIVE_ASYNC_DISPATCH_UNAVAILABLE';}
   else{job.phase='recovery-required';job.error='NATIVE_ASYNC_RECOVERY_REQUIRED';retired=true;for(const pending of [...queue])finishUnsubmitted(pending,'NATIVE_ASYNC_RECOVERY_REQUIRED');}
  }finally{
   original=null;job.finished=true;job.settledAt=Date.now();job.expiresAt=job.settledAt+CACHE_MS;job.expiresMono=performance.now()+CACHE_MS;releaseSignal(job);active=null;running--;trimCache();job.resolveDone();notify();
  }
 }
 function pump(){
  if(pumping||active||closed||retired||running>=2)return;
  pumping=true;
  try{
   const job=queue[0];if(!job||job.phase!=='queued-unaccepted')return;
   queue.shift();clearTimeout(job.queueTimer);active=job;running++;void run(job);
  }finally{pumping=false;}
 }
 function cancelJob(job){
  job.cancelRequested=true;
  if(job.finished)return;
  if(active===job)job.controller.abort();else{finishUnsubmitted(job,'NATIVE_ASYNC_CANCELLED_BEFORE_DISPATCH');pump();}
 }
 async function submit(args,action='execute'){
  live();removeExpired();
  if(action==='reopen'&&mode==='initialize')throw failure('NATIVE_ASYNC_INITIALIZE_REQUIRES_EXECUTE');
  if(!fields(args,['attempt'],['signal'])||typeof args.attempt!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(args.attempt)||args.signal!==undefined&&!(args.signal instanceof AbortSignal))throw failure('NATIVE_ASYNC_ATTEMPT_ARGUMENT');
  cancelled(args.signal);
  const existing=attempts.get(args.attempt);
  if(existing){if(existing.action!==action)throw failure('NATIVE_ASYNC_ATTEMPT_HANDLE_CONFLICT');const {permit}=await authorize(action,'existing-handle',args.attempt,args.signal);return view(existing,permit);}
  if(queue.length>=MAX_PENDING||jobs.size>=MAX_CACHED_JOBS)throw failure('NATIVE_ASYNC_BACKPRESSURE');
  let resolveDone,resolvePrepared;const done=new Promise(resolve=>resolveDone=resolve),prepared=new Promise(resolve=>resolvePrepared=resolve);
  const job={id:'native-job-'+randomBytes(16).toString('hex'),action,attempt:args.attempt,phase:'authorizing-unaccepted',nativeAccepted:false,cancelRequested:false,error:null,accepted:null,readback:null,dispatchObserved:false,started:false,finished:false,controller:new AbortController(),signal:args.signal??null,abortListener:null,done,resolveDone,prepared,resolvePrepared,expiresAt:Infinity,expiresMono:Infinity};
  jobs.set(job.id,job);attempts.set(job.attempt,job);queue.push(job);job.enqueuedMono=performance.now();
  job.queueTimer=setTimeout(()=>{if(active!==job&&!job.finished){finishUnsubmitted(job,'NATIVE_ASYNC_QUEUE_EXPIRED');pump();}},60000);
  job.abortListener=()=>cancelJob(job);job.signal?.addEventListener('abort',job.abortListener,{once:true});if(job.signal?.aborted)cancelJob(job);
  try{
   const {permit}=await authorize(action,'queue',job.attempt,job.controller.signal);
   if(job.finished)return view(job,permit);
   job.phase='queued-unaccepted';pump();return view(job,permit);
  }catch(error){if(!job.finished)finishUnsubmitted(job,'NATIVE_ASYNC_SUBMISSION_UNAVAILABLE');pump();throw error;}
  finally{job.resolvePrepared();}
 }
 pump.order=()=>queue[0]?.enqueuedMono??Infinity;
 controllers.add(pump);
 function retain(args){
  try{
   available();
   if(!fields(args,['job','intent'],['signal'])||!fields(args.intent,['at','authority','conditions']))throw failure('NATIVE_ASYNC_RETENTION_INTENT');
   const selector=jobArgs(args,['intent']),intent=freeze(clone(args.intent));
   requireExecutionAuthor(intent.authority,intent.conditions);
   if(intent.authority!==fixed.authority||digest(intent.conditions)!==digest(fixed.conditions)||parseTime(intent.at)>Date.now())throw failure('NATIVE_ASYNC_RETENTION_INTENT');
   if(typeof ledger.admit!=='function')throw failure('NATIVE_ASYNC_RETENTION_LEDGER');
   const job=lookup(selector);if(!job.finished||!job.readback)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');
   if(job.retaining)throw failure('NATIVE_ASYNC_RETENTION_BUSY');
   const readback=job.readback;job.retaining=true;
   // Retention consumes a previously verified original result. It has no
   // process/dispatch capability, even after partial admission or cache expiry.
   const task=Promise.resolve().then(async()=>{
    await authorize('retain','before-admission',job.attempt,selector.signal,intent);
    return retainNativeReadback({ledger,readback,pinned,intent,fixed,attempt:job.attempt,signal:selector.signal,authorize,live:available});
   });
   const completed=task.finally(()=>{job.retaining=false;retentions.delete(completed);});retentions.add(completed);return completed;
  }catch(error){return Promise.reject(error);}
 }
 return Object.freeze({
  submit:args=>submit(args),
  reopen:args=>submit(args,'reopen'),
  retain,
  async status(args){args=jobArgs(args);const {permit}=await authorize('status','delivery',null,args.signal);const job=lookup(args);return view(job,permit);},
  async wait(args){args=jobArgs(args);await authorize('wait','before-wait',null,args.signal);const job=lookup(args);await waitOnly(job.done,args.signal);const {permit}=await authorize('wait','delivery',job.attempt,args.signal);return view(job,permit);},
  async inspect(args){args=jobArgs(args);const {permit}=await authorize('inspect','delivery',null,args.signal);const job=lookup(args);if(!job.readback)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');const value=freeze({schema:'wls.native-job-result.v1',job:job.id,attempt:job.attempt,readback:clone(job.readback.value),authorization:permit});available();deliveryPermit(permit);return value;},
  async cancel(args){args=jobArgs(args);const {permit}=await authorize('cancel','control',null,args.signal);const job=lookup(args);cancelJob(job);pump();return view(job,permit);},
  close(){if(closePromise)return closePromise;closed=true;for(const job of [...queue])finishUnsubmitted(job,'NATIVE_ASYNC_OWNER_CLOSED');active?.controller.abort();closePromise=Promise.all([...jobs.values()].flatMap(j=>[j.done,j.prepared]).concat([...retentions].map(p=>p.catch(()=>{})))).then(()=>{for(const job of jobs.values()){job.readback=null;job.accepted=null;}jobs.clear();attempts.clear();controllers.delete(pump);roots.delete(fixed.nativeOutputRoot);notify();});return closePromise;},
 });
}
