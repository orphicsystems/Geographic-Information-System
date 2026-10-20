import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {boundedRead} from '../services/pipeline/read-budget.mjs';
import {decisionsAsOf} from '../services/pipeline/decisions.mjs';
import {policyEpoch,checkServing} from '../services/pipeline/access.mjs';
const at='2026-10-19T00:00:00Z';
test('mid-scan cancellation stops procurement review and current rights reads at the awaited boundary',async()=>{
 for(const kind of ['wls:review-decision','wls:rights-revocation']){
  const abort=new AbortController(),read=[];
  const ledger={list:async()=>['first','second'].map(id=>({id,kind,availableAt:at,admittedAt:at})),read:async id=>{read.push(id);abort.abort();return {bytes:Buffer.from('{}')};}};
  const epoch=await policyEpoch(ledger),b=boundedRead(ledger,{signal:abort.signal,deadline:performance.now()+1000});
  const task=kind==='wls:review-decision'?decisionsAsOf(b.ledger,{kind:'procurement-revision',scopeKey:'fixture:scope',cutoff:at,effectiveAt:at}):checkServing(b.ledger,epoch,[],'procurement');
  await assert.rejects(task,/cancelled/);assert.deepEqual(read,['first']);
 }
});
test('expired deadline performs no read and no alternate write interface is provided',async()=>{
 let reads=0;const b=boundedRead({read:async()=>reads++,list:async()=>[],admit:async()=>assert.fail('No admission capability')},{deadline:performance.now()-1});
 await assert.rejects(b.ledger.read('fixture:one'),/time-budget/);assert.equal(reads,0);assert.equal(b.ledger.admit,undefined);
});
