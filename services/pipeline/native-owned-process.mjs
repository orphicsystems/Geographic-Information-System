/** Shared fixed native process ownership for synchronous and framed entrypoints. */
import {spawn} from 'node:child_process';
import {isAbsolute,resolve} from 'node:path';
import {jsonWire} from '../../contracts/json-wire.ts';
import {deliveryPermit} from './delivery-permit.mjs';
import {nativeAsyncStream} from './native-async-attempt-stream.mjs';

const ROOT=resolve(import.meta.dirname,'../..');

const MAX_INPUT=131072,MAX_OUTPUT=1048576,MAX_DIAGNOSTIC=65536;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,names)=>object(v)&&Reflect.ownKeys(v).length===names.length
 &&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const failure=code=>Object.assign(Error(code),{code});

export function ownedNativeProcess(request,{nativeOutputRoot,mode,signal,timeoutMs=20000,onObservation},protocol){
 const diagnostic=protocol==='diagnostic'||protocol==='diagnostic-artifact';
 const framed=protocol==='async'||protocol==='diagnostic';
 const config=protocol==='sync'?{module:'wls.native_attempt_worker',schema:'wls.native-attempt-request.v1',ready:'WLS_NATIVE_ATTEMPT_READY\n'}:protocol==='async'?{module:'wls.native_async_attempt_worker',schema:'wls.native-async-attempt-request.v1',ready:'WLS_NATIVE_ASYNC_ATTEMPT_READY\n'}:diagnostic?{module:'wls.native_diagnostic_attempt_worker',schema:'wls.native-diagnostic-attempt-request.v1',ready:'WLS_NATIVE_DIAGNOSTIC_ATTEMPT_READY\n'}:null;
 if(!config||!framed&&onObservation!==undefined||framed&&typeof onObservation!=='function')throw failure('NATIVE_ATTEMPT_PROCESS_PROTOCOL');
 const READY=Buffer.from(config.ready),stream=framed?nativeAsyncStream(onObservation):null;
 if(process.platform!=='linux')throw failure('NATIVE_ATTEMPT_PROCESS_PLATFORM');
 if(typeof nativeOutputRoot!=='string'||!nativeOutputRoot.isWellFormed()
  ||!isAbsolute(nativeOutputRoot)||resolve(nativeOutputRoot)!==nativeOutputRoot
  ||Buffer.byteLength(nativeOutputRoot)>4096||nativeOutputRoot.includes('\0')
  ||!['initialize','resume'].includes(mode))
  throw failure('NATIVE_ATTEMPT_PROCESS_SCOPE');
 const actionDescriptor=object(request)?Object.getOwnPropertyDescriptor(request,'action'):null;
 const replayRequest=protocol==='async'&&actionDescriptor&&'value'in actionDescriptor&&actionDescriptor.value==='replay';
 const artifactRequest=protocol==='diagnostic-artifact';
 if(!fields(request,['schema','action','attempt','authorizationValidUntil','configuration',...(replayRequest?['replay']:[]),...(artifactRequest?['artifactId']:[])])
  ||request.schema!==config.schema
  ||!(artifactRequest?['read-artifact']:protocol==='async'?['execute','reopen','replay']:['execute','reopen']).includes(request.action)
  ||artifactRequest&&(typeof request.artifactId!=='string'||!/^a-[0-9a-f]{64}$/.test(request.artifactId))
  ||typeof request.attempt!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(request.attempt)
  ||!fields(request.configuration,['scope','payload','artifactRefs','sourceBytesBase64'])
  ||mode==='initialize'&&request.action!=='execute')
  throw failure('NATIVE_ATTEMPT_PROCESS_REQUEST');
 if(signal!==undefined&&!(signal instanceof AbortSignal))
  throw failure('NATIVE_ATTEMPT_PROCESS_SIGNAL');
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)
  throw failure('NATIVE_ATTEMPT_PROCESS_TIMEOUT');
 const raw=Buffer.from(jsonWire(request));
 if(raw.length>MAX_INPUT)throw failure('NATIVE_ATTEMPT_PROCESS_INPUT_LIMIT');
 if(signal?.aborted)return Promise.reject(failure('NATIVE_ATTEMPT_PROCESS_CANCELLED_BEFORE_START'));
 deliveryPermit({validUntil:request.authorizationValidUntil});
 return new Promise((yes,no)=>{
  // No request data is interpolated into a shell command. The Python module
  // reads only its fixed trusted bootstrap file; code pins never enter stdin.
  const child=spawn(ROOT+'/.venv/bin/python',[
   '-m',config.module,
   '--owner-pid',String(process.pid),
   '--output-root',nativeOutputRoot,
   '--mode',mode,
  ],{
   cwd:ROOT,env:{PATH:process.env.PATH,PYTHONPATH:ROOT+'/python',PYTHONHASHSEED:'0'},
   stdio:['pipe','pipe','pipe'],detached:true,
  });
  let chunks=[],outputBytes=0,diagnosticBytes=0,handshake=Buffer.alloc(0);
  let ready=false,stopSent=false,exited=false,settled=false;
  let hardFailure=null,requestedStop=null,grace=null,drain=null;
  const hasExited=()=>exited||child.exitCode!==null||child.signalCode!==null;
  const clear=()=>{
   clearTimeout(timer);clearTimeout(grace);clearTimeout(drain);
   signal?.removeEventListener('abort',abort);
  };
  const reject=code=>{
   if(settled)return;settled=true;clear();chunks=[];stream?.dispose();no(failure(code));
  };
  const kill=code=>{
   hardFailure??=code;
   if(hasExited()||!Number.isSafeInteger(child.pid)||child.pid<=0)return;
   try{process.kill(-child.pid,'SIGKILL');}catch{}
  };
  const sendStop=()=>{
   if(hasExited()||!ready||!requestedStop||stopSent)return;
   stopSent=true;try{child.kill('SIGTERM');}catch{}
  };
  const stop=reason=>{
   // An observed actual exit wins over later cancellation/timeout requests.
   if(hasExited()||requestedStop||settled)return;
   requestedStop=reason;
   if(request.action==='reopen'||request.action==='read-artifact'){kill(reason);return;}
   grace=setTimeout(()=>kill(reason+'_UNSEALED'),3000);
   sendStop();
  };
  const abort=()=>stop('NATIVE_ATTEMPT_PROCESS_CANCELLED');
  const timer=setTimeout(()=>stop('NATIVE_ATTEMPT_PROCESS_TIME_LIMIT'),timeoutMs);
  child.on('exit',()=>{
   exited=true;clearTimeout(timer);clearTimeout(grace);
   signal?.removeEventListener('abort',abort);
   if(settled)return;
   // Do not signal a reaped process group. Bounded pipe draining cannot invent
   // a native terminal response if some unexpectedly inherited descriptor stays
   // open after the actual child has exited.
   drain=setTimeout(()=>{
    child.stdout.destroy();child.stderr.destroy();
    reject('NATIVE_ATTEMPT_PROCESS_DRAIN_LIMIT');
   },1000);
  });
  child.stdout.on('data',bytes=>{
   outputBytes+=bytes.length;
   if(outputBytes>MAX_OUTPUT){chunks=[];kill('NATIVE_ATTEMPT_PROCESS_OUTPUT_LIMIT');}
   else if(!hardFailure){
    if(stream){try{stream.push(bytes);}catch{kill('NATIVE_ASYNC_PROCESS_FRAME');}}
    else chunks.push(Buffer.from(bytes));
   }
  });
  child.stderr.on('data',bytes=>{
   diagnosticBytes+=bytes.length;
   if(diagnosticBytes>MAX_DIAGNOSTIC){kill('NATIVE_ATTEMPT_PROCESS_DIAGNOSTIC_LIMIT');return;}
   if(!ready){
    // The ready marker is the exact first line, never a substring of an error.
    const needed=READY.length-handshake.length;
    handshake=Buffer.concat([handshake,bytes.subarray(0,needed)]);
    if(!READY.subarray(0,handshake.length).equals(handshake)){
     kill('NATIVE_ATTEMPT_PROCESS_READY_PROTOCOL');return;
    }
    if(handshake.length===READY.length){ready=true;sendStop();}
   }
   // Diagnostics are counted, never copied into errors or a protected response.
  });
  child.on('error',()=>{
   kill('NATIVE_ATTEMPT_PROCESS_START_FAILED');
   // A failed spawn has no process to await. An error from an already-owned
   // child keeps ownership until its actual exit/close after group termination.
   if(!Number.isSafeInteger(child.pid)||child.pid<=0||hasExited())
    reject('NATIVE_ATTEMPT_PROCESS_START_FAILED');
  });
  child.stdout.on('error',()=>kill('NATIVE_ATTEMPT_PROCESS_OUTPUT_IO'));
  child.stderr.on('error',()=>kill('NATIVE_ATTEMPT_PROCESS_DIAGNOSTIC_IO'));
  child.stdin.on('error',()=>kill('NATIVE_ATTEMPT_PROCESS_INPUT_IO'));
  child.on('close',code=>{
   clear();if(settled)return;
   if(hardFailure||code!==0||!ready||outputBytes===0){
    reject(hardFailure??(requestedStop?requestedStop+'_UNSEALED':'NATIVE_ATTEMPT_PROCESS_FAILED'));
    return;
   }
   // A cooperative stop can still produce a durable native original receipt.
   // Return it unchanged; the native inspector owns its actual disposition.
   let original;
   try{original=stream?stream.finish():Buffer.concat(chunks);}
   catch{reject('NATIVE_ASYNC_PROCESS_FRAME');return;}
   chunks=[];settled=true;yes(original);
  });
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  child.stdin.end(raw);
 });
}
