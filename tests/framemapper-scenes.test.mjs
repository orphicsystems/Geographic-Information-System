import test from 'node:test';import assert from 'node:assert/strict';import {readFile,mkdtemp,rm} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {inspectScenes} from '../local-results/framemapper-scenes.mjs';
import {inspectScenesRetained} from '../services/pipeline/scenes.mjs';
import {openLedger} from '../adapters/persistent-ledger.mjs';import {retainDocument,reopenRetained} from '../services/pipeline/runtime.mjs';
const vectors=JSON.parse(await readFile(new URL('../fixtures/framemapper/scene-rule-vectors.json',import.meta.url)));
const sources=[{sourceId:'fixture:landsat-stac',accessClass:'open',adapter:'landsat-c2l2-stac-metadata.v1',yields:['observation']}];
function payload(c){return {schema:'wls.framemapper-scenes-request.v1',inputRef:'fixture:scene-input',artifactRef:'fixture:scene-page',query:c.query,mode:'synthetic',sources,stacBytesHex:c.stacBytesHex,receivedAt:c.receivedAt};}
const plain=v=>JSON.parse(JSON.stringify(v));
test('scene import-only migration retains the exact original rule body',async()=>{
 const adapted=await readFile(new URL('../adapters/framemapper/scenes-core.ts',import.meta.url),'utf8'),original=adapted.replace("from './scene-context.ts'","from '../economy/sourceRegistry'").replace("from './scene-context.ts'","from '../economy/industrialObservationQualityRegistry'").replace("from './upstream/industrialObservationQuality.ts'","from '../economy/industrialObservationQuality'");
 assert.equal(createHash('sha256').update(original).digest('hex'),vectors.sourceSha256);
});
for(const c of vectors.cases)test('original scene parity: '+c.name,()=>{
 const r=inspectScenes(payload(c));const expected=structuredClone(c.expected);expected.executionRef=r.nativeResult.executionRef;
 assert.deepEqual(plain(r.nativeResult),expected);assert.equal(r.nativeResult.limits.pixelsRead,0);assert.equal(r.nativeResult.limits.admission,'NOT_PERFORMED');assert.notEqual(r.identities.upstreamInvocationRef,'gsc.rs-scene-inspect.v1');
 assert.equal(JSON.stringify(r.nativeResult).includes('DO-NOT-FETCH.tif'),false);
});
test('scene ingress fails duplicate keys, bad UTF-8, authority additions and transient-source leakage',()=>{
 const p=payload(vectors.cases[0]);assert.throws(()=>inspectScenes({...p,url:'https://invalid.example'}),/request-contract/);
 assert.throws(()=>inspectScenes({...p,stacBytesHex:Buffer.from('{"a":1,"a":2}').toString('hex')}),/duplicate_key/);
 assert.throws(()=>inspectScenes({...p,stacBytesHex:'ff'}),/encoded data/);
 assert.throws(()=>inspectScenes({...p,mode:'operational'}),/SOURCE_NOT_ELIGIBLE/);
 assert.equal(inspectScenes(p).nativeResult.accounting.selected,1);
 const bad=structuredClone(p);bad.query.aoi.bbox=[170,0,-170,1];assert.throws(()=>inspectScenes(bad),/DATELINE_UNSUPPORTED/);
});
test('qualified Ledger STAC metadata inspection retains native NCP output and never promotes receipt into WLS availability',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-scene-retained-');let ledger=await openLedger(root);
 const at='2026-10-19T01:08:00Z',authority='fixture:scene-reviewer',conditions=['Author-owned synthetic page and rights only; no genuine imagery source, asset or inference acceptance.'];
 const doc=(id,kind,body,metadata={},capturedAt=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:capturedAt,capturedAt,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 const b={qualificationRef:'fixture:scene-rights',sourceId:'fixture:landsat-stac'},input={schema:'wls.retained-scene-input.v1',artifactRef:'fixture:scene-page',sourceProfileRef:'fixture:scene-profile',query:vectors.cases[0].query,mode:'synthetic'},meta={inputRefs:[input.artifactRef,input.sourceProfileRef],accessBinding:b};
 try{
  await doc('fixture:scene-terms','wls:source-terms',{terms:'Synthetic fixture.'});const gate={state:'allowed',reviewedTermsRef:'fixture:scene-terms',reviewer:authority,rightsVersion:'fixture:v1',reviewedAt:'2026-01-01T00:00:00Z',effectiveFrom:'2026-01-01T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z'};
  await doc(b.qualificationRef,'wls:rights-qualification',{sourceId:b.sourceId,recordRefs:['fixture:scene-input',input.artifactRef,input.sourceProfileRef,'fixture:scene-extra'],allowedProducts:['materials'],allowedPurposes:['scene-metadata-inspection'],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
  await doc(input.artifactRef,'wls:authored-declaration',Buffer.from(vectors.cases[0].stacBytesHex,'hex'),{accessBinding:b},vectors.cases[0].receivedAt);
  await doc(input.sourceProfileRef,'wls:scene-source-profile',{schema:'wls.scene-source-profile.v1',mode:'synthetic',...sources[0]},{accessBinding:b});
  await doc('fixture:scene-input','wls:scene-input',input,meta);const args={inputRef:'fixture:scene-input',product:'materials',cutoff:at,authority,conditions};
  const run=await inspectScenesRetained(ledger,args);assert.equal(run.status,'completed',JSON.stringify(run.occurrence.execution));const result=run.occurrence.result.data.nativeOutput.nativeResult;
  assert.equal(result.nativeResult.accounting.selected,1);assert.equal(result.nativeResult.provenance.knownAt,vectors.cases[0].receivedAt);assert.match(result.availabilityPolicy,/receipt clock only/);assert.equal(result.nativeResult.scenes[0].assets[0].projectedCrs,'EPSG:32617');
  const count=(await ledger.list()).length;assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);assert.equal((await ledger.list()).length,count);
  await assert.rejects(inspectScenesRetained(ledger,{...args,cutoff:'2026-01-03T00:00:00Z'}),/AFTER_CUTOFF/);
  await doc('fixture:scene-extra','wls:scene-input',input,{...meta,inputRefs:[]});await assert.rejects(inspectScenesRetained(ledger,{...args,inputRef:'fixture:scene-extra'}),/INPUT_BINDINGS/);
  await ledger.close();ledger=await openLedger(root);assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);
  await doc('fixture:scene-revocation','wls:rights-revocation',{qualificationRef:b.qualificationRef});await assert.rejects(inspectScenesRetained(ledger,args),/RIGHTS_BLOCKED|CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
