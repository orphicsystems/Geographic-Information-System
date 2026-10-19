import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument,pipelineCall,analyzeRetained,reopenRetained} from '../services/pipeline/runtime.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
test('reviewed source revisions enter actual NCP, retain original rows, and reopen without execution',{timeout:45000},async()=>{
 const root=await mkdtemp('/tmp/wls-procurement-');let ledger=await openLedger(root);
 const t0='2026-10-19T01:00:00Z',t1='2026-10-19T01:10:00Z',t2='2026-10-19T01:20:00Z';
 const author={authority:'fixture:procurement-reviewer',conditions:['Authored structural notices and fixture rights only; not genuine TED qualification.'],rightsDecision:'PERMITTED'};
 const doc=(id,kind,bytes,metadata={})=>retainDocument(ledger,{...author,id,kind,bytes,metadata,publishedAt:t0,capturedAt:t0,availableAt:t0,ruledAt:t0});
 try{
  await doc('fixture:terms','wls:source-terms',Buffer.from('Author-created test notice scope.'));
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:author.authority,rightsVersion:'fixture:1',reviewedAt:t0,effectiveFrom:t0,expiresAt:'2027-01-01T00:00:00Z'};
  const q={sourceId:'ted-notice',allowedProducts:['procurement'],allowedPurposes:['fixture-revisions'],gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))};
  await doc('fixture:rights','wls:rights-qualification',Buffer.from(JSON.stringify(q)));
  const rowIds=[];
  for(const revision of ['original','changed']){
   const bytes=execFileSync('.venv/bin/python',['-c',"import sys;sys.path[:0]=['tests','python'];from test_source_normalizers import notice_fixture;sys.stdout.buffer.write(notice_fixture("+(revision==='original'?'None':"'cancel'")+"))"]);
   const capture={sourceId:'ted-notice',url:'https://example.invalid/authored-structural-test',receivedAt:t0,artifactDigest:sha(bytes)};
   const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:bytes.toString('hex')});rowIds.push(normalized.rows[0].id);
   await doc('fixture:'+revision+':raw','wls:collector-document',bytes,{capture});
   await doc('fixture:'+revision,'wls:normalized-source-rows',Buffer.from(JSON.stringify(normalized)),{rawRecordRef:'fixture:'+revision+':raw',qualificationRecordRef:'fixture:rights',sourceId:'ted-notice',purpose:'fixture-revisions'});
  }
  const inputRefs=['fixture:original','fixture:changed'];
  const decision={schema:'wls.review-decision.v1',kind:'procurement-revision',scopeKey:'fixture:lot-revision',status:'accepted',reason:'Explicit fixture author review; declared notice identifier alone does not establish canonical row identity.',evidenceRefs:inputRefs,inputCutoff:t0,effectiveFrom:t0,effectiveTo:null,supersedesRefs:[],value:{providerId:'ted',procedureId:'fixture-procedure',lotId:'LOT-0001',previousRowId:rowIds[0],nextRowId:rowIds[1]}};
  const d=await retainDecision(ledger,decision,{...author,at:t1});
  const request={inputRefs,product:'procurement',operation:'wls.procurement-revisions.v1',parameters:{capabilities:[]},cutoff:t2,purpose:'fixture-revisions',authority:author.authority,conditions:author.conditions,reviewScopes:[decision.scopeKey]};
  await assert.rejects(analyzeRetained(ledger,{...request,cutoff:t0}),/REVIEW_UNRESOLVED/);
  const run=await analyzeRetained(ledger,request);assert.equal(run.status,'completed');
  const output=run.occurrence.result.data.nativeOutput;assert.equal(output.opportunities.length,1);assert.equal(output.opportunities[0].status,'cancelled');assert.equal(output.opportunities[0].actionable,false);
  const [old,next]=output.opportunities[0].versions;
  assert.equal(next.supersedes,old.id);assert.equal(next.sourceAvailableAt,t0);assert.deepEqual(next.revisionDecisionRefs,[d.id]);
  const originalDocument=JSON.parse((await ledger.read('fixture:changed')).bytes.toString());assert.equal(originalDocument.rows[0].supersedes,null,'Canonical normalization bytes remain unchanged');
  const occurrence=await ledger.read(run.id);assert.deepEqual(occurrence.row.data.candidate.assertion.metadata.inputRefs,[...inputRefs,d.id]);
  await retainProjection(ledger,{id:'fixture:procurement-projection',occurrenceRef:run.id,inputRefs,product:'procurement',inputCutoff:t2,authority:author.authority,conditions:author.conditions});
  const cutoff=new Date().toISOString(),reader=recordedReader(ledger,{projectionRefs:{procurement:'fixture:procurement-projection'},purpose:'fixture-revisions'});
  const projection=await reader.query(new URLSearchParams({product:'procurement',cutoff}));assert.equal(projection.rows.find(r=>r.id===rowIds[1]).supersedes,rowIds[0]);
  const before=(await ledger.list()).length;await ledger.close();ledger=await openLedger(root);
  const reopened=await reopenRetained(ledger,run.id);assert.equal(reopened.result.result_id,run.occurrence.result.result_id);assert.equal((await ledger.list()).length,before);
  const restarted=recordedReader(ledger,{projectionRefs:{procurement:'fixture:procurement-projection'},purpose:'fixture-revisions'});assert.equal((await restarted.query(new URLSearchParams({product:'procurement',cutoff}))).rows.find(r=>r.id===rowIds[1]).supersedes,rowIds[0]);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
