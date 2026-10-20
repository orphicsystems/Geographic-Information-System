/** Checks every awaited Ledger read/list without introducing storage or authority. */
import {performance} from 'node:perf_hooks';
export function boundedRead(ledger,{signal,deadline}={}){
 const check=()=>{
  if(signal?.aborted)throw Error('cancelled');
  if(deadline!==undefined&&performance.now()>=deadline)throw Error('execution-inspection-time-budget');
 };
 const invoke=async(method,args)=>{check();const value=await ledger[method](...args);check();return value;};
 return {check,ledger:Object.freeze({read:(...args)=>invoke('read',args),list:(...args)=>invoke('list',args)})};
}
