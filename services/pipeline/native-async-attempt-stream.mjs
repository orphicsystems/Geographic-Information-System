/** Bounded NDJSON control transport; original native reply bytes remain opaque. */
import {parseStrict} from '../../contracts/codec.ts';
import {decodeNativeTerminal} from './native-async-attempt-readback.mjs';
const descriptors=[
 ['wls.native-attempt-accepted.v1',131072],
 ['wls.native-attempt-provider-dispatch.v1',16384],
 ['wls.native-attempt-terminal.v1',750000],
].map(([schema,max])=>({schema,max,prefix:Buffer.from('{"schema":"'+schema+'",')}));
export function nativeAsyncStream(onObservation){
 if(typeof onObservation!=='function')throw Error('NATIVE_ASYNC_OBSERVER_REQUIRED');
 let buffer=Buffer.alloc(0),accepted=false,provider=false,terminal=null,disposed=false,count=0;
 function consume(line){
  const descriptor=descriptors.find(d=>line.subarray(0,d.prefix.length).equals(d.prefix));
  if(!descriptor||line.length+1>descriptor.max||++count>3)throw Error('NATIVE_ASYNC_FRAME_BUDGET');
  const frame=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(line));
  if(frame.schema!==descriptor.schema||terminal)throw Error('NATIVE_ASYNC_FRAME_ORDER');
  if(frame.schema==='wls.native-attempt-accepted.v1'){
   if(accepted||provider)throw Error('NATIVE_ASYNC_FRAME_ORDER');accepted=true;
  }else if(frame.schema==='wls.native-attempt-provider-dispatch.v1'){
   if(!accepted||provider)throw Error('NATIVE_ASYNC_FRAME_ORDER');provider=true;
  }else{terminal=decodeNativeTerminal(frame);return;}
  const result=onObservation(frame);
  if(result!==undefined){
   // No unowned async callback or rejected Promise can escape this parser.
   Promise.resolve(result).catch(()=>{});throw Error('NATIVE_ASYNC_OBSERVER_MUST_BE_SYNCHRONOUS');
  }
 }
 return {
  push(bytes){
   if(disposed)throw Error('NATIVE_ASYNC_STREAM_DISPOSED');
   if(!Buffer.isBuffer(bytes)||buffer.length+bytes.length>1048576)throw Error('NATIVE_ASYNC_FRAME_BUDGET');
   buffer=Buffer.concat([buffer,bytes]);
   for(let at;(at=buffer.indexOf(10))!==-1;){const line=buffer.subarray(0,at);buffer=buffer.subarray(at+1);consume(line);}
  },
  finish(){if(disposed||buffer.length||!terminal)throw Error('NATIVE_ASYNC_INCOMPLETE_REPLY');const original=Buffer.from(terminal);this.dispose();return original;},
  dispose(){disposed=true;buffer=Buffer.alloc(0);terminal=null;},
 };
}
