/** Actual Ledger/NCP with authored affine declarations and reference permissions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {executeAffineRetained,reopenAffineRetained} from '../services/pipeline/affine.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {exerciseScientificReads} from './support/scientific_read_fixture.mjs';

const ROOT=resolve(import.meta.dirname,'..'),at='2026-10-19T00:00:00Z',purpose='fixture-affine-reconciliation';
const authority='fixture:affine-owner',conditions=['Authored scientific and permission declarations; no physical validity or action authority.'];
const stateFields=['state_id','estimate','covariance','state_labels','state_units','frame_ref','crosscov_policy'];

test('retained affine declarations preserve native receipts, refusal distinctions and original-byte restart',{timeout:90000},async()=>{
 const temp=await mkdtemp('/tmp/wls-affine-retained-'),calls=[];
 let ledger,abortNext=null,deny=null;const originalSpawn=childProcess.spawn;
 childProcess.spawn=function(...args){
  const child=Reflect.apply(originalSpawn,this,args);
  if(args[1]?.includes('wls.pipeline_worker')){
   const stop=abortNext;abortNext=null;
   if(stop)child.stderr.on('data',b=>{if(b.toString().includes('WLS_PIPELINE_READY'))stop.abort();});
   const end=child.stdin.end;
   child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }return child;
 };syncBuiltinESMExports();
 try{
  const fixture=JSON.parse((await promisify(childProcess.execFile)(ROOT+'/.venv/bin/python',
   [ROOT+'/tests/support/affine_fixture.py'],{cwd:ROOT,timeout:10000,maxBuffer:131072})).stdout);
  const artifacts=new Map([
   ['fixture:affine-observation',{value:Buffer.from('Authored mass observations, not physical measurements.'),refs:[]}],
   ['fixture:affine-constraint-evidence',{value:Buffer.from('Authored closed-mass declaration, not an independently verified law.'),refs:[]}],
   ['fixture:affine-source-result',{value:Buffer.from(fixture.sourceResultBytesB64,'base64'),refs:['fixture:affine-observation']}],
  ]),requests=new Map();
  for(const [name,value] of Object.entries(fixture.cases)){
   const native=JSON.parse(value.nativeJson),prefix='fixture:affine:'+name+':';
   const sourceResult=name==='bound'?'fixture:affine-source-result':null,sourceRefs=sourceResult?[sourceResult]:[];
   const bindings={request:prefix+'request',state:prefix+'state',constraint:prefix+'constraint',policy:prefix+'policy',sourceResult};
   artifacts.set(bindings.state,{value:{schema:'wls.affine-state.v1',...Object.fromEntries(stateFields.map(k=>[k,native[k]])),
    evidence_refs:['fixture:affine-observation']},refs:['fixture:affine-observation',...sourceRefs]});
   artifacts.set(bindings.constraint,{value:{schema:'wls.affine-constraint.v1',constraints:native.constraints,
    evidence_refs:['fixture:affine-constraint-evidence']},refs:['fixture:affine-constraint-evidence']});
   artifacts.set(bindings.policy,{value:{schema:'wls.affine-hold-policy.v1',max_normalized_residual:native.max_normalized_residual,
    rationale:'Authored threshold for a declared mathematical example.'},refs:[]});
   artifacts.set(bindings.request,{value:Buffer.from(value.nativeJson),
    refs:[bindings.state,bindings.constraint,bindings.policy,...native.evidence_refs,...sourceRefs]});
   requests.set(prefix+'input',{bindings,refs:[bindings.request,bindings.state,bindings.constraint,bindings.policy,...sourceRefs]});
  }
  ledger=await openLedger(temp+'/ledger');
  const binding={qualificationRef:'fixture:affine-rights',sourceId:'fixture:affine-source'};
  const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),
   metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
  await doc('fixture:affine-terms','wls:source-terms',{scope:conditions[0]});
  const gate={state:'allowed',reviewedTermsRef:'fixture:affine-terms',reviewer:authority,rightsVersion:'fixture:1',
   reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  await doc(binding.qualificationRef,'wls:rights-qualification',{sourceId:binding.sourceId,
   recordRefs:[...artifacts.keys(),...requests.keys()],allowedProducts:['materials'],allowedPurposes:[purpose],
   gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
  for(const [id,{value,refs}] of artifacts)await doc(id,'wls:scientific-artifact',value,{purpose,accessBinding:binding,inputRefs:refs});
  for(const [id,{bindings,refs}] of requests)await doc(id,'wls:scientific-input',
   {schema:'wls.retained-affine-request.v1',operation:'cbsr.affine-exact.v1',purpose,cutoff:at,bindings},
   {purpose,accessBinding:binding,inputRefs:refs});
  const args=name=>({inputRef:'fixture:affine:'+name+':input',product:'materials',cutoff:at,purpose,authority,conditions,
   authorizeOwner:async c=>({validUntil:c.phase===deny?0:Date.now()+60000})});
  await assert.rejects(executeAffineRetained(ledger,{...args('accepted'),authorizeOwner:null}),/OWNER_OPTIONS/);
  const saved=new Map();
  for(const [name,fixtureCase] of Object.entries(fixture.cases)){
   const actual=await executeAffineRetained(ledger,args(name));saved.set(name,actual);
   if(fixtureCase.expected===null){
    assert.equal(actual.disposition,'failed');assert.equal(actual.scientificStatus,null);assert.equal(actual.occurrence.result,null);
   }else{
    assert.equal(actual.status,'completed');
    assert.deepEqual(JSON.parse(jsonWire(actual.occurrence.result.data.nativeOutput)),fixtureCase.expected);
    assert.equal(actual.scientificStatus,fixtureCase.expected.status);
    assert.notEqual(actual.occurrence.execution.execution_id,fixtureCase.expected.execution_id);
   }
  }
  const accepted=saved.get('accepted'),output=accepted.occurrence.result.data.nativeOutput;
  assert.deepEqual(output.candidate.estimate,[62,41]);assert.deepEqual(output.reconciled.estimate,[60.5,39.5]);
  assert.deepEqual(output.reconciled.covariance,[[2,-2],[-2,2]]);
  assert.equal(saved.get('held').scientificStatus,'held');assert.equal(saved.get('unknown').scientificStatus,'refused');
  assert.equal(saved.get('underflow').occurrence.result.data.nativeOutput.reason,'nonzero_numerical_output_underflow');
  assert.equal(saved.get('psd-policy').occurrence.result.data.nativeOutput.reason,'covariance_not_positive_semidefinite');
  const beforeReads=(await ledger.list()).length,executed=calls.filter(x=>x==='analyze').length;
  const originalBytes=(await ledger.read(accepted.id)).bytes;
  assert.match(originalBytes.toString(),/"estimate":\[62\.0,41\.0\]/);
  await ledger.close();ledger=await openLedger(temp+'/ledger');
  for(const [name,value] of saved){
   const reopened=await reopenAffineRetained(ledger,{...args(name),resultRef:value.id});
   assert.deepEqual(reopened.occurrence,value.occurrence);assert.equal(reopened.scientificStatus,value.scientificStatus);
  }
  assert.equal(calls.filter(x=>x==='analyze').length,executed);assert.equal((await ledger.list()).length,beforeReads);
  assert.ok((await ledger.read(accepted.id)).bytes.equals(originalBytes));
  const altered=(id,mutate)=>({list:(...a)=>ledger.list(...a),read:async ref=>{
   const original=await ledger.read(ref);if(ref!==id)return original;
   const item={row:structuredClone(original.row),bytes:Buffer.from(original.bytes)};mutate(item);return item;
  }});
  const replace=(r,mutate)=>{const value=JSON.parse(r.bytes);mutate(value);r.bytes=Buffer.from(jsonWire(value));r.row.data.candidate.provenance.artifactDigest=sha(r.bytes);};
  const noDispatch=calls.length;
  await assert.rejects(executeAffineRetained(ledger,{...args('accepted'),cutoff:'2020-01-01T00:00:00Z'}),/AFTER_CUTOFF/);
  await assert.rejects(executeAffineRetained(ledger,{...args('accepted'),purpose:'other'}),/AFFINE_REQUEST/);
  await assert.rejects(executeAffineRetained(ledger,{...args('accepted'),product:'corridor'}),/HISTORICAL_RIGHTS/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine:accepted:constraint',r=>replace(r,v=>{v.constraints.rhs=[101];})),args('accepted')),/CONSTRAINT_POLICY_BINDING/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine:accepted:policy',r=>replace(r,v=>{v.max_normalized_residual=100;})),args('accepted')),/CONSTRAINT_POLICY_BINDING/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine:accepted:state',r=>replace(r,v=>{v.estimate[0]=60;})),args('accepted')),/STATE_BINDING/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine:accepted:policy',r=>{
   r.row.data.candidate.knownAt='2026-10-20T00:00:00Z';
  }),args('accepted')),/AFTER_CUTOFF/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine-observation',r=>{
   r.bytes=Buffer.from('Changed original evidence');
  }),args('accepted')),/ORIGINAL_DOCUMENT/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine-source-result',r=>replace(r,v=>{v.note='Substituted source';})),args('bound')),/SOURCE_BINDING/);
  await assert.rejects(executeAffineRetained(altered('fixture:affine:accepted:constraint',r=>{
   r.row.data.candidate.assertion.metadata.inputRefs=[];
  }),args('accepted')),/DEPENDENCY_BINDING/);
  assert.equal(calls.length,noDispatch);
  await assert.rejects(reopenAffineRetained(altered(accepted.id,r=>replace(r,v=>{
   v.result.data.nativeOutput.claims.physical_validity=true;
  })),{...args('accepted'),resultRef:accepted.id}));
  assert.equal(calls.filter(x=>x==='analyze').length,executed);
  const cancellation=new AbortController();abortNext=cancellation;
  const cancelled=await executeAffineRetained(ledger,{...args('accepted'),signal:cancellation.signal});
  assert.equal(cancelled.disposition,'cancelled');assert.equal(cancelled.scientificStatus,null);
  assert.equal((await reopenAffineRetained(ledger,{...args('accepted'),resultRef:cancelled.id})).disposition,'cancelled');
  deny='admission';const beforeAdmission=(await ledger.list()).length;
  await assert.rejects(executeAffineRetained(ledger,args('accepted')),/expired|unavailable/);
  assert.equal((await ledger.list()).length,beforeAdmission);
  deny='delivery';
  await assert.rejects(executeAffineRetained(ledger,args('accepted')),/expired|unavailable/);
  assert.equal((await ledger.list()).length,beforeAdmission+1);
  deny=null;
  const scientific=await exerciseScientificReads(ledger,{
   entries:[saved.get('accepted'),saved.get('held'),saved.get('unknown'),saved.get('malformed'),cancelled],
   cutoff:at,purpose,authority,conditions,calls,
  });
  await doc('fixture:affine-revoke','wls:rights-revocation',{qualificationRef:binding.qualificationRef},{},new Date().toISOString());
  const beforeRevocation=calls.length;
  await assert.rejects(executeAffineRetained(ledger,args('accepted')),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  await assert.rejects(reopenAffineRetained(ledger,{...args('accepted'),resultRef:accepted.id}),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  assert.equal(calls.length,beforeRevocation);
  await assert.rejects(scientific.reader.authorizeDelivery(scientific.value));
  await assert.rejects(scientific.reader.scientificContext({...scientific.scope,ref:accepted.id}));
  assert.ok(calls.slice(beforeRevocation).every(action=>action==='normalize'));
  assert.ok((await ledger.read(accepted.id)).bytes.equals(originalBytes));
 }finally{
  await ledger?.close();childProcess.spawn=originalSpawn;syncBuiltinESMExports();await rm(temp,{recursive:true,force:true});
 }
});

test('affine capacity refuses excess work and abort releases both owner slots',async()=>{
 const abort=new AbortController();
 const args={inputRef:'fixture:affine-input',product:'materials',cutoff:at,purpose,authority,conditions,
  signal:abort.signal,authorizeOwner:()=>new Promise(()=>{})};
 const first=executeAffineRetained(null,args),second=executeAffineRetained(null,args);
 const outcomes=Promise.allSettled([first,second]);
 await assert.rejects(executeAffineRetained(null,args),/AFFINE_CAPACITY/);
 abort.abort();
 const refused=await outcomes;
 assert.ok(refused.every(r=>r.status==='rejected'&&/AFFINE_CANCELLED/.test(r.reason.message)));
 await assert.rejects(executeAffineRetained(null,{...args,signal:undefined,
  authorizeOwner:()=>({validUntil:0})}),/expired|unavailable/);
});
