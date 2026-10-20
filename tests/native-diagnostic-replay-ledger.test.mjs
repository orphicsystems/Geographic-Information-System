/** Real NCP/Ledger with authored rights and cancellation at provider dispatch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {openNativeDiagnosticAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {memory,options} from './support/native_attempt_controller_fixture.mjs';
const ROOT=resolve(import.meta.dirname,'..');

test('cancelled diagnostic replay retains null result and separate lineage across partial admission and restart',{timeout:90000},async()=>{
 const temp=await mkdtemp('/tmp/wls-diagnostic-replay-ledger-'),actions=[];
 const originalSpawn=childProcess.spawn;let ledger,controller;
 childProcess.spawn=function(...args){
  const selected=args[1]?.includes('wls.native_diagnostic_attempt_worker');
  if(selected)args[1]=[ROOT+'/tests/support/cancel_diagnostic_replay_worker.py',...args[1].slice(2)];
  const child=Reflect.apply(originalSpawn,this,args);
  if(selected){
   const end=child.stdin.end;
   child.stdin.end=function(raw,...rest){actions.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }
  return child;
 };syncBuiltinESMExports();
 try{
  ledger=await openLedger(temp+'/ledger');const authored=memory();
  for(const r of authored.records.values()){
   const d=r.row.data,v=d.ruling;
   await ledger.admit({bytes:r.bytes,candidate:d.candidate,corpusId:d.corpusId,releaseId:d.releaseId,authority:v.authority,ruledAt:v.ruledAt});
  }
  let failLineage=true,missing=null;
  const adapter={...ledger,
   async read(id){if(id===missing)throw Error('Authored missing control evidence');return ledger.read(id);},
   async admit(request){
    if(failLineage&&request.candidate.assertion.predicate==='wls:ncp-diagnostic-replay-lineage'){
     failLineage=false;throw Error('Authored interruption at final replay lineage');
    }
    return ledger.admit(request);
   }};
  const owner=options(temp+'/native',{resourcePolicy:'wls.point-native-attempt-4k.diagnostics.v1',
   authorizeOwner:async()=>({validUntil:Date.now()+60000})});
  controller=await openNativeDiagnosticAttemptController(adapter,owner);
  const original=await controller.submit({attempt:'original'}),done=await controller.wait({job:original.job});
  assert.equal(done.nativeStatus,'completed');
  const intent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  const originalRetention=await controller.retainDiagnostics({job:original.job,intent});
  const replayIntent={...intent,at:new Date().toISOString(),requestId:'replay-request-'+'5'.repeat(32)};
  const replay=await controller.replay({job:original.job,intent:replayIntent});
  const stopped=await controller.wait({job:replay.job});
  assert.equal(stopped.nativeStatus,'incomplete');assert.equal(stopped.nativeResultId,null);
  assert.notEqual(stopped.nativeExecutionId,done.nativeExecutionId);
  const inspected=await controller.inspect({job:replay.job});
  assert.equal(inspected.readback.diagnostics.workerStatus,'cancelled');
  const receiptId=inspected.readback.diagnostics.receipt.artifact_id;
  await assert.rejects(controller.replay({job:replay.job,intent:replayIntent}),/ORIGINAL_NOT_QUALIFIED/);
  const retentionIntent={...intent,at:new Date().toISOString()};
  await assert.rejects(controller.retainDiagnostics({job:replay.job,intent:retentionIntent}),/ADMISSION_UNAVAILABLE/);
  assert.deepEqual(actions,['execute','replay','read-artifact']);
  // No final lineage exists yet. Resume must recover controls and read the
  // original and replay, then retry exactly the same native documents.
  await controller.close();
  controller=await openNativeDiagnosticAttemptController(adapter,{...owner,mode:'resume'});
  const reopened=await controller.reopen({attempt:replay.attempt});
  assert.equal((await controller.wait({job:reopened.job})).nativeExecutionId,stopped.nativeExecutionId);
  const retained=await controller.retainDiagnostics({job:reopened.job,intent:retentionIntent});
  assert.equal(retained.schema,'wls.native-diagnostic-replay-retained.v1');
  assert.equal(retained.nativeResultId,null);assert.equal(retained.admissions.length,9);
  assert.ok(retained.admissions.every(x=>x.existing));assert.equal(retained.lineageAdmission.existing,false);
  const lineage=JSON.parse((await ledger.read(retained.replayLineageRef)).bytes.toString());
  assert.equal(lineage.schema,'wls.native-diagnostic-replay-lineage.v1');
  assert.equal(lineage.originalRetentionRef,originalRetention.receiptRef);
  assert.equal(lineage.original.executionId,done.nativeExecutionId);
  assert.equal(lineage.replay.executionId,stopped.nativeExecutionId);
  assert.equal(lineage.replay.resultId,null);assert.equal(lineage.sourceInspection,'not-completed');
  assert.equal(lineage.diagnosticState,'bound');assert.equal(lineage.replayRetentionRef,retained.receiptRef);
  const receipt=JSON.parse((await ledger.read(retained.receiptRef)).bytes.toString());
  assert.equal(receipt.diagnostics.receipt.artifact_id,receiptId);
  const canonicalCount=(await ledger.list()).length;
  await controller.close();
  missing='wls:ncp-replay-intent:'+replay.attempt;
  controller=await openNativeDiagnosticAttemptController(adapter,{...owner,mode:'resume'});
  const before=actions.length,unavailable=await controller.reopen({attempt:replay.attempt});
  assert.equal((await controller.wait({job:unavailable.job})).phase,'not-submitted');
  await assert.rejects(controller.inspect({job:unavailable.job}),/RESULT_UNAVAILABLE/);
  assert.equal(actions.length,before);assert.equal((await ledger.list()).length,canonicalCount);
  assert.equal(actions.filter(a=>a==='execute').length,1);assert.equal(actions.filter(a=>a==='replay').length,1);
 }finally{
  await controller?.close();await ledger?.close();childProcess.spawn=originalSpawn;syncBuiltinESMExports();
  await rm(temp,{recursive:true,force:true});
 }
});
