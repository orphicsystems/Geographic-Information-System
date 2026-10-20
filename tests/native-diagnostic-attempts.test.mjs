/** Real native byte fixtures plus explicit memory rights/transport doubles. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {memory,options} from './support/native_attempt_controller_fixture.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {openNativeDiagnosticAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {decodeNativeDiagnosticAttemptReadback,decodeNativeAsyncAttemptReadback,nativeAttemptRetentionPlan,nativeAttemptOutcomeRetentionPlan} from '../services/pipeline/native-attempt-readback.mjs';
import {decodeDiagnosticAccepted,decodeNativeAccepted} from '../services/pipeline/native-async-attempt-readback.mjs';
import {decodeDiagnosticArtifact,verifyDiagnosticStreams} from '../services/pipeline/native-worker-diagnostics.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {parseStrict} from '../contracts/codec.ts';
import {nativeDiagnosticRetentionPlan} from '../services/pipeline/native-diagnostic-retention.mjs';
import {nativeDiagnosticReplayPlan,nativeReplayPlan} from '../services/pipeline/native-replay-plan.mjs';
const ROOT=resolve(import.meta.dirname,'..'),raw=v=>Buffer.from(jsonWire(v));
const ownerOptions=(root,extra={})=>options(root,{resourcePolicy:'wls.point-native-attempt-4k.diagnostics.v1',authorizeOwner:async()=>({validUntil:Date.now()+60000}),...extra});
async function createFixture(path,configuration,maximum){
 await new Promise((yes,no)=>{
  const child=spawn(ROOT+'/.venv/bin/python',[ROOT+'/tests/support/native_diagnostic_fixture.py',path,...(maximum?['maximum']:[])],{cwd:ROOT,stdio:['pipe','ignore','pipe']});
  let errors='';child.stderr.on('data',b=>errors+=b);child.on('error',no);child.on('close',c=>c===0?yes():no(Error(errors)));child.stdin.end(jsonWire({attempt:'one',configuration}));
 });
}

test('diagnostic fixed CLI completes with original native result and separately authorized owner',{timeout:60000},async t=>{
 const temp=await mkdtemp(join(tmpdir(),'wls-diagnostic-cli-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 const fixture=memory(),phases=[];
 await assert.rejects(openNativeDiagnosticAttemptController(fixture.ledger,ownerOptions(join(temp,'bad'),{authorizeOwner:undefined})),/OWNER_OPTIONS/);
 const controller=await openNativeDiagnosticAttemptController(fixture.ledger,ownerOptions(join(temp,'native'),{authorizeOwner:async c=>{phases.push(c.phase);return {validUntil:Date.now()+60000};}}));t.after(()=>controller.close());
 const submitted=await controller.submit({attempt:'one'}),done=await controller.wait({job:submitted.job});
 assert.equal(done.phase,'finished');assert.equal(done.nativeStatus,'completed');
 const inspected=await controller.inspect({job:submitted.job});
 assert.equal(inspected.readback.diagnostics.state,'unavailable');
 assert.equal(inspected.readback.inspection.retentionEligible,true);
 const o=ownerOptions(join(temp,'native'));
 const pinned=await resolveNativeAttemptScope(fixture.ledger,{inputRef:o.inputRef,product:o.product,cutoff:o.cutoff,purpose:o.purpose,operation:o.operation});
 const readback=decodeNativeDiagnosticAttemptReadback(raw(inspected.readback),{attempt:'one',nativeScope:pinned.nativeScope});
 const retention={at:new Date().toISOString(),authority:o.authority,conditions:o.conditions};
 const retained=nativeDiagnosticRetentionPlan(readback,pinned,retention,o,new Map());
 const receipt=parseStrict(retained.records.at(-1).bytes.toString());
 const intent={...retention,requestId:'replay-request-'+'a'.repeat(32)};
 const plan=nativeDiagnosticReplayPlan(readback,pinned,receipt,intent,o);
 assert.equal(plan.body.profile,'wls.native-replay-point-4k-diagnostics.v1');
 assert.equal(plan.originalPlan.records.length,8);
 assert.throws(()=>nativeReplayPlan(readback,pinned,receipt,intent,o),/RETENTION_PROFILE/);
 assert.throws(()=>nativeDiagnosticReplayPlan(readback,pinned,{...receipt,nativeResultId:'invented'},intent,o),/ORIGINAL_RETENTION/);
 assert.throws(()=>nativeDiagnosticReplayPlan({...readback,value:{...readback.value,nativeState:'claimed'}},pinned,receipt,intent,o),/ORIGINAL_NOT_QUALIFIED/);
 await assert.rejects(controller.replay({}),/REPLAY_INTENT/);
 await assert.rejects(controller.readDiagnosticArtifact({job:submitted.job,artifactId:'a-'+'0'.repeat(64)}),/RESULT_UNAVAILABLE/);
 assert.ok(phases.includes('construction')&&phases.includes('dispatch')&&phases.includes('delivery'));
 fixture.revoke();await assert.rejects(controller.inspect({job:submitted.job}));
});

test('actual maximum failed native bytes independently cross-bind in Node',{timeout:60000},async t=>{
 const temp=await mkdtemp(join(tmpdir(),'wls-diagnostic-bytes-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 const fixture=memory(),o=options(join(temp,'unused'));
 const pinned=await resolveNativeAttemptScope(fixture.ledger,{inputRef:o.inputRef,product:o.product,cutoff:o.cutoff,purpose:o.purpose,operation:o.operation});
 const path=join(temp,'fixture');await createFixture(path,pinned.configuration,true);
 const wire=await readFile(join(path,'reply.json'));
 const selected={attempt:'one',nativeScope:pinned.nativeScope};
 const readback=decodeNativeDiagnosticAttemptReadback(wire,selected);
 assert.throws(()=>decodeNativeAsyncAttemptReadback(wire,selected));
 const intent={at:new Date().toISOString(),authority:o.authority,conditions:o.conditions};
 for(const planner of [nativeAttemptRetentionPlan,nativeAttemptOutcomeRetentionPlan])
  assert.throws(()=>planner(readback,pinned,intent,o),/RETENTION_PROFILE/);
 for(const mutate of [
  v=>{v.inspection.disposition='cancelled';},
  v=>{v.diagnostics.exitCode=0;},
  v=>{v.diagnostics={state:'unavailable',reason:'No retained failed-worker capture for this attempt.'};},
 ]){
  const changed=parseStrict(wire.toString());mutate(changed);
  assert.throws(()=>decodeNativeDiagnosticAttemptReadback(raw(changed),selected));
 }
 const events=parseStrict(await readFile(join(path,'events.json'),'utf8'));
 const accepted=decodeDiagnosticAccepted(events[0],selected);
 assert.equal(accepted.value.runtime.provider,readback.value.runtime.provider);
 assert.throws(()=>decodeNativeAccepted(events[0],selected));
 const info=readback.value.diagnostics,parts=new Map();
 const get=async id=>decodeDiagnosticArtifact(await readFile(join(path,id+'.json')),{readback,nativeScope:pinned.nativeScope,artifactId:id});
 const receipt=await get(info.receipt.artifact_id);
 for(const stream of Object.values(info.streams))for(const binding of stream.parts)parts.set(binding.artifact_id,await get(binding.artifact_id));
 const streams=verifyDiagnosticStreams(receipt,parts);
 assert.equal(streams.stdout.length,1048576);assert.equal(streams.stderr.length,1048576);
 assert.equal(receipt.typed.worker.exitCode,9);
 for(const [id,p] of parts){assert.equal(id,p.binding.artifact_id);assert.ok(p.bytes.length<1048576);}
 const wrongScope={...pinned.nativeScope,sourceDigest:'sha256:'+'0'.repeat(64)};
 const receiptWire=await readFile(join(path,info.receipt.artifact_id+'.json'));
 assert.throws(()=>decodeDiagnosticArtifact(receiptWire,{readback,nativeScope:wrongScope,artifactId:info.receipt.artifact_id}));
 const changed=parseStrict(wire.toString());changed.diagnostics.streams.stdout.parts[0].artifact_id='a-'+'0'.repeat(64);
 assert.throws(()=>decodeNativeDiagnosticAttemptReadback(raw(changed),selected));
 const badPart=parts.values().next().value;const badParts=new Map(parts);badParts.set(badPart.binding.artifact_id,{...badPart,payload:Buffer.from('changed')});
 assert.throws(()=>verifyDiagnosticStreams(receipt,badParts));
 const substituted=parseStrict(receiptWire.toString());substituted.executionId='execution-'+'0'.repeat(32);
 assert.throws(()=>decodeDiagnosticArtifact(raw(substituted),{readback,nativeScope:pinned.nativeScope,artifactId:info.receipt.artifact_id}));
});
