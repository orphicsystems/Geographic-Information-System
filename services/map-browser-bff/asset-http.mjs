/** Synchronous asset response commit; its lifetime remains owned until finish/close. */
import {performance} from 'node:perf_hooks';
import {jsonWire} from '../../contracts/json-wire.ts';
import {AssetTransportError} from './assets.mjs';

export function sendAssetResponse(context,response,{signal,deadline,validUntil}){
 const {res,headers,check}=context;
 if(typeof check!=='function'||!(signal instanceof AbortSignal)
  ||!Number.isFinite(deadline)||!Number.isSafeInteger(validUntil))
  throw new AssetTransportError('asset-response-contract');
 const bytes=response.kind==='descriptor'?Buffer.from(jsonWire(response.body)):response.body;
 if(!Buffer.isBuffer(bytes)||bytes.length>65536)
  throw new AssetTransportError('asset-response-budget');
 // Encoding and all host/session checks precede the last synchronous time test.
 check();
 if(signal.aborted||res.destroyed||res.headersSent||res.writableEnded)
  throw new AssetTransportError('asset-response-unavailable',410);
 if(performance.now()>=deadline)throw new AssetTransportError('asset-read-time-budget',408);
 if(Date.now()>=validUntil)throw new AssetTransportError('rights-blocked',403);
 const finished=new Promise((resolve,reject)=>{
  let settled=false,timer;
  const cleanup=()=>{clearTimeout(timer);res.off('finish',done);res.off('close',closed);res.off('error',failed);signal.removeEventListener('abort',aborted);};
  const settle=error=>{if(settled)return;settled=true;cleanup();if(error)reject(error);else resolve();};
  const done=()=>settle();
  const closed=()=>settle(res.writableFinished?null:new AssetTransportError('asset-response-closed',410));
  const failed=()=>settle(new AssetTransportError('asset-response-unavailable',410));
  const aborted=()=>{settle(new AssetTransportError('asset-read-cancelled'));res.destroy();};
  const expired=()=>{settle(new AssetTransportError('asset-response-expired',410));res.destroy();};
  // Register before writeHead/end: a finish/close cannot escape permit ownership.
  res.once('finish',done);res.once('close',closed);res.once('error',failed);
  signal.addEventListener('abort',aborted,{once:true});
  timer=setTimeout(expired,Math.max(1,Math.ceil(Math.min(validUntil-Date.now(),deadline-performance.now()))));
  timer.unref?.();
  try{
   check();
   if(signal.aborted)throw new AssetTransportError('asset-read-cancelled');
   if(performance.now()>=deadline)throw new AssetTransportError('asset-read-time-budget',408);
   if(Date.now()>=validUntil)throw new AssetTransportError('rights-blocked',403);
   res.writeHead(response.status,{...headers,...response.headers,'Content-Length':String(bytes.length)});
   res.end(bytes);
  }catch(error){settle(error);if(res.headersSent)res.destroy();}
 });
 return {finished};
}
