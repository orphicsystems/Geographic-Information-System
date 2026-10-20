import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {domainGraphFixture} from '../tools/domain_graph_fixture.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {parseRecordedReaderBindings} from '../services/query-api/reader-bindings.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument} from '../services/pipeline/runtime.mjs';
test('native Ledger graph reads preserve original records across restart and refuse independent source revocation',async()=>{
 const root=await mkdtemp('/tmp/wls-domain-graph-');let ledger=await openLedger(root),server;
 try{
  const f=await domainGraphFixture(ledger),args={...f.scope('materials')};delete args.inputCutoff;
  const inventory=await ledger.list(),g=await f.reader.domainContext(args);
  assert.equal(g.nodes.length,4);assert.equal(g.relations.length,2);
  assert.deepEqual(g.reviewHistory.map(r=>r.status),['accepted','rejected']);
  assert.deepEqual(g.reviewHistory[1].supersedesRefs,[g.reviewHistory[0].id]);
  const detail=await f.reader.domainContext({...args,ref:f.sourceRef});
  assert.equal(detail.content.value,(await ledger.read(f.sourceRef)).bytes.toString('utf8'));
  assert((await f.reader.authorizeDelivery(g)).validUntil>Date.now());
  assert.deepEqual(await ledger.list(),inventory);
  if(process.env.WLS_GRAPH_CONTRACT_SEED)await writeFile(process.env.WLS_GRAPH_CONTRACT_SEED,jsonWire({scope:f.scope('materials'),graph:g,detail}));
  const manifest={schema:'wls.recorded-reader-bindings.v5',...f.bindings,domainRefs:[],scientificPins:[],spatialAssetPins:[]};
  assert.deepEqual(JSON.parse(jsonWire(parseRecordedReaderBindings(Buffer.from(jsonWire(manifest))))),{domainRefs:[],graphPins:f.graphPins,projectionRefs:f.projectionRefs,purpose:f.bindings.purpose,scientificPins:[],spatialAssetPins:[]});
  for(const version of [1,2,3,4])assert.throws(()=>parseRecordedReaderBindings(Buffer.from(jsonWire({...manifest,schema:'wls.recorded-reader-bindings.v'+version}))),/fields/);
  await ledger.close();ledger=await openLedger(root);const reader=f.makeReader(ledger);
  assert.deepEqual(await reader.domainContext(args),g);
  server=createServer(reader);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/v2/domain-context?'+new URLSearchParams(args);
  const response=await fetch(url);assert.equal(response.status,200);assert.deepEqual(await response.json(),g);
  assert.equal((await fetch(url+'&execute=graph.run')).status,400);
  assert.deepEqual(await ledger.list(),inventory);
  // Rebind the fixture's revocation helper to the reopened native Ledger.
  const {retainDocument}=await import('../services/pipeline/runtime.mjs'),at=new Date().toISOString();
  await retainDocument(ledger,{id:'fixture:graph:revocation',kind:'wls:rights-revocation',
   bytes:Buffer.from(jsonWire({qualificationRef:'fixture:graph:rights'})),metadata:{},
   publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority:'fixture:graph-reviewer',
   conditions:['Fixture revocation only'],rightsDecision:'PERMITTED'});
  await assert.rejects(reader.domainContext(args),e=>e.code==='rights-blocked');
  assert.equal((await fetch(url)).status,403);
 }finally{
  if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await ledger.close();await rm(root,{recursive:true,force:true});
 }
});
test('normalized graph source access contributes its own delivery horizon and cannot survive expiry',async t=>{
 const root=await mkdtemp('/tmp/wls-graph-normalized-'),ledger=await openLedger(root);
 try{
  const normalizedInputRef='fixture:graph:normalized-rows',qualificationRef='fixture:graph:normalized-rights';
  const f=await domainGraphFixture(ledger,{normalizedInputRef}),at='2026-10-19T00:00:00Z';
  const until=Date.now()+60000,purpose=f.bindings.purpose,sourceId='comtrade-preview';
  const doc=(id,kind,bytes,metadata={})=>retainDocument(ledger,{id,kind,bytes,metadata,
   publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority:'fixture:graph-reviewer',
   conditions:['Authored normalized graph-source access test.'],rightsDecision:'PERMITTED'});
  const gate={state:'allowed',reviewedTermsRef:'fixture:graph:terms',reviewer:'fixture:graph-reviewer',
   rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  const gates=Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,{...gate}]));
  gates.access.expiresAt=new Date(until).toISOString();
  await doc(qualificationRef,'wls:rights-qualification',Buffer.from(jsonWire({sourceId,
   allowedProducts:['materials'],allowedPurposes:[purpose],gates})));
  await doc(normalizedInputRef,'wls:normalized-source-rows',(await ledger.read('fixture:chart:materials:0:rows')).bytes,
   {rawRecordRef:'fixture:chart:materials:0:raw',qualificationRecordRef:qualificationRef,sourceId,purpose});
  const args={product:'materials',projectionRef:f.projectionRefs.materials,cutoff:f.cutoff};
  const g=await f.reader.domainContext(args),permit=await f.reader.authorizeDelivery(g);
  assert.equal(permit.validUntil,until,'normalized source access expiry must constrain final delivery');
  assert(g.records.some(r=>r.id===normalizedInputRef));
  t.mock.method(Date,'now',()=>until);
  await assert.rejects(f.reader.authorizeDelivery(g),e=>e.code==='rights-blocked');
  await assert.rejects(f.reader.domainContext(args),e=>e.code==='rights-blocked');
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
