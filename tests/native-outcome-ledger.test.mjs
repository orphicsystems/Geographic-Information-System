/** Actual native cancellation records and Ledger admission; authored permissions only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {openNativeAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {decodeNativeAsyncAttemptReadback} from '../services/pipeline/native-attempt-readback.mjs';
import {nativeReplayPlan} from '../services/pipeline/native-replay-plan.mjs';
import {admitNativeDocument} from '../services/pipeline/native-attempt-retention.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {memory,options} from './support/native_attempt_controller_fixture.mjs';
const ROOT=resolve(import.meta.dirname,'..');

async function seed(ledger){
 const f=memory();
 for(const r of f.records.values()){
  const d=r.row.data,v=d.ruling;
  await ledger.admit({bytes:r.bytes,candidate:d.candidate,corpusId:d.corpusId,releaseId:d.releaseId,authority:v.authority,ruledAt:v.ruledAt});
 }
 return f;
}
async function pinned(ledger,owner){const {inputRef,product,cutoff,purpose,operation}=owner;return resolveNativeAttemptScope(ledger,{inputRef,product,cutoff,purpose,operation});}
function cancelledRoot(root,request){
 return new Promise((yes,no)=>{
  const child=childProcess.execFile(ROOT+'/.venv/bin/python',[ROOT+'/tests/support/create_cancelled_native_attempt.py',root],
   {cwd:ROOT,env:{PATH:process.env.PATH,PYTHONPATH:ROOT+'/python',PYTHONHASHSEED:'0'},timeout:20000,maxBuffer:1048576},
   (error,stdout)=>{if(error)return no(error);try{yes(JSON.parse(stdout));}catch(e){no(e);}});
  child.stdin.end(jsonWire(request));
 });
}
function observeActions(t){
 const original=childProcess.spawn,actions=[];
 childProcess.spawn=function(...args){
  const child=Reflect.apply(original,this,args);
  if(args[1]?.includes('wls.native_async_attempt_worker')){
   const end=child.stdin.end;child.stdin.end=function(raw,...rest){actions.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }
  return child;
 };syncBuiltinESMExports();t.after(()=>{childProcess.spawn=original;syncBuiltinESMExports();});return actions;
}

test('original cancelled native outcome retains exact bytes and missing diagnostics through partial admission and restart',{timeout:90000},async t=>{
 const directory=await mkdtemp('/tmp/wls-native-outcome-'),actions=observeActions(t);let ledger,controller;
 try{
  ledger=await openLedger(directory+'/ledger');const authored=await seed(ledger),owner=options(directory+'/native',{mode:'resume'}),scope=await pinned(ledger,owner);
  const setup=await cancelledRoot(owner.nativeOutputRoot,{action:'execute',attempt:'cancelled',configuration:scope.configuration});
  assert.equal(setup.inspection.disposition,'cancelled');assert.deepEqual(setup.observations,['wls.native-attempt-accepted.v1']);
  let count=0,fail=true;
  const adapter={...ledger,async admit(request){if(request.candidate.assertion.predicate==='wls:ncp-attempt-outcome-artifact'&&++count===3&&fail){fail=false;throw Error('Authored partial outcome admission');}return ledger.admit(request);}};
  controller=await openNativeAttemptController(adapter,owner);
  const job=await controller.reopen({attempt:'cancelled'}),done=await controller.wait({job:job.job});
  assert.equal(done.nativeState,'finished');assert.equal(done.nativeDisposition,'cancelled');assert.equal(done.nativeResultId,null);
  const original=await controller.inspect({job:job.job}),intent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  await assert.rejects(controller.retain({job:job.job,intent}),/NOT_QUALIFIED/);
  await assert.rejects(controller.retainOutcome({job:job.job,intent}),/ADMISSION_UNAVAILABLE/);
  const retained=await controller.retainOutcome({job:job.job,intent});
  assert.equal(retained.schema,'wls.native-attempt-outcome-retained.v1');assert.equal(retained.nativeResultId,null);
  assert.equal(retained.nativeDisposition,'cancelled');assert.equal(retained.sourceInspection,'not-completed');
  assert.equal(retained.admissions.length,7);assert.equal(retained.admissions.filter(r=>r.existing).length,2);
  const receipt=JSON.parse((await ledger.read(retained.receiptRef)).bytes.toString());
  assert.equal(receipt.nativeExecutionId,setup.inspection.executionId);assert.equal(receipt.nativeSessionId,setup.inspection.sessionId);
  for(const key of ['workerReceipt','rawStdout','rawStderr','workerExitCode','workerElapsedSeconds'])assert.equal(receipt.diagnostics[key],null);
  const files={source:original.readback.inputs.source,'input-experiment':original.readback.inputs.inspection,'output-experiment':original.readback.artifacts.experiment,'graph-run':original.readback.artifacts['graph-run'],workspace:original.readback.artifacts.workspace,response:original.readback.responseFile};
  for(const row of receipt.originals){const stored=await ledger.read(row.recordRef);assert(stored.bytes.equals(Buffer.from(files[row.role].bytesBase64,'base64')));assert.equal(sha(stored.bytes),row.byteDigest);}
  assert.deepEqual(actions,['reopen'],'Outcome retention never executes or opens another native process');
  await assert.rejects(controller.replay({job:job.job,intent:{...intent,requestId:'replay-request-'+'1'.repeat(32)}}),/ORIGINAL_NOT_QUALIFIED/);
  await controller.close();controller=await openNativeAttemptController(adapter,owner);
  const reopened=await controller.reopen({attempt:'cancelled'});assert.equal((await controller.wait({job:reopened.job})).nativeExecutionId,done.nativeExecutionId);
  const retry=await controller.retainOutcome({job:reopened.job,intent});assert.equal(retry.receiptRef,retained.receiptRef);assert(retry.admissions.every(r=>r.existing));
  assert.deepEqual(actions,['reopen','reopen']);
  authored.revoke();const r=authored.records.get('fixture:revoke'),d=r.row.data,v=d.ruling;
  await ledger.admit({bytes:r.bytes,candidate:d.candidate,corpusId:d.corpusId,releaseId:d.releaseId,authority:v.authority,ruledAt:v.ruledAt});
  await assert.rejects(controller.retainOutcome({job:reopened.job,intent}),/SOURCE_RIGHTS|CURRENT_ACCESS/);
  assert((await ledger.read(retained.receiptRef)).bytes.length>0);
 }finally{await controller?.close();await ledger?.close();await rm(directory,{recursive:true,force:true});}
});

test('cancelled replay retains non-success lineage without a result or reexecution',{timeout:90000},async t=>{
 const directory=await mkdtemp('/tmp/wls-native-replay-outcome-'),actions=observeActions(t);let ledger,controller;
 try{
  ledger=await openLedger(directory+'/ledger');await seed(ledger);const owner=options(directory+'/native'),scope=await pinned(ledger,owner);
  controller=await openNativeAttemptController(ledger,owner);
  const original=await controller.submit({attempt:'original'});await controller.wait({job:original.job});
  const originalIntent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  const kept=await controller.retain({job:original.job,intent:originalIntent}),inspected=await controller.inspect({job:original.job});
  const readback=decodeNativeAsyncAttemptReadback(Buffer.from(jsonWire(inspected.readback)),{attempt:'original',nativeScope:scope.nativeScope});
  const receipt=JSON.parse((await ledger.read(kept.receiptRef)).bytes.toString());
  const plan=nativeReplayPlan(readback,scope,receipt,{...originalIntent,at:new Date().toISOString(),requestId:'replay-request-'+'2'.repeat(32)},owner);
  // Fixture setup uses the SAME canonical planner/admission verifier; the owned
  // Python fixture then requests cancellation at the original durable claim.
  for(const request of plan.records)await admitNativeDocument(ledger,request);
  await controller.close();
  const bytes=plan.records.at(-1).bytes;
  const setup=await cancelledRoot(owner.nativeOutputRoot,{action:'replay',attempt:plan.attempt,configuration:scope.configuration,replay:{intentRef:plan.intentRef,intentFile:{sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')}}});
  let fail=true;
  const adapter={...ledger,async admit(request){if(fail&&request.candidate.assertion.predicate==='wls:ncp-replay-outcome-lineage'){fail=false;throw Error('Authored final outcome lineage interruption');}return ledger.admit(request);}};
  controller=await openNativeAttemptController(adapter,options(owner.nativeOutputRoot,{mode:'resume'}));
  const job=await controller.reopen({attempt:plan.attempt}),done=await controller.wait({job:job.job});
  assert.equal(done.nativeDisposition,'cancelled');assert.equal(done.nativeResultId,null);assert.equal(done.nativeExecutionId,setup.inspection.executionId);
  const intent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  await assert.rejects(controller.retain({job:job.job,intent}),/NOT_QUALIFIED/);
  await assert.rejects(controller.retainOutcome({job:job.job,intent}),/ADMISSION_UNAVAILABLE/);
  const retained=await controller.retainOutcome({job:job.job,intent});
  assert.equal(retained.schema,'wls.native-replay-outcome-retained.v1');assert.equal(retained.nativeResultId,null);assert(retained.admissions.every(r=>r.existing));
  const lineage=JSON.parse((await ledger.read(retained.replayLineageRef)).bytes.toString());
  assert.equal(lineage.schema,'wls.native-replay-outcome-lineage.v1');assert.equal(lineage.nativeDisposition,'cancelled');assert.equal(lineage.sourceInspection,'not-completed');
  assert.equal(lineage.original.executionId,inspected.readback.inspection.executionId);assert.equal(lineage.replay.resultId,null);assert.equal(lineage.replay.executionId,done.nativeExecutionId);
  assert.deepEqual(actions,['execute','reopen','reopen'],'Readonly recovery and outcome admissions cannot execute/replay');
  await controller.close();controller=await openNativeAttemptController(adapter,options(owner.nativeOutputRoot,{mode:'resume'}));
  const recovered=await controller.reopen({attempt:plan.attempt});await controller.wait({job:recovered.job});
  const retry=await controller.retainOutcome({job:recovered.job,intent});assert.equal(retry.replayLineageRef,retained.replayLineageRef);assert.equal(retry.lineageAdmission.existing,true);
  assert.deepEqual(actions,['execute','reopen','reopen','reopen','reopen']);
 }finally{await controller?.close();await ledger?.close();await rm(directory,{recursive:true,force:true});}
});
