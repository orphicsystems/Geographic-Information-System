import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall,retainDocument,resolveSourceRows,analyzeRetained,reopenRetained} from '../services/pipeline/runtime.mjs';

test('genuine rail and Seaway candidates use existing Ledger/NCP and retain gaps on restart/revocation',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-source-packs-');let ledger=await openLedger(root);
 const at='2026-10-19T23:44:00Z',authority='fixture:technical-source-reviewer',purpose='fixture:source-pack-integration';
 const conditions=['Isolated test authority only. Real publisher bytes do not qualify production rights, route restrictions, completeness or decisions.'];
 const doc=(id,kind,bytes,metadata={})=>retainDocument(ledger,{id,kind,bytes,metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 const refs=[];
 try{
  await doc('fixture:terms','wls:source-terms',Buffer.from('Authored test terms for isolated database; no production permission.'));
  for(const sourceId of ['stb-service','seaway-notices']){
   const raw=await readFile(new URL('../fixtures/recorded-source/'+sourceId+'.raw',import.meta.url));
   const capture=JSON.parse(await readFile(new URL('../fixtures/recorded-source/'+sourceId+'.capture.json',import.meta.url)));
   assert.equal(capture.artifactDigest,sha(raw));assert.equal(capture.canonicalAdmission,false);
   const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
   assert.equal(normalized.rows.length,sourceId==='stb-service'?3:30);
   assert.ok(normalized.rows.every(r=>r.effectiveFrom===null&&r.publisherPublishedAt===null&&!r.canonicalAdmission));
   const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:technical-only',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
   const qualification={sourceId,allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['retention','transformation','internal-display'].map(a=>[a,gate]))};
   await doc(sourceId+':raw','wls:collector-document',raw,{capture});
   await doc(sourceId+':rights','wls:rights-qualification',Buffer.from(JSON.stringify(qualification)));
   const ref=sourceId+':rows';refs.push(ref);
   await doc(ref,'wls:normalized-source-rows',Buffer.from(JSON.stringify(normalized)),{rawRecordRef:sourceId+':raw',qualificationRecordRef:sourceId+':rights',sourceId,purpose});
  }
  const rows=await resolveSourceRows(ledger,refs,{cutoff:at,product:'corridor',purpose});
  assert.equal(rows.length,33);
  assert.ok(rows.every(r=>r.canonicalAdmission&&r.routeNodes.length===0&&r.availableAt===at));
  assert.ok(rows.every(r=>r.pagination.hasMore),'Limited source pages cannot become complete corridor coverage');
  await assert.rejects(resolveSourceRows(ledger,refs,{cutoff:at,product:'corridor',purpose:'unqualified'}),/PURPOSE/);
  const request={inputRefs:refs,product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['welland','windsor-border'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,purpose,authority,conditions};
  const result=await analyzeRetained(ledger,request);assert.equal(result.status,'completed');
  assert.deepEqual(result.occurrence.result.data.nativeOutput.applicableRefs,[],'Neither an index title nor a weekly carrier metric is a truck restriction');
  const list=await ledger.list(),bytes=Buffer.from((await ledger.read(result.id)).bytes);
  await ledger.close();ledger=await openLedger(root);
  const again=await resolveSourceRows(ledger,refs,{cutoff:at,product:'corridor',purpose});assert.deepEqual(again,rows);
  const reopened=await reopenRetained(ledger,result.id);
  assert.equal(reopened.execution.execution_id,result.occurrence.execution.execution_id);
  assert.deepEqual((await ledger.read(result.id)).bytes,bytes);
  assert.equal((await ledger.list()).length,list.length,'Reopen adds no admission or NCP occurrence');
  await doc('fixture:revoke-rail','wls:rights-revocation',Buffer.from(JSON.stringify({qualificationRef:'stb-service:rights',reason:'fixture revocation'})));
  await assert.rejects(resolveSourceRows(ledger,refs,{cutoff:at,product:'corridor',purpose}),/REVOKED/);
  assert.deepEqual((await ledger.read(result.id)).bytes,bytes,'Revocation fences serving without rewriting historical result bytes');
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});

test('genuine EPA candidates remain unlinked facility context through retained normalization',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-facility-pack-');const ledger=await openLedger(root);
 const at=new Date().toISOString(),authority='fixture:technical-facility-reviewer',purpose='fixture:materials-source-integration';
 const conditions=['Isolated technical fixture; EPA source bytes are not supplier capability, ownership or source permission.'];
 const doc=(id,kind,bytes,metadata={})=>retainDocument(ledger,{id,kind,bytes,metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  const raw=await readFile(new URL('../fixtures/recorded-source/echo-facilities.raw',import.meta.url));
  const capture=JSON.parse(await readFile(new URL('../fixtures/recorded-source/echo-facilities.capture.json',import.meta.url)));
  const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
  assert.equal(normalized.rows.length,48);
  await doc('fixture:epa-terms','wls:source-terms',Buffer.from('Fixture-only terms, not an EPA licence determination.'));
  const gate={state:'allowed',reviewedTermsRef:'fixture:epa-terms',reviewer:authority,rightsVersion:'fixture:technical-only',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc('fixture:epa-rights','wls:rights-qualification',Buffer.from(JSON.stringify({sourceId:'echo-facilities',allowedProducts:['materials'],allowedPurposes:[purpose],gates:Object.fromEntries(['retention','transformation','internal-display'].map(a=>[a,gate]))})));
  await doc('fixture:epa-source','wls:collector-document',raw,{capture});
  await doc('fixture:epa-rows','wls:normalized-source-rows',Buffer.from(JSON.stringify(normalized)),{rawRecordRef:'fixture:epa-source',qualificationRecordRef:'fixture:epa-rights',sourceId:'echo-facilities',purpose});
  const rows=await resolveSourceRows(ledger,['fixture:epa-rows'],{cutoff:at,product:'materials',purpose});
  assert.equal(rows.length,48);assert.ok(rows.every(r=>r.legalEntityRef===null&&r.ownershipRef===null&&r.materialRef===null&&r.capability===null));
  assert.ok(rows.every(r=>r.publisherPublishedAt===null&&r.eventAt===null&&r.latitude===null));
  const corrupted=structuredClone(normalized);corrupted.rows[0].capability='invented polymer production';
  await doc('fixture:epa-forged','wls:normalized-source-rows',Buffer.from(JSON.stringify(corrupted)),{rawRecordRef:'fixture:epa-source',qualificationRecordRef:'fixture:epa-rights',sourceId:'echo-facilities',purpose});
  await assert.rejects(resolveSourceRows(ledger,['fixture:epa-forged'],{cutoff:at,product:'materials',purpose}),/NORMALIZATION_REPLAY_MISMATCH/);
  await assert.rejects(resolveSourceRows(ledger,['fixture:epa-rows'],{cutoff:at,product:'materials',purpose:'unqualified'}),/PURPOSE/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
