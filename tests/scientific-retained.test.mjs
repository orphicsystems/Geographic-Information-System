import test from 'node:test';import assert from 'node:assert/strict';import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';import {retainDocument,reopenRetained} from '../services/pipeline/runtime.mjs';import {executeScientificRetained} from '../services/pipeline/scientific.mjs';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {retainVerification} from '../services/pipeline/lineage.mjs';import {parseStrict} from '../contracts/codec.ts';
const at='2026-10-19T01:08:00Z',authority='fixture:scientific-reviewer',conditions=['Author-owned synthetic CPU scientific fixture; no source authentication or physical qualification.'];
test('persistent Ledger resolves expected Surface request independently and retains native verifier occurrences',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-scientific-persistent-');let ledger=await openLedger(root);
 const f=JSON.parse(await readFile(new URL('../fixtures/followup/declarations.json',import.meta.url))),request={...f.requests.verification,cutoff:at},purpose=request.purpose,bind={qualificationRef:'fixture:scientific-rights',sourceId:'fixture:scientific-author'};
 const doc=(id,kind,body,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  await doc('fixture:scientific-terms','wls:source-terms',{terms:'Author-owned technical fixture only.'});const gate={state:'allowed',reviewedTermsRef:'fixture:scientific-terms',reviewer:authority,rightsVersion:'fixture:v1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  const reportRef=request.bindings.report,expectedRef=request.bindings.expectedRequest,rootRefs=['fixture:verify','fixture:bad-verify','fixture:late-verify','fixture:substitute-verify','fixture:inline-verify'];
  await doc(bind.qualificationRef,'wls:rights-qualification',{sourceId:bind.sourceId,recordRefs:[reportRef,expectedRef,'fixture:bad-report','fixture:late-expected','fixture:wrong-expected',...rootRefs],allowedProducts:['materials'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
  const meta={purpose,accessBinding:bind,inputRefs:[]};
  for(const [role,id] of Object.entries(request.bindings))await doc(id,'wls:scientific-artifact',Buffer.from(f.artifactBytesHex[id],'hex'),meta);
  await doc('fixture:verify','wls:scientific-input',request,{...meta,inputRefs:Object.values(request.bindings)});
  const args={inputRef:'fixture:verify',product:'materials',cutoff:at,authority,conditions},run=await executeScientificRetained(ledger,args);assert.equal(run.status,'completed',JSON.stringify(run.occurrence.execution));
  const v=run.occurrence.result.data.nativeOutput;assert.equal(v.may_authorize,false);assert.ok(v.verification_id);assert.notEqual(v.verification_id,run.occurrence.execution.execution_id);assert.equal(v.numerical_replay,'matched');
  const count=(await ledger.list()).length;assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);assert.equal((await ledger.list()).length,count);
  const second=await executeScientificRetained(ledger,args);assert.notEqual(second.id,run.id);assert.notEqual(second.occurrence.result.data.nativeOutput.verification_id,v.verification_id);
  const cut=new Date().toISOString(),finding=await retainVerification(ledger,{targetRefs:[reportRef],product:'materials',cutoff:cut,authority,conditions,assessments:[{dimension:'semantics',outcome:'pass',reason:'Pinned Surface postprocessing replay matches independently resolved expected request; not original trajectory integration, physical validation or source authentication.',evidenceRefs:[run.id,expectedRef],verifierId:authority}]});
  const result=parseStrict((await ledger.read(finding.id)).bytes.toString());assert.equal(result.findings.find(x=>x.dimension==='semantics').outcome,'pass');assert.equal(result.findings.find(x=>x.dimension==='plausibility').outcome,'unknown');
  const forged=await promisify(execFile)('.venv/bin/python',['-c',`import json,sys
sys.path.insert(0,'adapters/vendor/surface/src')
from geodesic_testbed.inspection import digest,canonical
f=json.load(open('fixtures/followup/declarations.json'));r=f['requests']['verification'];report=json.loads(bytes.fromhex(f['artifactBytesHex'][r['bindings']['report']]))
report['results'][0]['values']['cross_track_m']=0.0
report['report_digest']=digest({k:v for k,v in report.items() if k!='report_digest'})
print(canonical(report).hex())`]);
  await doc('fixture:bad-report','wls:scientific-artifact',Buffer.from(forged.stdout.trim(),'hex'),meta);const altered={...request,bindings:{report:'fixture:bad-report',expectedRequest:expectedRef}};
  await doc('fixture:bad-verify','wls:scientific-input',altered,{...meta,inputRefs:Object.values(altered.bindings)});
  const refused=await executeScientificRetained(ledger,{...args,inputRef:'fixture:bad-verify'});assert.equal(refused.status,'refused');assert.equal(refused.occurrence.result,null);assert.equal((await reopenRetained(ledger,refused.id)).result,null);
  const wrong=structuredClone(f.artifacts[expectedRef]);wrong.limits.cross_track_m*=2;
  await doc('fixture:wrong-expected','wls:scientific-artifact',wrong,meta);const substituted={...request,bindings:{report:reportRef,expectedRequest:'fixture:wrong-expected'}};
  await doc('fixture:substitute-verify','wls:scientific-input',substituted,{...meta,inputRefs:Object.values(substituted.bindings)});assert.equal((await executeScientificRetained(ledger,{...args,inputRef:'fixture:substitute-verify'})).status,'refused');
  await doc('fixture:late-expected','wls:scientific-artifact',f.artifacts[expectedRef],meta,'2026-10-19T02:00:00Z');const late={...request,bindings:{report:reportRef,expectedRequest:'fixture:late-expected'}};
  await doc('fixture:late-verify','wls:scientific-input',late,{...meta,inputRefs:Object.values(late.bindings)});await assert.rejects(executeScientificRetained(ledger,{...args,inputRef:'fixture:late-verify'}),/AFTER_CUTOFF/);
  await ledger.close();ledger=await openLedger(root);assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);
  await doc('fixture:scientific-revoke','wls:rights-revocation',{qualificationRef:bind.qualificationRef});await assert.rejects(executeScientificRetained(ledger,args),/CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
test('all eight existing scientific operations run from persistent document bindings; cancellation retains a sealed refusal',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-scientific-family-'),ledger=await openLedger(root),f=JSON.parse(await readFile(new URL('../fixtures/followup/declarations.json',import.meta.url))),purpose=f.requests.clock.purpose;
 const binding={qualificationRef:'fixture:all-scientific-rights',sourceId:'fixture:all-scientific-author'},meta={accessBinding:binding,purpose,inputRefs:[],transformLineage:[]};
 const doc=(id,kind,body,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 try{
  await doc('fixture:all-scientific-terms','wls:source-terms',{terms:'Author-owned fixtures only.'});const gate={state:'allowed',reviewedTermsRef:'fixture:all-scientific-terms',reviewer:authority,rightsVersion:'fixture:v1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc(binding.qualificationRef,'wls:rights-qualification',{sourceId:binding.sourceId,recordRefs:[...Object.keys(f.artifacts),...Object.keys(f.requests).map(k=>'fixture:scientific:'+k)],allowedProducts:['materials'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
  for(const id of Object.keys(f.artifacts))await doc(id,'wls:scientific-artifact',Buffer.from(f.artifactBytesHex[id],'hex'),meta);
  const runs={};for(const [label,r] of Object.entries(f.requests)){
   const request={...r,cutoff:at},inputRefs=[...new Set([...Object.values(request.bindings),...request.dependencyRefs])],inputRef='fixture:scientific:'+label;
   await doc(inputRef,'wls:scientific-input',request,{...meta,inputRefs});
   const run=await executeScientificRetained(ledger,{inputRef,product:'materials',cutoff:at,authority,conditions});assert.equal(run.status,'completed',label+': '+JSON.stringify(run.occurrence.execution));runs[label]=run;
   assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);
   const result=run.occurrence.result.data;assert.ok(Date.parse(result.availableAt)>=Date.parse(result.completedAt));
  }
  assert.equal(runs.clock.occurrence.result.data.nativeOutput.native.variance,21.75);
  assert.equal(runs.verification.occurrence.result.data.nativeOutput.numerical_replay,'matched');
  assert.equal(runs.surface.occurrence.result.data.nativeOutput.record.domain,'parametric-surface');
  const abort=new AbortController();abort.abort();const cancelled=await executeScientificRetained(ledger,{inputRef:'fixture:scientific:clock',product:'materials',cutoff:at,authority,conditions,signal:abort.signal});
  assert.equal(cancelled.status,'refused');assert.equal(cancelled.occurrence.execution.refusal.code,'worker_cancelled');assert.equal((await reopenRetained(ledger,cancelled.id)).result,null);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
