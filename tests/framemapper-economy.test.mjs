import test from 'node:test';import assert from 'node:assert/strict';import {readFile,mkdtemp,rm} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {inspectEconomy} from '../adapters/framemapper/economy.ts';
import {inspectFrameStateRetained} from '../services/pipeline/framemapper.mjs';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {retainDocument,reopenRetained} from '../services/pipeline/runtime.mjs';
const vectors=JSON.parse(await readFile(new URL('../fixtures/framemapper/economy-rule-vectors.json',import.meta.url)));
test('FrameMapper pure rules retain exact upstream source identity and original parity vectors',async()=>{
 assert.equal(createHash('sha256').update(await readFile(new URL('../adapters/framemapper/upstream/types.ts',import.meta.url))).digest('hex'),vectors.sourceSha256);
 for(const c of vectors.cases){const r=inspectEconomy(c.request);assert.deepEqual(r.nativeIssues,c.nativeIssues,c.name);assert.equal(r.physicalTruthAttested,false);assert.deepEqual(r.unresolved,c.request.state.unresolved);}
});
test('magnitude normalization preserves basis, separates prices/stocks, refuses unknown units and overflow',()=>{
 const p=structuredClone(vectors.cases[0].request),r=inspectEconomy(p);
 assert.equal(r.magnitudes[0].magnitudeKtPerYear,2000);assert.equal(r.magnitudes[0].declaredBasis,'gross_weight');assert.equal(r.magnitudes[1].measurementClass,'market_price');assert.equal(r.magnitudes[1].magnitudeKtPerYear,null);
 p.state.observations[0].unit='bushels';assert.equal(inspectEconomy(p).magnitudes[0].magnitudeKtPerYear,null);
 p.state.observations[0].unit='Mt/y';p.state.observations[0].value=9007199254740991;assert.equal(inspectEconomy(p).magnitudes[0].disposition,'unsupported-numeric-range');
 p.state.observations[0].value=2;p.state.observations[0].metric='unknown_metric';assert.throws(()=>inspectEconomy(p),/observation-contract/);
 assert.throws(()=>inspectEconomy({...p,url:'https://invalid.example'}),/request-contract/);
 const q=structuredClone(vectors.cases[0].request);q.state.flows[0].basis='metal_content';assert.equal(inspectEconomy(q).magnitudes.at(-1).disposition,'basis-unit-conflict');
});
test('native Ledger-bound TypeScript NCP inspection retains proposed provider IDs, bindings, seals and rights refusal',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-frame-state-'),ledger=await openLedger(root),at='2026-10-19T01:08:00Z',authority='fixture:frame-owner',conditions=['Authored fixture and scoped test permission only; no operational adjudication.'];
 const doc=(id,kind,body,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.from(JSON.stringify(body)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  await doc('fixture:terms','wls:source-terms',{terms:'Author-owned test fixture.'});const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc('fixture:rights','wls:rights-qualification',{sourceId:'fixture:frame-author',recordRefs:['fixture:state','fixture:bad-bindings'],allowedProducts:['materials'],gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))});
  await doc('fixture:source','wls:authored-declaration',{providerId:'fixture:source-A',stateKind:'technical fixture only'});
  const state=vectors.cases[3].request.state,ids=[...new Set(['entities','observations','flows','capacities','dependencies','events'].flatMap(k=>state[k].map(r=>r.id)))];
  const input={schema:'wls.retained-framemapper-economy-input.v1',state,bindings:ids.map(recordId=>({recordId,evidenceRefs:['fixture:source']}))};const m={inputRefs:['fixture:source'],accessBinding:{qualificationRef:'fixture:rights',sourceId:'fixture:frame-author'}};
  await doc('fixture:state','wls:framemapper-economy-input',input,m);const request={inputRef:'fixture:state',product:'materials',cutoff:at,authority,conditions};
  const result=await inspectFrameStateRetained(ledger,request);assert.equal(result.status,'completed',JSON.stringify(result.occurrence.execution));
  const native=result.occurrence.result.data.nativeOutput.nativeResult;assert.deepEqual(JSON.parse(JSON.stringify(native.nativeIssues)),vectors.cases[3].nativeIssues);assert.deepEqual(native.recordIds,ids);assert.equal(native.sourceDeclarations[0].sourceId,'fixture:source-A');
  const before=(await ledger.list()).length;assert.equal((await reopenRetained(ledger,result.id)).result.result_id,result.occurrence.result.result_id);assert.equal((await ledger.list()).length,before);
  await doc('fixture:bad-bindings','wls:framemapper-economy-input',{...input,bindings:[]},m);await assert.rejects(inspectFrameStateRetained(ledger,{...request,inputRef:'fixture:bad-bindings'}),/EVIDENCE_BINDING/);
  await doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights'});await assert.rejects(inspectFrameStateRetained(ledger,request),/CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
