/** Real fixed NCP/WorkerHost cancellation, diagnostic reads and native Ledger admission.
 * Rights and owner declarations are authored technical fixtures only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {openNativeDiagnosticAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {memory,options} from './support/native_attempt_controller_fixture.mjs';
const ROOT=resolve(import.meta.dirname,'..');
test('native cancelled diagnostics retain exact bytes through partial canonical admission, retry, restart and revocation',{timeout:90000},async()=>{
 const temp=await mkdtemp('/tmp/wls-diagnostic-ledger-'),actions=[];
 let ledger,controller;const original=childProcess.spawn;
 childProcess.spawn=function(...args){
  const child=Reflect.apply(original,this,args);
  if(args[1]?.includes('wls.native_diagnostic_attempt_worker')){
   const end=child.stdin.end;child.stdin.end=function(raw,...rest){actions.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }return child;
 };syncBuiltinESMExports();
 try{
  ledger=await openLedger(temp+'/ledger');const authored=memory();
  for(const r of authored.records.values()){
   const d=r.row.data,v=d.ruling;await ledger.admit({bytes:r.bytes,candidate:d.candidate,corpusId:d.corpusId,releaseId:d.releaseId,authority:v.authority,ruledAt:v.ruledAt});
  }
  const owner=options(temp+'/native',{resourcePolicy:'wls.point-native-attempt-4k.diagnostics.v1',mode:'resume',
   authorizeOwner:async()=>({validUntil:Date.now()+60000})});
  const {inputRef,product,cutoff,purpose,operation}=owner;
  const pinned=await resolveNativeAttemptScope(ledger,{inputRef,product,cutoff,purpose,operation});
  const setup=await new Promise((yes,no)=>{
   const c=childProcess.execFile(ROOT+'/.venv/bin/python',[ROOT+'/tests/support/create_cancelled_diagnostic_attempt.py',owner.nativeOutputRoot],
    {cwd:ROOT,timeout:20000,maxBuffer:1048576},(e,out)=>{if(e)no(e);else{try{yes(JSON.parse(out));}catch(error){no(error);}}});
   c.stdin.end(jsonWire({attempt:'cancelled',configuration:pinned.configuration}));
  });
  assert.equal(setup.diagnostics.state,'bound');assert.equal(setup.diagnostics.workerStatus,'cancelled');
  let count=0,fail=true;
  const adapter={...ledger,async admit(request){
   if(request.candidate.assertion.predicate==='wls:ncp-diagnostic-attempt-artifact'&&++count===3&&fail){fail=false;throw Error('Authored partial diagnostic admission');}
   return ledger.admit(request);
  }};
  controller=await openNativeDiagnosticAttemptController(adapter,owner);
  let job=await controller.reopen({attempt:'cancelled'});assert.equal((await controller.wait({job:job.job})).nativeResultId,null);
  const originalView=await controller.inspect({job:job.job});
  const rawReceipt=await controller.readDiagnosticArtifact({job:job.job,artifactId:setup.diagnostics.receipt.artifact_id});
  const transported=JSON.parse(rawReceipt.bytes.toString()),nativeBytes=Buffer.from(transported.artifact.bytesBase64,'base64');
  const intent={at:new Date().toISOString(),authority:owner.authority,conditions:owner.conditions};
  await assert.rejects(controller.retainDiagnostics({job:job.job,intent}),/ADMISSION_UNAVAILABLE/);
  await assert.rejects(controller.retainDiagnostics({job:job.job,intent:{...intent,at:new Date(Date.now()+1).toISOString()}}));
  const retained=await controller.retainDiagnostics({job:job.job,intent});
  assert.equal(retained.nativeResultId,null);assert.equal(retained.diagnosticState,'bound');
  assert.equal(retained.admissions.length,9);assert.equal(retained.admissions.filter(x=>x.existing).length,3);
  const receipt=JSON.parse((await ledger.read(retained.receiptRef)).bytes.toString());
  assert.equal(receipt.diagnostics.workerStatus,'cancelled');assert.equal(receipt.nativeExecutionId,setup.inspection.executionId);
  const kept=await ledger.read(retained.receiptRef+':diagnostic:'+setup.diagnostics.receipt.artifact_id);
  assert.ok(kept.bytes.equals(nativeBytes));assert.equal(sha(kept.bytes),setup.diagnostics.receipt.sha256);
  const originals={source:originalView.readback.inputs.source,'input-experiment':originalView.readback.inputs.inspection,
   'output-experiment':originalView.readback.artifacts.experiment,'graph-run':originalView.readback.artifacts['graph-run'],
   workspace:originalView.readback.artifacts.workspace,response:originalView.readback.responseFile};
  for(const [role,file] of Object.entries(originals))assert.ok((await ledger.read(retained.receiptRef+':'+role)).bytes.equals(Buffer.from(file.bytesBase64,'base64')));
  assert.ok(actions.every(a=>a==='reopen'||a==='read-artifact'),'Read/admission cannot execute');
  await controller.close();controller=await openNativeDiagnosticAttemptController(adapter,owner);
  job=await controller.reopen({attempt:'cancelled'});await controller.wait({job:job.job});
  const retry=await controller.retainDiagnostics({job:job.job,intent});assert.ok(retry.admissions.every(x=>x.existing));
  assert.equal(retry.receiptRef,retained.receiptRef);
  const before=actions.length;authored.revoke();
  const r=authored.records.get('fixture:revoke'),d=r.row.data,v=d.ruling;
  await ledger.admit({bytes:r.bytes,candidate:d.candidate,corpusId:d.corpusId,releaseId:d.releaseId,authority:v.authority,ruledAt:v.ruledAt});
  await assert.rejects(controller.readDiagnosticArtifact({job:job.job,artifactId:setup.diagnostics.receipt.artifact_id}));
  await assert.rejects(controller.retainDiagnostics({job:job.job,intent}));
  assert.equal(actions.length,before);assert.ok((await ledger.read(retained.receiptRef)).bytes.length>0);
 }finally{
  await controller?.close();await ledger?.close();childProcess.spawn=original;syncBuiltinESMExports();await rm(temp,{recursive:true,force:true});
 }
});
