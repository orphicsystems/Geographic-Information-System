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
import {nativeDiagnosticAttemptProcess,nativeDiagnosticArtifactProcess} from './native-diagnostic-attempt-process.mjs';
import {decodeDiagnosticArtifact} from './native-worker-diagnostics.mjs';
import {retainDiagnosticReadback} from './native-diagnostic-retention.mjs';
import {decodeNativeAccepted,decodeDiagnosticAccepted,decodeNativeProviderDispatch} from './native-async-attempt-readback.mjs';
import {decodeNativeAsyncAttemptReadback,decodeNativeDiagnosticAttemptReadback} from './native-attempt-readback.mjs';
import {retainNativeReadback,retainNativeOutcomeReadback,verifyNativeDocument,admitNativeDocument} from './native-attempt-retention.mjs';
import {parseTime} from '../query-api/query.mjs';
import {boundedRead} from './read-budget.mjs';
import {nativeReplayPlan,nativeReplayLineagePlan,nativeReplayOutcomeLineagePlan,nativeDiagnosticReplayPlan,nativeDiagnosticReplayLineagePlan} from './native-replay-plan.mjs';
import {sha} from '../../adapters/persistent-ledger.mjs';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,required,optional=[])=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Reflect.ownKeys(v).every(k=>typeof k==='string'&&(required.includes(k)||optional.includes(k))&&'value'in Object.getOwnPropertyDescriptor(v,k));
const clone=v=>parseStrict(jsonWire(v)),failure=code=>Object.assign(Error(code),{code});
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
const cancelled=signal=>{if(signal?.aborted)throw failure('NATIVE_ASYNC_CANCELLED');};
const MAX_PENDING=2,MAX_CACHED_JOBS=8,CACHE_MS=300000,MAX_CACHE_BYTES=8388608;
const controllers=new Set(),roots=new Set();let running=0,diagnosticRetentions=0,diagnosticReads=0;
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
export const openNativeAttemptController=(ledger,options)=>openController(ledger,options,false);
export const openNativeDiagnosticAttemptController=(ledger,options)=>openController(ledger,options,true);
async function openController(ledger,options,diagnostics){
 const selectedPolicy=diagnostics?'wls.point-native-attempt-4k.diagnostics.v1':'wls.point-native-attempt-4k.async.v1';
 const processAttempt=diagnostics?nativeDiagnosticAttemptProcess:nativeAsyncAttemptProcess;
 const decodeAttempt=diagnostics?decodeNativeDiagnosticAttemptReadback:decodeNativeAsyncAttemptReadback;
 const decodeAccepted=diagnostics?decodeDiagnosticAccepted:decodeNativeAccepted;
 const requestSchema=diagnostics?'wls.native-diagnostic-attempt-request.v1':'wls.native-async-attempt-request.v1';
 const planReplay=diagnostics?nativeDiagnosticReplayPlan:nativeReplayPlan;
 const originalRetentionPrefix=diagnostics?'wls:ncp-diagnostic-attempt:':'wls:ncp-attempt:';
 if(!fields(options,['inputRef','product','cutoff','purpose','operation','nativeOutputRoot','mode','authority','conditions','resourcePolicy'],['authorizeOwner','timeoutMs','signal'])||options.operation!=='wls.geo.inspect-source.v1'||options.resourcePolicy!==selectedPolicy||!['initialize','resume'].includes(options.mode)||typeof options.nativeOutputRoot!=='string'||!options.nativeOutputRoot.isWellFormed()||!isAbsolute(options.nativeOutputRoot)||resolve(options.nativeOutputRoot)!==options.nativeOutputRoot||Buffer.byteLength(options.nativeOutputRoot)>4096||options.nativeOutputRoot.includes('\0')||(diagnostics||options.authorizeOwner!==undefined)&&typeof options.authorizeOwner!=='function'||options.signal!==undefined&&!(options.signal instanceof AbortSignal)||options.timeoutMs!==undefined&&(!Number.isSafeInteger(options.timeoutMs)||options.timeoutMs<1||options.timeoutMs>60000))throw failure('NATIVE_ASYNC_OWNER_OPTIONS');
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
 const jobs=new Map(),attempts=new Map(),queue=[],retentions=new Set(),readDeliveries=new Set();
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
   jobs.delete(id);if(attempts.get(job.attempt)===job)attempts.delete(job.attempt);job.readback=null;job.accepted=null;job.replayPlan=null;job.replayIntent=null;job.replay=null;job.artifact=null;job.originalReadback=null;
  }
 }
 function clearProtected(){
  for(const job of jobs.values()){job.readback=null;job.accepted=null;job.replayPlan=null;job.replayIntent=null;job.replay=null;job.artifact=null;job.originalReadback=null;}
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
   replayIntentRef:job.replayPlan?.intentRef??null,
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
 async function verifyReplayRecords(plan,action,signal,intent){
  for(const request of [...plan.originalPlan.records,...plan.records]){
   const {permit}=await authorize(action,'replay-control-readback',plan.attempt,signal,intent);
   available();cancelled(signal);deliveryPermit(permit);await verifyNativeDocument(ledger,request);
  }
 }
 async function restoreReplayControl(job){
  const signal=job.controller.signal;
  await authorize('reopen','replay-control-read',job.attempt,signal);
  const intentRef='wls:ncp-replay-intent:'+job.attempt;
  const retained=await boundedRead(ledger,{signal,deadline:performance.now()+5000}).ledger.read(intentRef);
  if(retained.bytes.length>16384)throw failure('NATIVE_REPLAY_INTENT_BUDGET');
  const body=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(retained.bytes));
  const original=body.original?.attempt;
  if(job.attempt!=='replay_'+digest(body).slice(7)||typeof original!=='string'
   ||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(original)||original.startsWith('replay_'))throw failure('NATIVE_REPLAY_CONTROL_UNAVAILABLE');
  const {current,permit}=await authorize('reopen','original-native-read',job.attempt,signal,body);
  live();cancelled(signal);deliveryPermit(permit);job.started=true;job.nativeAccepted=null;job.phase='dispatching';
  // Both processes in this recovery path are read-only. The existing global
  // and per-root slot remains held across them; no writer can overlap here.
  const wire=await processAttempt({schema:requestSchema,
   action:'reopen',attempt:original,authorizationValidUntil:permit.validUntil,configuration:current.configuration},
   {nativeOutputRoot:fixed.nativeOutputRoot,mode:'resume',signal,timeoutMs:fixed.timeoutMs,
    onObservation(){throw failure('NATIVE_REPLAY_READ_EMITTED_CLAIM');}});
  const readback=decodeAttempt(wire,{attempt:original,nativeScope:pinned.nativeScope,prior:policy});
  policy=freeze(clone(readback.policy));
  const receiptRef=originalRetentionPrefix+readback.value.inspection?.executionId;
  await authorize('reopen','original-canonical-read',job.attempt,signal,body);
  const receipt=await boundedRead(ledger,{signal,deadline:performance.now()+5000}).ledger.read(receiptRef);
  const value=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(receipt.bytes));
  const plan=planReplay(readback,pinned,value,
   {requestId:body.requestId,at:body.at,authority:body.authority,conditions:body.conditions},fixed);
  if(plan.attempt!==job.attempt||plan.intentRef!==intentRef)throw failure('NATIVE_REPLAY_CONTROL_UNAVAILABLE');
  await verifyReplayRecords(plan,'reopen',signal,plan.body);
  job.replayPlan=plan;job.replayIntent=freeze(clone(plan.body));
 }
 async function run(job){
  let original;
  try{
   if(job.action==='read-artifact'){
    const {current,permit}=await authorize('readDiagnosticArtifact','native-read',job.attempt,job.controller.signal);
    live();cancelled(job.controller.signal);deliveryPermit(permit);job.started=true;
    original=await nativeDiagnosticArtifactProcess({schema:requestSchema,action:'read-artifact',
     attempt:job.attempt,artifactId:job.artifactId,authorizationValidUntil:permit.validUntil,configuration:current.configuration},
     {nativeOutputRoot:fixed.nativeOutputRoot,mode:'resume',signal:job.controller.signal,timeoutMs:fixed.timeoutMs});
    decodeDiagnosticArtifact(original,{readback:job.originalReadback,nativeScope:pinned.nativeScope,artifactId:job.artifactId});
    await authorize('readDiagnosticArtifact','delivery',job.attempt,job.controller.signal);
    job.artifact=original;job.phase='finished';job.error=null;return;
   }
   if(job.action==='reopen'&&job.attempt.startsWith('replay_'))await restoreReplayControl(job);
   const {current,permit}=await authorize(job.action,job.action==='reopen'?'native-read':'dispatch',job.attempt,job.controller.signal,job.replayIntent??null);
   live();cancelled(job.controller.signal);deliveryPermit(permit);
   job.phase='dispatching';job.nativeAccepted=null;job.started=true;job.dispatchMode=mode;
   original=await processAttempt({schema:requestSchema,action:job.action,attempt:job.attempt,authorizationValidUntil:permit.validUntil,configuration:current.configuration,...(job.replay?{replay:job.replay}:{})},{nativeOutputRoot:fixed.nativeOutputRoot,mode:job.dispatchMode,signal:job.controller.signal,timeoutMs:fixed.timeoutMs,onObservation(frame){
    if(frame.schema==='wls.native-attempt-accepted.v1'){
     if(job.action==='reopen'||job.accepted)throw failure('NATIVE_ASYNC_DUPLICATE_CLAIM');
     job.accepted=decodeAccepted(frame,{attempt:job.attempt,nativeScope:pinned.nativeScope,prior:policy});
     policy=freeze(clone(job.accepted.policy));mode='resume';job.nativeAccepted=true;job.phase='native-claimed';
    }else{
     if(!job.accepted||job.dispatchObserved)throw failure('NATIVE_ASYNC_PROVIDER_ORDER');
     decodeNativeProviderDispatch(frame,job.accepted);job.dispatchObserved=true;job.phase='provider-dispatch-observed';
    }
   }});
   const readback=decodeAttempt(original,{attempt:job.attempt,nativeScope:pinned.nativeScope,prior:policy});
   if(job.dispatchMode==='initialize'&&!job.accepted)throw failure('NATIVE_ASYNC_INITIAL_CLAIM_MISSING');
   if(job.accepted&&(digest(readback.value.inputs.source.binding)!==digest(job.accepted.value.inputs.source)
    ||digest(readback.value.inputs.inspection.binding)!==digest(job.accepted.value.inputs.inspection)))
    throw failure('NATIVE_ASYNC_INPUT_BINDING_CHANGED');
   policy=freeze(clone(readback.policy));mode='resume';job.nativeAccepted=true;
   // Actual native exit/readback wins over a late cancel request. Rights are
   // separately checked for delivery, never used to rewrite the native outcome.
   await authorize(job.action,'delivery',job.attempt,undefined,job.replayIntent??null);
   job.readback=readback;job.phase='finished';job.error=null;
  }catch(error){
   job.readback=null;job.artifact=null;
   if(!job.started){job.nativeAccepted=false;job.phase='not-submitted';job.error=job.controller.signal.aborted?'NATIVE_ASYNC_CANCELLED_BEFORE_DISPATCH':'NATIVE_ASYNC_DISPATCH_UNAVAILABLE';}
   else{job.phase='recovery-required';job.error='NATIVE_ASYNC_RECOVERY_REQUIRED';retired=true;for(const pending of [...queue])finishUnsubmitted(pending,'NATIVE_ASYNC_RECOVERY_REQUIRED');}
  }finally{
   original=null;job.originalReadback=null;job.finished=true;job.settledAt=Date.now();job.expiresAt=job.settledAt+CACHE_MS;job.expiresMono=performance.now()+CACHE_MS;releaseSignal(job);active=null;running--;trimCache();job.resolveDone();notify();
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
 async function submit(args,action='execute',replayPlan=null,artifact=null){
  live();removeExpired();
  if(action!=='execute'&&mode==='initialize')throw failure('NATIVE_ASYNC_INITIALIZE_REQUIRES_EXECUTE');
  if(!fields(args,['attempt'],['signal'])||typeof args.attempt!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(args.attempt)||args.signal!==undefined&&!(args.signal instanceof AbortSignal))throw failure('NATIVE_ASYNC_ATTEMPT_ARGUMENT');
  cancelled(args.signal);
  if(action==='execute'&&args.attempt.startsWith('replay_'))throw failure('NATIVE_REPLAY_RESERVED_ATTEMPT');
  const existing=artifact?null:attempts.get(args.attempt);
  if(existing){if(existing.action!==action)throw failure('NATIVE_ASYNC_ATTEMPT_HANDLE_CONFLICT');const {permit}=await authorize(action,'existing-handle',args.attempt,args.signal,existing.replayIntent??null);return view(existing,permit);}
  if(queue.length>=MAX_PENDING||!artifact&&[...jobs.values()].filter(j=>j.action!=='read-artifact').length>=MAX_CACHED_JOBS)throw failure('NATIVE_ASYNC_BACKPRESSURE');
  let resolveDone,resolvePrepared;const done=new Promise(resolve=>resolveDone=resolve),prepared=new Promise(resolve=>resolvePrepared=resolve);
  const job={id:'native-job-'+randomBytes(16).toString('hex'),action,attempt:args.attempt,phase:'authorizing-unaccepted',nativeAccepted:false,cancelRequested:false,error:null,accepted:null,readback:null,dispatchObserved:false,started:false,finished:false,controller:new AbortController(),signal:args.signal??null,abortListener:null,done,resolveDone,prepared,resolvePrepared,expiresAt:Infinity,expiresMono:Infinity};
  if(artifact){job.artifactId=artifact.id;job.originalReadback=artifact.readback;}
  if(replayPlan){
   const request=replayPlan.records.at(-1),bytes=request.bytes;
   job.replay=freeze({intentRef:replayPlan.intentRef,intentFile:{sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')}});
   job.replayIntent=freeze(clone(replayPlan.body));job.replayPlan=replayPlan;
  }
  jobs.set(job.id,job);if(!artifact)attempts.set(job.attempt,job);queue.push(job);job.enqueuedMono=performance.now();
  job.queueTimer=setTimeout(()=>{if(active!==job&&!job.finished){finishUnsubmitted(job,'NATIVE_ASYNC_QUEUE_EXPIRED');pump();}},60000);
  job.abortListener=()=>cancelJob(job);job.signal?.addEventListener('abort',job.abortListener,{once:true});if(job.signal?.aborted)cancelJob(job);
  try{
   const {permit}=await authorize(action,'queue',job.attempt,job.controller.signal,job.replayIntent??null);
   if(job.finished)return view(job,permit);
   job.phase='queued-unaccepted';pump();return view(job,permit);
  }catch(error){if(!job.finished)finishUnsubmitted(job,'NATIVE_ASYNC_SUBMISSION_UNAVAILABLE');if(artifact){job.originalReadback=null;job.artifact=null;jobs.delete(job.id);}pump();throw error;}
  finally{job.resolvePrepared();}
 }
 pump.order=()=>queue[0]?.enqueuedMono??Infinity;
 controllers.add(pump);
 function replay(args){
  try{
   live();
   if(!fields(args,['job','intent'],['signal'])||!fields(args.intent,['requestId','at','authority','conditions']))throw failure('NATIVE_REPLAY_INTENT');
   const selector=jobArgs(args,['intent']),intent=freeze(clone(args.intent));
   requireExecutionAuthor(intent.authority,intent.conditions);
   if(typeof intent.requestId!=='string'||!/^replay-request-[0-9a-f]{32}$/.test(intent.requestId)
    ||intent.authority!==fixed.authority||digest(intent.conditions)!==digest(fixed.conditions)
    ||parseTime(intent.at)>Date.now())throw failure('NATIVE_REPLAY_INTENT');
   const originalJob=lookup(selector);
   if(!originalJob.finished||!originalJob.readback)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');
   if(originalJob.readback.value.nativeState!=='finished'||originalJob.readback.value.nativeResponse.status!=='completed'
    ||originalJob.readback.value.inspection?.retentionEligible!==true)throw failure('NATIVE_REPLAY_ORIGINAL_NOT_QUALIFIED');
   if(originalJob.attempt.startsWith('replay_'))throw failure('NATIVE_REPLAY_RECURSIVE_PROFILE_UNAVAILABLE');
   if(originalJob.preparingReplay)throw failure('NATIVE_REPLAY_PREPARATION_BUSY');
   if(typeof ledger.admit!=='function')throw failure('NATIVE_ASYNC_RETENTION_LEDGER');
   const readback=originalJob.readback;originalJob.preparingReplay=true;
   const task=Promise.resolve().then(async()=>{
    await authorize('replay','original-retention',originalJob.attempt,selector.signal,intent);
    const receiptRef=originalRetentionPrefix+readback.value.inspection?.executionId;
    const receipt=await boundedRead(ledger,{signal:selector.signal,deadline:performance.now()+5000}).ledger.read(receiptRef);
    const value=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(receipt.bytes));
    const plan=planReplay(readback,pinned,value,intent,fixed);
    for(const request of plan.originalPlan.records){
     const {permit}=await authorize('replay','original-readback',plan.attempt,selector.signal,plan.body);
     live();cancelled(selector.signal);deliveryPermit(permit);await verifyNativeDocument(ledger,request);
    }
    for(const request of plan.records){
     const {permit}=await authorize('replay','intent-admission',plan.attempt,selector.signal,plan.body);
     live();cancelled(selector.signal);deliveryPermit(permit);await admitNativeDocument(ledger,request);
    }
    return submit({attempt:plan.attempt,...(selector.signal?{signal:selector.signal}:{})},'replay',plan);
   });
   const completed=task.finally(()=>{originalJob.preparingReplay=false;retentions.delete(completed);});retentions.add(completed);return completed;
  }catch(error){return Promise.reject(error);}
 }
 function retain(args,outcome=false){
  try{
   available();
   if(diagnostics)throw failure('NATIVE_DIAGNOSTIC_USE_SEPARATE_RETENTION');
   if(!fields(args,['job','intent'],['signal'])||!fields(args.intent,['at','authority','conditions']))throw failure('NATIVE_ASYNC_RETENTION_INTENT');
   const selector=jobArgs(args,['intent']),intent=freeze(clone(args.intent));
   requireExecutionAuthor(intent.authority,intent.conditions);
   if(intent.authority!==fixed.authority||digest(intent.conditions)!==digest(fixed.conditions)||parseTime(intent.at)>Date.now())throw failure('NATIVE_ASYNC_RETENTION_INTENT');
   if(typeof ledger.admit!=='function')throw failure('NATIVE_ASYNC_RETENTION_LEDGER');
   const job=lookup(selector);if(!job.finished||!job.readback)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');
   if(job.retaining)throw failure('NATIVE_ASYNC_RETENTION_BUSY');
   const readback=job.readback,action=outcome?'retainOutcome':'retain';job.retaining=true;
   // Retention consumes a previously verified original result. It has no
   // process/dispatch capability, even after partial admission or cache expiry.
   const task=Promise.resolve().then(async()=>{
    await authorize(action,'before-admission',job.attempt,selector.signal,intent);
    if(job.attempt.startsWith('replay_')){
     if(!job.replayPlan)throw failure('NATIVE_REPLAY_CONTROL_UNAVAILABLE');
     await verifyReplayRecords(job.replayPlan,action,selector.signal,intent);
    }
    const retained=await (outcome?retainNativeOutcomeReadback:retainNativeReadback)({ledger,readback,pinned,intent,fixed,attempt:job.attempt,signal:selector.signal,authorize,live:available});
    if(!job.replayPlan)return retained;
    const lineage=(outcome?nativeReplayOutcomeLineagePlan:nativeReplayLineagePlan)(readback,pinned,job.replayPlan,intent,fixed);
    const {permit}=await authorize(action,'lineage-admission',job.attempt,selector.signal,intent);
    available();cancelled(selector.signal);deliveryPermit(permit);
    const admission=await admitNativeDocument(ledger,lineage.request);
    const delivered=await authorize(action,'delivery',job.attempt,undefined,intent);
    available();deliveryPermit(delivered.permit);
    return freeze({...retained,schema:outcome?'wls.native-replay-outcome-retained.v1':'wls.native-replay-retained.v1',replayLineageRef:lineage.id,
     lineageAdmission:admission,authorization:delivered.permit});
   });
   const completed=task.finally(()=>{job.retaining=false;retentions.delete(completed);});retentions.add(completed);return completed;
  }catch(error){return Promise.reject(error);}
 }
 async function readDiagnosticArtifactOwned(args){
  live();
  if(!diagnostics||!fields(args,['job','artifactId'],['signal'])||typeof args.artifactId!=='string'||!/^a-[0-9a-f]{64}$/.test(args.artifactId))throw failure('NATIVE_DIAGNOSTIC_ARTIFACT_ARGUMENT');
  const selector=jobArgs(args,['artifactId']),originalJob=lookup(selector),readback=originalJob.readback;
  if(!originalJob.finished||!readback||readback.value.diagnostics.state!=='bound')throw failure('NATIVE_DIAGNOSTIC_RESULT_UNAVAILABLE');
  const d=readback.value.diagnostics;
  if(![d.receipt,...Object.values(d.streams).flatMap(s=>s.parts)].some(b=>b.artifact_id===args.artifactId))throw failure('NATIVE_DIAGNOSTIC_ARTIFACT_SCOPE');
  // Count the entire read, including final authorization after native exit.
  // Queue/process counters alone do not bound those completed raw buffers.
  if(diagnosticReads>=2)throw failure('NATIVE_DIAGNOSTIC_READ_CAPACITY');
  diagnosticReads++;
  let temporary;
  try{
   const queued=await submit({attempt:originalJob.attempt,...(selector.signal?{signal:selector.signal}:{})},'read-artifact',null,{id:args.artifactId,readback});
   temporary=jobs.get(queued.job);if(!temporary)throw failure('NATIVE_DIAGNOSTIC_READ_UNAVAILABLE');
   // The same global two-process and per-root queue owns every artifact read.
   await waitOnly(temporary.done,selector.signal);
   if(!temporary.artifact)throw failure('NATIVE_DIAGNOSTIC_READ_UNAVAILABLE');
   const {permit}=await authorize('readDiagnosticArtifact','delivery',originalJob.attempt,selector.signal);
   const bytes=Buffer.from(temporary.artifact);available();cancelled(selector.signal);deliveryPermit(permit);
   return {schema:'wls.native-diagnostic-artifact-delivery.v1',bytes,authorization:permit};
  }finally{
   try{
    if(temporary){
     if(!temporary.finished){cancelJob(temporary);await temporary.done;}
     temporary.artifact=null;temporary.originalReadback=null;jobs.delete(temporary.id);
    }
   }finally{diagnosticReads--;}
  }
 }
 function readDiagnosticArtifact(args){
  const task=readDiagnosticArtifactOwned(args);
  const completed=task.finally(()=>readDeliveries.delete(completed));
  readDeliveries.add(completed);return completed;
 }
 function retainDiagnostics(args){
  try{
   live();
   if(!diagnostics||!fields(args,['job','intent'],['signal'])||!fields(args.intent,['at','authority','conditions']))throw failure('NATIVE_DIAGNOSTIC_RETENTION_INTENT');
   const selector=jobArgs(args,['intent']),intent=freeze(clone(args.intent));
   requireExecutionAuthor(intent.authority,intent.conditions);
   if(intent.authority!==fixed.authority||digest(intent.conditions)!==digest(fixed.conditions)||parseTime(intent.at)>Date.now())throw failure('NATIVE_DIAGNOSTIC_RETENTION_INTENT');
   if(typeof ledger.admit!=='function')throw failure('NATIVE_ASYNC_RETENTION_LEDGER');
   const job=lookup(selector),readback=job.readback;
   if(!job.finished||!readback||readback.value.nativeState!=='finished'||!readback.value.inspection)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');
   if(job.retaining||diagnosticRetentions>=2)throw failure('NATIVE_DIAGNOSTIC_RETENTION_BUSY');
   const identity=digest(intent);
   if(job.diagnosticIntentDigest&&job.diagnosticIntentDigest!==identity)throw failure('NATIVE_DIAGNOSTIC_RETENTION_INTENT_CHANGED');
   job.diagnosticIntentDigest=identity;job.retaining=true;diagnosticRetentions++;
   const task=Promise.resolve().then(async()=>{
    const captures=new Map();
    try{
     await authorize('retainDiagnostics','before-read',job.attempt,selector.signal,intent);
     if(job.attempt.startsWith('replay_')){
      if(!job.replayPlan)throw failure('NATIVE_REPLAY_CONTROL_UNAVAILABLE');
      await verifyReplayRecords(job.replayPlan,'retainDiagnostics',selector.signal,intent);
     }
     const d=readback.value.diagnostics;
     if(d.state==='bound')for(const b of [d.receipt,...Object.values(d.streams).flatMap(s=>s.parts)]){
      const delivered=await readDiagnosticArtifact({...selector,artifactId:b.artifact_id});
      captures.set(b.artifact_id,decodeDiagnosticArtifact(delivered.bytes,{readback,nativeScope:pinned.nativeScope,artifactId:b.artifact_id}));
     }
     let result=await retainDiagnosticReadback({ledger,readback,pinned,intent,fixed,attempt:job.attempt,
      signal:selector.signal,authorize,live:available,captures});
     if(job.replayPlan){
      const lineage=nativeDiagnosticReplayLineagePlan(readback,pinned,job.replayPlan,intent,fixed,captures);
      const {permit}=await authorize('retainDiagnostics','lineage-admission',job.attempt,selector.signal,intent);
      available();cancelled(selector.signal);deliveryPermit(permit);
      const admission=await admitNativeDocument(ledger,lineage.request);
      const {permit:delivery}=await authorize('retainDiagnostics','delivery',job.attempt,undefined,intent);
      available();deliveryPermit(delivery);
      result={...result,schema:'wls.native-diagnostic-replay-retained.v1',replayLineageRef:lineage.id,
       lineageAdmission:admission,authorization:delivery};
     }
     const delivered=freeze(clone(result));available();deliveryPermit(delivered.authorization);return delivered;
    }finally{captures.clear();}
   });
   const completed=task.finally(()=>{job.retaining=false;diagnosticRetentions--;retentions.delete(completed);});
   retentions.add(completed);return completed;
  }catch(error){return Promise.reject(error);}
 }
 return Object.freeze({
  submit:args=>submit(args),
  reopen:args=>submit(args,'reopen'),
  replay,
  retain:args=>retain(args),
  retainOutcome:args=>retain(args,true),
  ...(diagnostics?{readDiagnosticArtifact,retainDiagnostics}:{}),
  async status(args){args=jobArgs(args);const {permit}=await authorize('status','delivery',null,args.signal);const job=lookup(args);return view(job,permit);},
  async wait(args){args=jobArgs(args);await authorize('wait','before-wait',null,args.signal);const job=lookup(args);await waitOnly(job.done,args.signal);const {permit}=await authorize('wait','delivery',job.attempt,args.signal);return view(job,permit);},
  async inspect(args){args=jobArgs(args);const {permit}=await authorize('inspect','delivery',null,args.signal);const job=lookup(args);if(!job.readback)throw failure('NATIVE_ASYNC_RESULT_UNAVAILABLE');const value=freeze({schema:'wls.native-job-result.v1',job:job.id,attempt:job.attempt,readback:clone(job.readback.value),replayControl:job.replayPlan?{intentRef:job.replayPlan.intentRef,requestRef:job.replayPlan.requestRef,original:clone(job.replayPlan.body.original)}:null,authorization:permit});available();deliveryPermit(permit);return value;},
  async cancel(args){args=jobArgs(args);const {permit}=await authorize('cancel','control',null,args.signal);const job=lookup(args);cancelJob(job);pump();return view(job,permit);},
  close(){if(closePromise)return closePromise;closed=true;for(const job of [...queue])finishUnsubmitted(job,'NATIVE_ASYNC_OWNER_CLOSED');active?.controller.abort();closePromise=Promise.all([...jobs.values()].flatMap(j=>[j.done,j.prepared]).concat([...retentions,...readDeliveries].map(p=>p.catch(()=>{})))).then(()=>{for(const job of jobs.values()){job.readback=null;job.accepted=null;job.replayPlan=null;job.replayIntent=null;job.replay=null;job.artifact=null;job.originalReadback=null;}jobs.clear();attempts.clear();controllers.delete(pump);roots.delete(fixed.nativeOutputRoot);notify();});return closePromise;},
 });
}
