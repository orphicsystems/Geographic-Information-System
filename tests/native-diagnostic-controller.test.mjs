/** Authored process scheduling/rights faults with actual native diagnostic bytes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {openNativeAttemptController,openNativeDiagnosticAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {memory,options,until} from './support/native_attempt_controller_fixture.mjs';
import {createDiagnosticFixture,diagnosticTransport} from './support/native_diagnostic_transport_fixture.mjs';
import {digest} from '../contracts/codec.ts';
const diagnosticOptions=(root,extra={})=>options(root,{mode:'resume',resourcePolicy:'wls.point-native-attempt-4k.diagnostics.v1',authorizeOwner:async()=>({validUntil:Date.now()+60000}),...extra});
async function setup(t){
 const temp=await mkdtemp('/tmp/wls-diagnostic-control-');t.after(()=>rm(temp,{recursive:true,force:true}));
 const authored=memory(),o=options(temp+'/unused'),{inputRef,product,cutoff,purpose,operation}=o;
 const pinned=await resolveNativeAttemptScope(authored.ledger,{inputRef,product,cutoff,purpose,operation});
 const fixture=await createDiagnosticFixture(temp+'/fixture',pinned.configuration);
 return {temp,authored,fixture};
}
test('diagnostic reads share legacy global capacity and serialize within their native root',{timeout:60000},async t=>{
 const {temp,authored,fixture}=await setup(t),calls=diagnosticTransport(t,fixture);
 const a=await openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/a'));
 const b=await openNativeAttemptController(authored.ledger,options(temp+'/b'));
 const c=await openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/c'));
 t.after(async()=>{for(const p of calls)p.fail();await Promise.all([a.close(),b.close(),c.close()]);});
 await assert.rejects(openNativeAttemptController(authored.ledger,options(temp+'/a')),/CAPACITY/);
 const one=await a.reopen({attempt:'one'});await until(()=>calls.length===1);calls[0].complete();await a.wait({job:one.job});
 const legacy=await b.submit({attempt:'legacy'});await until(()=>calls.length===2);
 const first=a.readDiagnosticArtifact({job:one.job,artifactId:fixture.value.diagnostics.receipt.artifact_id});
 await until(()=>calls.length===3);
 const queued=await c.reopen({attempt:'one'});
 const second=a.readDiagnosticArtifact({job:one.job,artifactId:fixture.value.diagnostics.streams.stdout.parts[0].artifact_id});
 await new Promise(r=>setImmediate(r));assert.equal(calls.length,3);
 calls[2].complete();assert.ok((await first).bytes.length>0);
 await until(()=>calls.length===4);assert.equal(calls[3].request.action,'reopen');
 calls[1].complete();await b.wait({job:legacy.job});
 await until(()=>calls.length===5);assert.equal(calls[4].request.action,'read-artifact');
 calls[4].complete();assert.ok((await second).bytes.length>524288);
 calls[3].complete();assert.equal((await c.wait({job:queued.job})).phase,'finished');
 assert.equal(calls.filter(x=>x.request.action==='execute').length,1);
});

test('revocation during an owned diagnostic read withholds bytes and clears cached result',{timeout:60000},async t=>{
 const {temp,authored,fixture}=await setup(t),calls=diagnosticTransport(t,fixture);
 const owner=await openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/native'));
 t.after(async()=>{for(const p of calls)p.fail();await owner.close();});
 const job=await owner.reopen({attempt:'one'});await until(()=>calls.length===1);calls[0].complete();await owner.wait({job:job.job});
 const reading=owner.readDiagnosticArtifact({job:job.job,artifactId:fixture.value.diagnostics.receipt.artifact_id});
 const refused=assert.rejects(reading);await until(()=>calls.length===2);
 authored.revoke();calls[1].complete();await refused;
 await assert.rejects(owner.inspect({job:job.job}));assert.equal(calls.length,2);
});

test('all four original stream parts are verified before partial canonical admission and same-intent retry',{timeout:60000},async t=>{
 const {temp,authored,fixture}=await setup(t),calls=diagnosticTransport(t,fixture,{automatic:true});
 let diagnosticWrites=0,fail=true;
 const ledger={...authored.ledger,async admit(request){
  if(request.candidate.recordId.includes(':diagnostic:')&&++diagnosticWrites===2&&fail){fail=false;throw Error('Authored partial raw-stream admission');}
  const id=request.candidate.recordId,prior=authored.records.get(id);
  if(prior&&(!prior.bytes.equals(request.bytes)||digest(prior.row.data.candidate)!==digest(request.candidate)))throw Error('Immutable fixture conflict');
  if(!prior)authored.records.set(id,{bytes:Buffer.from(request.bytes),row:{recordId:id,predicate:request.candidate.assertion.predicate,data:{
   candidate:structuredClone(request.candidate),corpusId:request.corpusId,releaseId:request.releaseId,
   ruling:{candidateId:request.candidate.candidateId,recordId:id,authority:request.authority,ruledAt:request.ruledAt,outcome:'ADMITTED_WITH_CONDITIONS',conditions:[...request.candidate.conditions]}}}});
  return {nativeResult:{admitted:[id],inserted:prior?[]:[id],existing:prior?[id]:[],refused:[]}};
 }};
 const settings=diagnosticOptions(temp+'/native'),owner=await openNativeDiagnosticAttemptController(ledger,settings);
 t.after(()=>owner.close());
 const job=await owner.reopen({attempt:'one'});await owner.wait({job:job.job});
 const intent={at:new Date().toISOString(),authority:settings.authority,conditions:settings.conditions};
 await assert.rejects(owner.retainDiagnostics({job:job.job,intent}),/ADMISSION_UNAVAILABLE/);
 assert.equal(calls.filter(c=>c.request.action==='read-artifact').length,5);
 const result=await owner.retainDiagnostics({job:job.job,intent});
 assert.equal(result.admissions.length,13);assert.equal(result.admissions.filter(a=>a.existing).length,8);
 assert.equal(calls.filter(c=>c.request.action==='read-artifact').length,10,'Raw streams are read anew, not cached by the controller');
 assert.ok(calls.every(c=>['reopen','read-artifact'].includes(c.request.action)));
 for(const [id,wire] of fixture.files){
  const native=JSON.parse(wire.toString()).artifact,retained=authored.records.get(result.receiptRef+':diagnostic:'+id);
  assert.ok(retained.bytes.equals(Buffer.from(native.bytesBase64,'base64')));
 }
});

test('completed raw reads retain their two global slots through delivery and close waits for them',{timeout:60000},async t=>{
 const {temp,authored,fixture}=await setup(t),calls=diagnosticTransport(t,fixture,{automatic:true});
 let deliveries=0,hold=true,closed=false;const releases=[];
 const settings=diagnosticOptions(temp+'/native',{authorizeOwner:async c=>{
  if(hold&&c.action==='readDiagnosticArtifact'&&c.phase==='delivery'&&++deliveries%2===0)
   await new Promise(resolve=>releases.push(resolve));
  return {validUntil:Date.now()+60000};
 }});
 const owner=await openNativeDiagnosticAttemptController(authored.ledger,settings);
 t.after(async()=>{hold=false;for(const release of releases)release();await owner.close();});
 const job=await owner.reopen({attempt:'one'});await owner.wait({job:job.job});
 const other=await openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/other'));
 t.after(()=>other.close());
 const otherJob=await other.reopen({attempt:'one'});await other.wait({job:otherJob.job});
 const first=owner.readDiagnosticArtifact({job:job.job,artifactId:fixture.value.diagnostics.receipt.artifact_id});
 const firstRefusal=assert.rejects(first,/OWNER_CLOSED/);
 await until(()=>releases.length===1);
 const second=owner.readDiagnosticArtifact({job:job.job,artifactId:fixture.value.diagnostics.streams.stdout.parts[0].artifact_id});
 const secondRefusal=assert.rejects(second,/OWNER_CLOSED/);
 await until(()=>releases.length===2);const before=calls.length;
 await assert.rejects(other.readDiagnosticArtifact({job:otherJob.job,artifactId:fixture.value.diagnostics.streams.stderr.parts[0].artifact_id}),/READ_CAPACITY/);
 assert.equal(calls.length,before,'A different controller cannot bypass the global raw-read limit');
 const closing=owner.close().then(()=>{closed=true;});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(closed,false);
 await assert.rejects(openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/native')),/CAPACITY/);
 hold=false;for(const release of releases)release();
 await Promise.all([firstRefusal,secondRefusal,closing]);assert.equal(closed,true);
 assert.ok((await other.readDiagnosticArtifact({job:otherJob.job,artifactId:fixture.value.diagnostics.receipt.artifact_id})).bytes.length>0);
 const restored=await openNativeDiagnosticAttemptController(authored.ledger,diagnosticOptions(temp+'/native'));
 t.after(()=>restored.close());
 const again=await restored.reopen({attempt:'one'});await restored.wait({job:again.job});
 assert.ok((await restored.readDiagnosticArtifact({job:again.job,artifactId:fixture.value.diagnostics.receipt.artifact_id})).bytes.length>0);
});
