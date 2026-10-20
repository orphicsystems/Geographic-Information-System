/** Authored control-intent construction; native replay execution is qualified separately. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStrict,digest} from '../contracts/codec.ts';
import {nativeReplayPlan} from '../services/pipeline/native-replay-plan.mjs';
import {resolveNativeAttemptScope} from '../services/pipeline/native-attempt-scope.mjs';
import {decodeNativeAsyncAttemptReadback,nativeAttemptRetentionPlan} from '../services/pipeline/native-attempt-readback.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {memory,options,authoredFrames} from './support/native_attempt_controller_fixture.mjs';

async function fixture(){
 const f=memory(),owner=options('/tmp/wls-replay-plan-only');
 const {inputRef,product,cutoff,purpose,operation}=owner;
 const pinned=await resolveNativeAttemptScope(f.ledger,{inputRef,product,cutoff,purpose,operation});
 const frame=authoredFrames({attempt:'one',configuration:pinned.configuration});
 const readback=decodeNativeAsyncAttemptReadback(Buffer.from(jsonWire(frame.readback)),{attempt:'one',nativeScope:pinned.nativeScope});
 const intent={requestId:'replay-request-'+'1'.repeat(32),at:'2026-10-20T01:00:01Z',authority:owner.authority,conditions:[...owner.conditions]};
 const original=nativeAttemptRetentionPlan(readback,pinned,{at:'2026-10-20T01:00:00Z',authority:owner.authority,conditions:owner.conditions},owner);
 return {owner,pinned,readback,intent,receipt:parseStrict(original.records.at(-1).bytes.toString())};
}

test('replay intent is separate from native identity and keeps one immutable retry key',async()=>{
 const f=await fixture(),a=nativeReplayPlan(f.readback,f.pinned,f.receipt,f.intent,f.owner),b=nativeReplayPlan(f.readback,f.pinned,f.receipt,f.intent,f.owner);
 assert.deepEqual(a.records,b.records);assert.equal(a.attempt,b.attempt);assert.match(a.attempt,/^replay_[0-9a-f]{64}$/);
 assert.equal(a.attempt,'replay_'+digest(a.body).slice(7));assert.equal(a.body.original.executionId,f.readback.value.inspection.executionId);
 assert.equal(a.records[0].candidate.recordId,a.requestRef);assert.equal(a.records[1].candidate.recordId,a.intentRef);
 const changed=nativeReplayPlan(f.readback,f.pinned,f.receipt,{...f.intent,at:'2026-10-20T01:00:02Z'},f.owner);
 assert.equal(changed.requestRef,a.requestRef,'Changed transport intent must conflict at the same canonical request key');
 assert.notEqual(changed.attempt,a.attempt);assert.notDeepEqual(changed.records[0].bytes,a.records[0].bytes);
 const next=nativeReplayPlan(f.readback,f.pinned,f.receipt,{...f.intent,requestId:'replay-request-'+'2'.repeat(32)},f.owner);
 assert.notEqual(next.attempt,a.attempt);assert.notEqual(next.requestRef,a.requestRef);
});

test('unknown original work, forged retention, changed authority and unbounded intent refuse',async()=>{
 const f=await fixture(),plan=(readback=f.readback,receipt=f.receipt,intent=f.intent)=>nativeReplayPlan(readback,f.pinned,receipt,intent,f.owner);
 assert.throws(()=>plan({...f.readback,value:{...f.readback.value,nativeState:'claimed'}}),/NOT_QUALIFIED/);
 assert.throws(()=>plan(f.readback,{...f.receipt,nativeExecutionId:'invented'}),/ORIGINAL_RETENTION/);
 assert.throws(()=>plan(f.readback,f.receipt,{...f.intent,authority:'fixture:other'}),/REPLAY_OWNER/);
 assert.throws(()=>plan(f.readback,f.receipt,{...f.intent,at:'2026-10-19T01:00:00Z'}),/REPLAY_TIME/);
 assert.throws(()=>plan(f.readback,f.receipt,{...f.intent,requestId:'arbitrary-native-attempt'}),/REPLAY_INTENT/);
 const owner={...f.owner,conditions:['x'.repeat(4096),'y'.repeat(4096),'z'.repeat(4096),'w'.repeat(4096)]};
 const original=nativeAttemptRetentionPlan(f.readback,f.pinned,{at:f.receipt.intent.at,authority:owner.authority,conditions:owner.conditions},owner);
 const receipt=parseStrict(original.records.at(-1).bytes.toString());
 assert.throws(()=>nativeReplayPlan(f.readback,f.pinned,receipt,{...f.intent,conditions:owner.conditions},owner),/INTENT_BUDGET/);
});
