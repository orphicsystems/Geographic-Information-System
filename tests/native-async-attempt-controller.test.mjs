/** Disposable controller behavior with explicit authored transport doubles and a real CLI case. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {openNativeAttemptController} from '../services/pipeline/native-async-attempts.mjs';
import {memory,options,fakeProcesses,until,authority,conditions} from './support/native_attempt_controller_fixture.mjs';
import {digest} from '../contracts/codec.ts';

async function controlled(t,name){
 const f=memory(),calls=fakeProcesses(t),controller=await openNativeAttemptController(f.ledger,options('/tmp/wls-controlled-async-'+name));
 t.after(async()=>{for(const call of calls)call.fail();await controller.close();});return {f,calls,controller};
}

test('bounded queue, targeted pending cancellation, original observations and same-attempt handle retry',async t=>{
 const {f,calls,controller:c}=await controlled(t,'queue');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);
 assert.equal(first.durableAccepted===false||first.durableAccepted===null,true);
 calls[0].accept();calls[0].dispatch();
 const active=await c.status({job:first.job});assert.equal(active.durableAccepted,true);assert.equal(active.phase,'provider-dispatch-observed');assert.equal(active.progress.fraction,null);
 const duplicate=await c.submit({attempt:'one'});assert.equal(duplicate.job,first.job);assert.equal(calls.length,1);
 const second=await c.submit({attempt:'two'}),third=await c.submit({attempt:'three'}),reads=f.reads;
 await assert.rejects(c.submit({attempt:'four'}),/BACKPRESSURE/);assert.equal(f.reads,reads);
 const cancelled=await c.cancel({job:second.job});assert.equal(cancelled.phase,'not-submitted');assert.equal(cancelled.durableAccepted,false);assert.deepEqual(calls[0].signals,[]);
 calls[0].complete();assert.equal((await c.wait({job:first.job})).nativeStatus,'completed');
 await until(()=>calls.length===2);assert.equal(calls[1].request.attempt,'three');
 calls[1].accept();calls[1].dispatch();calls[1].complete();assert.equal((await c.wait({job:third.job})).nativeStatus,'completed');
 const late=await c.cancel({job:first.job});assert.equal(late.nativeStatus,'completed');assert.deepEqual(calls[0].signals,[]);
});

test('loss after a native claim is recovery-required, pending work stays unaccepted and no init retry occurs',async t=>{
 const {calls,controller:c}=await controlled(t,'loss');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();
 const pending=await c.submit({attempt:'two'});calls[0].fail();
 const lost=await c.wait({job:first.job});assert.equal(lost.phase,'recovery-required');assert.equal(lost.durableAccepted,true);assert.equal(lost.nativeState,null);
 assert.equal((await c.status({job:pending.job})).phase,'not-submitted');assert.equal((await c.status({job:pending.job})).durableAccepted,false);
 await assert.rejects(c.submit({attempt:'three'}),/RECOVERY_REQUIRED/);assert.equal(calls.length,1);
});

test('loss before acknowledgment leaves acceptance unknown, never falsely unaccepted',async t=>{
 const {calls,controller:c}=await controlled(t,'unacknowledged');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].fail();
 const lost=await c.wait({job:first.job});assert.equal(lost.phase,'recovery-required');assert.equal(lost.durableAccepted,null);assert.equal(lost.nativeExecutionId,null);
});

test('current source revocation aborts owned work and withholds cached metadata/results',async t=>{
 const {f,calls,controller:c}=await controlled(t,'revocation');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();calls[0].dispatch();
 await c.submit({attempt:'two'});f.revoke();
 await assert.rejects(c.status({job:first.job}),/CURRENT_ACCESS|SOURCE_RIGHTS/);assert.deepEqual(calls[0].signals,['SIGTERM']);calls[0].fail();
 await assert.rejects(c.inspect({job:first.job}),/CURRENT_ACCESS|SOURCE_RIGHTS/);assert.equal(calls.length,1);
});

test('aborting a wait stops only consumption; explicit cancellation targets the owned job',async t=>{
 const {calls,controller:c}=await controlled(t,'wait');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();calls[0].dispatch();
 const signal=new AbortController(),waiting=c.wait({job:first.job,signal:signal.signal}),rejected=assert.rejects(waiting,/WAIT_CANCELLED|NATIVE_ASYNC_CANCELLED/);
 signal.abort();await rejected;assert.deepEqual(calls[0].signals,[]);
 const request=await c.cancel({job:first.job});assert.equal(request.cancellationRequested,true);assert.deepEqual(calls[0].signals,['SIGTERM']);
 calls[0].complete();const completed=await c.wait({job:first.job});assert.equal(completed.nativeStatus,'completed','Actual original terminal outcome wins late/cooperative stop races');
});

test('job selectors are snapshotted before awaits and accessors/unknown fields never trigger source reads',async t=>{
 const {f,calls,controller:c}=await controlled(t,'selectors');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();calls[0].dispatch();calls[0].complete();await c.wait({job:first.job});
 const reads=f.reads;let accessed=false;
 await assert.rejects(c.status({get job(){accessed=true;return first.job;}}),/JOB_ARGUMENT/);assert.equal(accessed,false);assert.equal(f.reads,reads);
 await assert.rejects(c.status({job:first.job,outputRoot:'/tmp/other'}),/JOB_ARGUMENT/);assert.equal(f.reads,reads);
 const args={job:first.job},pending=c.status(args);args.job='native-job-'+'0'.repeat(32);assert.equal((await pending).job,first.job);
});

test('actual native async controller returns without awaiting execution and resumes original result after close',{timeout:45000},async t=>{
 const f=memory(),directory=await mkdtemp('/tmp/wls-native-controller-');let c;
 t.after(async()=>{await c?.close();await rm(directory,{recursive:true,force:true});});
 const before=f.records.size;c=await openNativeAttemptController(f.ledger,options(directory+'/native'));
 const submitted=await c.submit({attempt:'one'});assert.match(submitted.job,/^native-job-/);assert.equal(submitted.progress.fraction,null);
 const completed=await c.wait({job:submitted.job});assert.equal(completed.durableAccepted,true);assert.equal(completed.nativeStatus,'completed');
 const first=await c.inspect({job:submitted.job});assert.equal(first.readback.runtime.provider,'wls.native-attempt-point-4k-async-worker.v1');assert.equal(f.records.size,before,'Job control creates no Ledger records');
 const same=await c.submit({attempt:'one'});assert.equal(same.job,submitted.job);
 await c.close();c=await openNativeAttemptController(f.ledger,options(directory+'/native',{mode:'resume'}));
 const restored=await c.reopen({attempt:'one'});assert.equal((await c.wait({job:restored.job})).nativeExecutionId,completed.nativeExecutionId);
 const again=await c.inspect({job:restored.job});assert.equal(again.readback.reusedResponse,true);assert.deepEqual(again.readback.artifacts,first.readback.artifacts);
 const checkpoint=JSON.parse(await readFile(directory+'/native/.agent-state/checkpoint.json','utf8'));assert.deepEqual(Object.keys(checkpoint.state.attempts),['one']);
 const checkpointBytes=await readFile(directory+'/native/.agent-state/checkpoint.json'),admissions=[];
 f.ledger.admit=async request=>{
  admissions.push(structuredClone(request.candidate));if(admissions.length===3)throw Error('authored partial admission failure');
  const id=request.candidate.recordId,previous=f.records.get(id);
  if(previous)assert.equal(digest(previous.row.data.candidate),digest(request.candidate));
  else f.records.set(id,{bytes:Buffer.from(request.bytes),row:{recordId:id,predicate:request.candidate.assertion.predicate,data:{corpusId:request.corpusId,releaseId:request.releaseId,candidate:structuredClone(request.candidate),ruling:{candidateId:request.candidate.candidateId,recordId:id,authority:request.authority,ruledAt:request.ruledAt,outcome:'ADMITTED_WITH_CONDITIONS',conditions:structuredClone(request.candidate.conditions)}}}});
  return {nativeResult:{admitted:[id],inserted:previous?[]:[id],existing:previous?[id]:[],refused:[]}};
 };
 const intent={at:new Date().toISOString(),authority,conditions:[...conditions]};
 await assert.rejects(c.retain({job:restored.job,intent}),/LEDGER_ADMISSION_UNAVAILABLE/);
 const retained=await c.retain({job:restored.job,intent});assert.equal(retained.admissions.length,7);assert.equal(retained.admissions.filter(a=>a.existing).length,2);
 assert.deepEqual(admissions[0],admissions[3]);assert.deepEqual(admissions[1],admissions[4]);
 assert.deepEqual(await readFile(directory+'/native/.agent-state/checkpoint.json'),checkpointBytes,'Admission-only retries never reopen or execute native work');
 f.revoke();await assert.rejects(c.retain({job:restored.job,intent}),/CURRENT_ACCESS|SOURCE_RIGHTS/);assert.equal(admissions.length,10);
});

test('initialization requires a native claim observation and read-only reopen cannot initialize',async t=>{
 const {calls,controller:c}=await controlled(t,'initial-claim');
 await assert.rejects(c.reopen({attempt:'one'}),/INITIALIZE_REQUIRES_EXECUTE/);assert.equal(calls.length,0);
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].complete();
 const lost=await c.wait({job:first.job});assert.equal(lost.phase,'recovery-required');assert.equal(lost.durableAccepted,null);
});

test('global asynchronous capacity is two and close waits for actual owned process settlement',async t=>{
 const calls=fakeProcesses(t),owners=[];
 t.after(async()=>{for(const call of calls)call.fail();await Promise.all(owners.map(c=>c.close()));});
 for(let i=0;i<3;i++)owners.push(await openNativeAttemptController(memory().ledger,options('/tmp/wls-controller-global-'+i)));
 const first=await owners[0].submit({attempt:'one'}),second=await owners[1].submit({attempt:'two'});
 await until(()=>calls.length===2);
 const third=await owners[2].submit({attempt:'three'});assert.equal((await owners[2].status({job:third.job})).phase,'queued-unaccepted');assert.equal(calls.length,2);
 calls[0].accept();calls[0].dispatch();let closed=false;const closing=owners[0].close().then(()=>{closed=true;});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(closed,false);assert.deepEqual(calls[0].signals,['SIGTERM']);assert.equal(calls.length,2);
 calls[0].fail();await closing;await until(()=>calls.length===3);assert.equal(calls[2].request.attempt,'three');
 calls[1].accept();calls[1].complete();calls[2].accept();calls[2].complete();
 assert.equal((await owners[1].wait({job:second.job})).nativeStatus,'completed');assert.equal((await owners[2].wait({job:third.job})).nativeStatus,'completed');
 await assert.rejects(owners[0].status({job:first.job}),/OWNER_CLOSED/);
});

test('queued descriptors expire without claiming native work',async t=>{
 const {calls,controller:c}=await controlled(t,'queue-expiry');
 await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();
 t.mock.timers.enable({apis:['setTimeout']});
 const pending=await c.submit({attempt:'two'});t.mock.timers.tick(60000);
 const expired=await c.status({job:pending.job});assert.equal(expired.phase,'not-submitted');assert.equal(expired.error,'NATIVE_ASYNC_QUEUE_EXPIRED');assert.equal(expired.durableAccepted,false);assert.equal(calls.length,1);
 t.mock.timers.reset();calls[0].complete();
});

test('finished cache expiry removes only disposable handles and never initiates native work',async t=>{
 const {calls,controller:c}=await controlled(t,'cache-expiry');
 const first=await c.submit({attempt:'one'});await until(()=>calls.length===1);calls[0].accept();calls[0].complete();await c.wait({job:first.job});
 t.mock.timers.enable({apis:['Date'],now:Date.now()+300001});
 await assert.rejects(c.status({job:first.job}),/JOB_UNAVAILABLE/);assert.equal(calls.length,1);t.mock.timers.reset();
});
