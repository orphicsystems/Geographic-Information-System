/** Authored protocol fixtures; actual sealed native refusals are tested separately. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {memory,options,authoredFrames} from './support/native_attempt_controller_fixture.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {decodeNativeAsyncAttemptReadback,nativeAttemptRetentionPlan,nativeAttemptOutcomeRetentionPlan} from '../services/pipeline/native-attempt-readback.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {parseStrict,digest} from '../contracts/codec.ts';
import {sha} from '../adapters/persistent-ledger.mjs';

async function fixture(cancelled=false){
 const owner=options('/tmp/wls-retention-baseline-only'),{inputRef,product,cutoff,purpose,operation}=owner;
 const pinned=await resolveNativeAttemptScope(memory().ledger,{inputRef,product,cutoff,purpose,operation});
 const frames=authoredFrames({attempt:'one',configuration:pinned.configuration}),value=frames.readback;
 if(cancelled){
  value.nativeResponse.status='incomplete';value.nativeResponse.result_ids=[];
  Object.assign(value.inspection,{resultId:null,recordingFile:null,disposition:'cancelled',retentionEligible:false});
  const bytes=Buffer.from(jsonWire(value.nativeResponse));value.responseFile={sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')};
 }
 const readback=decodeNativeAsyncAttemptReadback(Buffer.from(jsonWire(value)),{attempt:'one',nativeScope:pinned.nativeScope});
 const intent={at:'2026-10-20T01:00:00Z',authority:owner.authority,conditions:owner.conditions};
 return {owner,pinned,readback,intent};
}

test('completed canonical retention keeps all seven pre-outcome migration identities and bytes',async()=>{
 const f=await fixture(),plan=nativeAttemptRetentionPlan(f.readback,f.pinned,f.intent,f.owner);
 const baseline=JSON.parse(await readFile(new URL('../fixtures/native-outcome-retention-baseline.json',import.meta.url),'utf8'));
 assert.equal(plan.receiptId,baseline.receiptId);
 assert.deepEqual(plan.records.map(r=>({id:r.candidate.recordId,byteDigest:sha(r.bytes),candidateDigest:digest(r.candidate),releaseId:r.releaseId,corpusId:r.corpusId,authority:r.authority,ruledAt:r.ruledAt})),baseline.records);
 assert.throws(()=>nativeAttemptOutcomeRetentionPlan(f.readback,f.pinned,f.intent,f.owner),/NOT_QUALIFIED/);
});

test('non-success retention preserves original artifacts, null result and explicit missing diagnostics',async()=>{
 const f=await fixture(true),plan=nativeAttemptOutcomeRetentionPlan(f.readback,f.pinned,f.intent,f.owner);
 assert.equal(plan.records.length,7);assert.match(plan.receiptId,/^wls:ncp-attempt-outcome:execution-/);
 const originals=[f.readback.inputs.source,f.readback.inputs.inspection,f.readback.artifacts.experiment,f.readback.artifacts['graph-run'],f.readback.artifacts.workspace,f.readback.responseFile];
 for(let i=0;i<6;i++)assert.deepEqual(plan.records[i].bytes,originals[i].bytes);
 const receipt=parseStrict(plan.records.at(-1).bytes.toString());
 assert.equal(receipt.schema,'wls.native-attempt-outcome-retention.v1');assert.equal(receipt.nativeResultId,null);
 assert.equal(receipt.nativeDisposition,'cancelled');assert.equal(receipt.sourceInspection,'not-completed');
 for(const field of ['workerReceipt','rawStdout','rawStderr','workerExitCode','workerElapsedSeconds'])assert.equal(receipt.diagnostics[field],null);
 assert.equal(receipt.diagnostics.workerInvocation,'not-established-by-retained-native-refusal');
 assert.throws(()=>nativeAttemptRetentionPlan(f.readback,f.pinned,f.intent,f.owner),/NOT_QUALIFIED/);
});

test('unknown claims, missing native identities and contradictory result claims cannot mint an outcome',async()=>{
 const f=await fixture(true),plan=readback=>nativeAttemptOutcomeRetentionPlan(readback,f.pinned,f.intent,f.owner);
 for(const patch of [{nativeState:'claimed'},{inspection:null},
  {inspection:{...f.readback.value.inspection,executionId:'invented'}},
  {inspection:{...f.readback.value.inspection,resultId:'result-'+'1'.repeat(32)}},
  {nativeResponse:{...f.readback.value.nativeResponse,result_ids:['result-'+'1'.repeat(32)]}},
 ])assert.throws(()=>plan({...f.readback,value:{...f.readback.value,...patch}}),/NOT_QUALIFIED/);
 assert.throws(()=>nativeAttemptOutcomeRetentionPlan(f.readback,f.pinned,{...f.intent,at:'2020-01-01T00:00:00Z'},f.owner),/BEFORE_PUBLICATION/);
});
