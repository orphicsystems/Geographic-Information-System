import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {retainDecision,decisionsAsOf} from '../services/pipeline/decisions.mjs';
test('versioned review preserves rival identities and historical/future-effective branches',{timeout:30000},async()=>{
 const root=await mkdtemp('/tmp/wls-decisions-'),ledger=await openLedger(root);
 const t0='2026-10-18T09:00:00Z',t1='2026-10-18T10:00:00Z',t2='2026-10-18T11:00:00Z',t3='2026-10-18T12:00:00Z';
 const auth={authority:'fixture:reviewer',conditions:['Author-owned qualification fixture; no real entity adjudication.'],rightsDecision:'PERMITTED'};
 try{
  await retainDocument(ledger,{...auth,id:'fixture:entity-evidence',kind:'wls:authored-declaration',bytes:Buffer.from('Fixture provider declarations A and B'),metadata:{},publishedAt:t0,capturedAt:t0,availableAt:t0,ruledAt:t0});
  const decision={schema:'wls.review-decision.v1',kind:'entity-identity',scopeKey:'fixture:entity-scope',status:'accepted',reason:'Declared fixture identity review',evidenceRefs:['fixture:entity-evidence'],inputCutoff:t0,effectiveFrom:t0,effectiveTo:null,supersedesRefs:[],value:{namespace:'fixture:canonical',canonicalId:'entity:A',providerKeys:[{namespace:'provider:a',key:'one'}]}};
  const a=await retainDecision(ledger,decision,{...auth,at:t1});
  const b=await retainDecision(ledger,{...decision,value:{...decision.value,canonicalId:'entity:B'}},{...auth,at:t1});
  assert.equal((await decisionsAsOf(ledger,{kind:decision.kind,scopeKey:decision.scopeKey,cutoff:t1,effectiveAt:t1})).status,'conflict');
  await assert.rejects(retainDecision(ledger,{...decision,supersedesRefs:[a.id]},{...auth,at:t2}),/PREDECESSOR_SCOPE/,'A predecessor cannot leak in after the decision input cutoff');
  await assert.rejects(retainDecision(ledger,{...decision,confidence:.99},{...auth,at:t2}),/DECISION_FIELDS/);
  await assert.rejects(retainDecision(ledger,{...decision,value:{...decision.value,truth:true}},{...auth,at:t2}),/VALUE_FIELDS/);
  const resolved=await retainDecision(ledger,{...decision,inputCutoff:t1,supersedesRefs:[a.id,b.id],effectiveFrom:t3},{...auth,at:t2});
  assert.equal((await decisionsAsOf(ledger,{kind:decision.kind,scopeKey:decision.scopeKey,cutoff:t2,effectiveAt:t1})).status,'conflict','A future-effective ruling does not retire currently effective alternatives');
  const current=await decisionsAsOf(ledger,{kind:decision.kind,scopeKey:decision.scopeKey,cutoff:t2,effectiveAt:t3});
  assert.equal(current.resolution.canonicalId,'entity:A');assert.equal(current.versions.length,3);assert.deepEqual(current.decisionRefs,[resolved.id]);
  const historical=await decisionsAsOf(ledger,{kind:decision.kind,scopeKey:decision.scopeKey,cutoff:t1,effectiveAt:t3});assert.equal(historical.status,'conflict');
  await assert.rejects(retainDecision(ledger,{...decision,scopeKey:'another',supersedesRefs:[a.id]},{...auth,at:t2}),/PREDECESSOR_SCOPE/);
  await assert.rejects(retainDecision(ledger,{...decision,inputCutoff:'2026-10-18T08:00:00Z'},{...auth,at:t2}),/AFTER_CUTOFF/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
test('many-to-many classification retains editions, quantity bases and suppression without backward revision leakage',{timeout:30000},async()=>{
 const root=await mkdtemp('/tmp/wls-classification-'),ledger=await openLedger(root);
 const t0='2026-10-18T09:00:00Z',t1='2026-10-18T10:00:00Z',t2='2026-10-18T11:00:00Z';
 const auth={authority:'fixture:classifier',conditions:['Authored classification fixture, not an HS customs ruling.'],rightsDecision:'PERMITTED'};
 try{
  await retainDocument(ledger,{...auth,id:'fixture:classification-source',kind:'wls:authored-declaration',bytes:Buffer.from('Fixture many-to-many edition mapping'),metadata:{},publishedAt:t0,capturedAt:t0,availableAt:t0,ruledAt:t0});
  const d={schema:'wls.review-decision.v2',kind:'classification',scopeKey:'fixture:edition-map',status:'accepted',reason:'Authored fixture mapping has two material targets with separate quantity bases; shares remain unknown.',evidenceRefs:['fixture:classification-source'],inputCutoff:t0,effectiveFrom:t0,effectiveTo:null,supersedesRefs:[],value:{source:{namespace:'fixture:HS',edition:'2022',code:'390210'},targets:[{namespace:'fixture:material',edition:'1',code:'base',quantityBasis:'base-polymer'},{namespace:'fixture:material',edition:'1',code:'compound',quantityBasis:'compound'}],suppression:'unknown'}};
  const a=await retainDecision(ledger,d,{...auth,at:t1});
  const b=await retainDecision(ledger,{...d,inputCutoff:t1,supersedesRefs:[a.id],value:{...d.value,suppression:'suppressed'}},{...auth,at:t2});
  const old=await decisionsAsOf(ledger,{kind:d.kind,scopeKey:d.scopeKey,cutoff:t1,effectiveAt:t2});assert.equal(old.resolution.targets.length,2);assert.equal(old.resolution.suppression,'unknown');
  const current=await decisionsAsOf(ledger,{kind:d.kind,scopeKey:d.scopeKey,cutoff:t2,effectiveAt:t2});assert.equal(current.resolution.suppression,'suppressed');assert.deepEqual(current.decisionRefs,[b.id]);assert.equal(current.versions.length,2);
  await assert.rejects(retainDecision(ledger,{...d,value:{...d.value,targets:[d.value.targets[0],d.value.targets[0]]}},{...auth,at:t1}),/MANY_TO_MANY/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
