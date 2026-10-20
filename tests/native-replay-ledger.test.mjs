/** Actual native Ledger and NCP replay, with authored source/permission declarations. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {openNativeAttemptController,openNativeDiagnosticAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {memory,options} from './support/native_attempt_controller_fixture.mjs';

for(const diagnostic of [false,true]){
 const openController=diagnostic?openNativeDiagnosticAttemptController:openNativeAttemptController;
 const ownerOptions=(root,extra={})=>options(root,{...(diagnostic?{resourcePolicy:'wls.point-native-attempt-4k.diagnostics.v1',authorizeOwner:async()=>({validUntil:Date.now()+60000})}:{}),...extra});
 const retain=diagnostic?'retainDiagnostics':'retain';
 const lineageKind=diagnostic?'wls:ncp-diagnostic-replay-lineage':'wls:ncp-replay-lineage';
 const moduleName=diagnostic?'wls.native_diagnostic_attempt_worker':'wls.native_async_attempt_worker';
 test(`${diagnostic?'diagnostic':'legacy'} canonical replay intent precedes original native replay and immutable transport retries cannot execute twice`,{timeout:90000},async()=>{
 const directory=await mkdtemp('/tmp/wls-native-replay-ledger-'),actions=[];
 const originalSpawn=childProcess.spawn;let ledger,controller,releaseBlockedGuard=()=>{};
 childProcess.spawn=function(...args){
  const child=Reflect.apply(originalSpawn,this,args);
  if(args[1]?.includes(moduleName)){
   const end=child.stdin.end;
   child.stdin.end=function(raw,...rest){actions.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }
  return child;
 };syncBuiltinESMExports();
 try{
  ledger=await openLedger(directory+'/ledger');const authored=memory();
  for(const r of authored.records.values()){
   const data=r.row.data,ruling=data.ruling;
   await ledger.admit({bytes:r.bytes,candidate:data.candidate,corpusId:data.corpusId,releaseId:data.releaseId,authority:ruling.authority,ruledAt:ruling.ruledAt});
  }
  let failIntent=true,failLineage=true,holdGuard=false,revokeOnGuard=false,releaseGuard,guardSeen,corruptRead=null;
  const guardHeld=new Promise(resolve=>guardSeen=resolve),guardRelease=new Promise(resolve=>{releaseGuard=resolve;releaseBlockedGuard=resolve;});
  const adapter={...ledger,
   async read(id){const result=await ledger.read(id);return id===corruptRead?{...result,bytes:Buffer.concat([result.bytes,Buffer.from(' ')])}:result;},
   async admit(request){
   if(failIntent&&request.candidate.assertion.predicate==='wls:ncp-replay-intent'){
    failIntent=false;throw Error('Authored interruption after canonical request guard');
   }
   if(failLineage&&request.candidate.assertion.predicate===lineageKind){
    failLineage=false;throw Error('Authored interruption after original replay artifact retention');
   }
   const result=await ledger.admit(request);
   if(request.candidate.assertion.predicate==='wls:ncp-replay-request'){
    if(holdGuard){holdGuard=false;guardSeen();await guardRelease;}
    if(revokeOnGuard){
     revokeOnGuard=false;authored.revoke();const r=authored.records.get('fixture:revoke'),data=r.row.data,ruling=data.ruling;
     await ledger.admit({bytes:r.bytes,candidate:data.candidate,corpusId:data.corpusId,releaseId:data.releaseId,authority:ruling.authority,ruledAt:ruling.ruledAt});
    }
   }
   return result;
  }};
  const owner=ownerOptions(directory+'/native');controller=await openController(adapter,owner);
  const original=await controller.submit({attempt:'original'}),done=await controller.wait({job:original.job});
  assert.equal(done.nativeStatus,'completed');
  const intent={requestId:'replay-request-'+'1'.repeat(32),at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  await assert.rejects(controller.replay({job:original.job,intent}));assert.deepEqual(actions,['execute'],'Missing canonical original must never execute replay');
  const originalRetention=await controller[retain]({job:original.job,intent:{at:intent.at,authority:owner.authority,conditions:owner.conditions}});
  corruptRead=originalRetention.receiptRef+':source';
  await assert.rejects(controller.replay({job:original.job,intent}));
  assert.deepEqual(actions,['execute'],'Changed original canonical bytes cannot dispatch replay');
  corruptRead=null;
  await assert.rejects(controller.replay({job:original.job,intent}),/ADMISSION_UNAVAILABLE/);assert.deepEqual(actions,['execute']);
  const replay=await controller.replay({job:original.job,intent});assert.match(replay.attempt,/^replay_[0-9a-f]{64}$/);
  const completed=await controller.wait({job:replay.job});assert.equal(completed.nativeStatus,'completed');
  for(const field of ['nativeExecutionId','nativeResultId','nativeSessionId'])assert.notEqual(completed[field],done[field]);
  const same=await controller.replay({job:original.job,intent});assert.equal(same.job,replay.job);assert.deepEqual(actions,['execute','replay']);
  await assert.rejects(controller.replay({job:original.job,intent:{...intent,at:new Date().toISOString()}}),/ADMISSION_UNAVAILABLE/);
  await assert.rejects(controller.submit({attempt:replay.attempt}),/RESERVED_ATTEMPT/);assert.deepEqual(actions,['execute','replay']);
  await assert.rejects(controller.replay({job:replay.job,intent:{...intent,requestId:'replay-request-'+'4'.repeat(32)}}),/RECURSIVE_PROFILE/);
  const originalAgain=await controller.inspect({job:original.job});assert.equal(originalAgain.readback.inspection.executionId,done.nativeExecutionId);
  const retentionIntent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  await assert.rejects(controller[retain]({job:replay.job,intent:retentionIntent}),/ADMISSION_UNAVAILABLE/);
  assert.deepEqual(actions,['execute','replay'],'Partial final lineage retention cannot execute again');
  const receipt=await controller[retain]({job:replay.job,intent:retentionIntent});
  assert.equal(receipt.admissions.length,diagnostic?8:7);assert(receipt.admissions.every(a=>a.existing));
  assert.equal(receipt.schema,diagnostic?'wls.native-diagnostic-replay-retained.v1':'wls.native-replay-retained.v1');assert.equal(receipt.lineageAdmission.existing,false);
  const lineage=JSON.parse((await ledger.read(receipt.replayLineageRef)).bytes.toString());
  assert.equal(lineage.original.executionId,done.nativeExecutionId);assert.equal(lineage.replay.executionId,completed.nativeExecutionId);
  assert.equal(lineage.replayRetentionRef,receipt.receiptRef);const retainedCount=(await ledger.list()).length;
  await controller.close();controller=await openController(adapter,ownerOptions(directory+'/native',{mode:'resume'}));
  const reopened=await controller.reopen({attempt:replay.attempt});assert.equal((await controller.wait({job:reopened.job})).nativeExecutionId,completed.nativeExecutionId);
  assert.deepEqual(actions,['execute','replay','reopen','reopen'],'Restart validates original and replay with read-only calls');
  assert.equal((await ledger.list()).length,retainedCount,'Read-only recovery admits nothing');
  const recovered=await controller.inspect({job:reopened.job});assert.equal(recovered.replayControl.original.executionId,done.nativeExecutionId);
  const retry=await controller[retain]({job:reopened.job,intent:retentionIntent});assert.equal(retry.replayLineageRef,receipt.replayLineageRef);assert.equal(retry.lineageAdmission.existing,true);
  assert.deepEqual(actions,['execute','replay','reopen','reopen'],'Recovered admission retry executes nothing');
  let originalHandle=await controller.reopen({attempt:'original'});await controller.wait({job:originalHandle.job});
  holdGuard=true;
  const preparing=controller.replay({job:originalHandle.job,intent:{...intent,requestId:'replay-request-'+'2'.repeat(32),at:new Date().toISOString()}});
  const rejected=assert.rejects(preparing,/OWNER_CLOSED/);await guardHeld;
  let settled=false;const closing=controller.close().then(()=>{settled=true;});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(settled,false,'Close must await already-started canonical intent admission');
  await assert.rejects(openController(adapter,ownerOptions(directory+'/native',{mode:'resume'})),/OWNER_CAPACITY/);
  releaseGuard();await rejected;await closing;
  assert.equal(actions.filter(a=>a==='replay').length,1,'Closing a replay preparation cannot dispatch work');
  controller=await openController(adapter,ownerOptions(directory+'/native',{mode:'resume'}));
  originalHandle=await controller.reopen({attempt:'original'});await controller.wait({job:originalHandle.job});
  revokeOnGuard=true;
  await assert.rejects(controller.replay({job:originalHandle.job,intent:{...intent,requestId:'replay-request-'+'3'.repeat(32),at:new Date().toISOString()}}),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  assert.equal(actions.filter(a=>a==='replay').length,1,'Revocation between guard and intent admission cannot dispatch work');
  await assert.rejects(controller.inspect({job:originalHandle.job}),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  assert((await ledger.read(receipt.receiptRef)).bytes.length>0,'Revocation withholds serving and preserves original native retention');
 }finally{
  releaseBlockedGuard();await controller?.close();await ledger?.close();childProcess.spawn=originalSpawn;syncBuiltinESMExports();await rm(directory,{recursive:true,force:true});
 }
});
}
