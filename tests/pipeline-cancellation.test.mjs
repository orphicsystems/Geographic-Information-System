import test from 'node:test';import assert from 'node:assert/strict';
import {pipelineCall} from '../services/pipeline/runtime.mjs';
test('cooperative cancellation retains a sealed native NCP occurrence',{timeout:15000},async()=>{
 const cancelled=new AbortController();const payload={samples:Array.from({length:2048},(_,i)=>({id:'fixture:'+i,availableAt:'2026-01-01T00:00:00Z',eventSeconds:i,value:i%17})),cutoff:'2026-10-19T00:00:00Z',interval_seconds:1};
 const timer=setTimeout(()=>cancelled.abort(),200);
 try{
  const occurrence=await pipelineCall({action:'analyze',operation:'wls.temporal-features.v1',inputRefs:['fixture:retained-series'],payload},{signal:cancelled.signal});
  assert.equal(occurrence.execution.status,'refused');assert.equal(occurrence.execution.refusal.code,'worker_cancelled');assert.equal(occurrence.disposition,'cancelled');assert.equal(occurrence.result,null);
  assert.equal(await pipelineCall({action:'reopen',execution:occurrence.execution,result:null}),null);
  const changed=structuredClone(occurrence.execution);changed.refusal.code='changed';await assert.rejects(pipelineCall({action:'reopen',execution:changed,result:null}),/FAILED/);
 }finally{clearTimeout(timer);}
});
