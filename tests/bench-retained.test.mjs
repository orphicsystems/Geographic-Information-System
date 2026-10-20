/** Actual native Ledger/NCP with authored Bench reference and rights declarations. */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {executeBenchRetained,reopenBenchRetained} from '../services/pipeline/bench.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {exerciseScientificReads} from './support/scientific_read_fixture.mjs';

const ROOT=resolve(import.meta.dirname,'..'),at='2026-10-19T00:00:00Z',purpose='fixture-bench-declared-reference';
const authority='fixture:bench-owner',conditions=['Authored technical reference and rights declarations; no physical truth or production authority.'];
const modelId='model:constant-velocity-v1',calibrationId='calibration:receiver-7';

test('retained Bench preserves declared metrics, native indeterminate replay, cancellation and read-only recovery',{timeout:90000},async()=>{
 const temp=await mkdtemp('/tmp/wls-bench-retained-'),calls=[];
 let ledger,abortNext=null,denyAdmission=false,denyDelivery=false;const originalSpawn=childProcess.spawn;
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
   [ROOT+'/tests/support/bench_fixture.py'],{cwd:ROOT,timeout:10000,maxBuffer:131072})).stdout);
  const sample=fixture.sample,bundle=fixture.bundle;
  const raw=Buffer.from(bundle.source.evidence[0].bytes_b64,'base64');
  const batchBytes=Buffer.from(bundle.source.batch_bytes_b64,'base64');
  const artifacts=new Map([
   ['artifact:raw-1',{value:raw,refs:[]}],
   [calibrationId,{value:{schema:'fixture.calibration-declaration.v1',scope:'Declared reference only.'},refs:[]}],
   [modelId,{value:{schema:'wls.bench-model-declaration.v1',modelRef:modelId,declaration:{model:'constant-velocity',scope:'Authored model declaration.'}},refs:[]}],
   ['batch:1',{value:batchBytes,refs:['artifact:raw-1',calibrationId]}],
   ['observation:batch-1',{value:batchBytes,refs:['artifact:raw-1',calibrationId]}],
   ['fixture:result',{value:sample.result,refs:['observation:batch-1',modelId,calibrationId]}],
   ['fixture:reference',{value:{schema:'wls.bench-reference.v1',components:sample.truth_components,frame:sample.result.covariance.frame,basis:'declared-reference'},refs:[]}],
   ['fixture:innovation',{value:{schema:'wls.bench-innovation.v1',values:sample.innovation,covariance:sample.innovation_covariance},refs:['observation:batch-1',calibrationId]}],
   ['fixture:sample',{value:{schema:'wls.bench-sample.v1',resultRef:'fixture:result',referenceRef:'fixture:reference',innovationRef:'fixture:innovation'},refs:['fixture:result','fixture:reference','fixture:innovation']}],
   ['fixture:sample-no-reference',{value:{schema:'wls.bench-sample.v1',resultRef:'fixture:result',referenceRef:null,innovationRef:null},refs:['fixture:result']}],
   ['fixture:bundle',{value:Buffer.from(fixture.bundleBytesB64,'base64'),refs:['artifact:raw-1','batch:1',calibrationId,modelId]}],
  ]);
  const wrong=structuredClone(bundle);
  wrong.source.evidence[0].bytes_b64=Buffer.from('substitution').toString('base64');
  artifacts.set('fixture:substituted-bundle',{value:wrong,refs:['artifact:raw-1','batch:1',calibrationId,modelId]});
  const malformed=structuredClone(bundle);
  malformed.configuration.prior=[999];
  artifacts.set('fixture:malformed-bundle',{value:malformed,refs:['artifact:raw-1','batch:1',calibrationId,modelId]});
  const unknown=structuredClone(sample.result);
  unknown.covariance={...unknown.covariance,status:'unknown',matrix:null,method:'Not established'};
  artifacts.set('fixture:unknown-result',{value:unknown,refs:['observation:batch-1',modelId,calibrationId]});
  artifacts.set('fixture:unknown-sample',{value:{...artifacts.get('fixture:sample').value,resultRef:'fixture:unknown-result',innovationRef:null},
   refs:['fixture:unknown-result','fixture:reference']});
  const requests=new Map([
   ['fixture:evaluate',{operation:'bench.evaluate.v1',bindings:{model:modelId,samples:['fixture:sample']},refs:[modelId,'fixture:sample']}],
   ['fixture:no-reference',{operation:'bench.evaluate.v1',bindings:{model:modelId,samples:['fixture:sample-no-reference']},refs:[modelId,'fixture:sample-no-reference']}],
   ['fixture:unknown',{operation:'bench.evaluate.v1',bindings:{model:modelId,samples:['fixture:unknown-sample']},refs:[modelId,'fixture:unknown-sample']}],
   ['fixture:verify',{operation:'bench.verify-replay.v1',bindings:{bundle:'fixture:bundle'},refs:['fixture:bundle']}],
   ['fixture:substitute',{operation:'bench.verify-replay.v1',bindings:{bundle:'fixture:substituted-bundle'},refs:['fixture:substituted-bundle']}],
   ['fixture:malformed',{operation:'bench.verify-replay.v1',bindings:{bundle:'fixture:malformed-bundle'},refs:['fixture:malformed-bundle']}],
  ]);
  ledger=await openLedger(temp+'/ledger');
  const binding={qualificationRef:'fixture:bench-rights',sourceId:'fixture:bench-source'};
  const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),
   metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
  await doc('fixture:bench-terms','wls:source-terms',{scope:conditions[0]});
  const gate={state:'allowed',reviewedTermsRef:'fixture:bench-terms',reviewer:authority,rightsVersion:'fixture:1',
   reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  await doc(binding.qualificationRef,'wls:rights-qualification',{sourceId:binding.sourceId,
   recordRefs:[...artifacts.keys(),...requests.keys()],allowedProducts:['materials'],allowedPurposes:[purpose],
   gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
  for(const [id,{value,refs}] of artifacts)await doc(id,'wls:scientific-artifact',value,{purpose,accessBinding:binding,inputRefs:refs});
  for(const [id,{operation,bindings,refs}] of requests)await doc(id,'wls:scientific-input',
   {schema:'wls.retained-bench-request.v1',operation,purpose,cutoff:at,bindings},{purpose,accessBinding:binding,inputRefs:refs});
  const authorizeOwner=async context=>({validUntil:denyAdmission&&context.phase==='admission'||denyDelivery&&context.phase==='delivery'?0:Date.now()+60000});
  const args=inputRef=>({inputRef,product:'materials',cutoff:at,purpose,authority,conditions,authorizeOwner});
  await assert.rejects(executeBenchRetained(ledger,{...args('fixture:evaluate'),authorizeOwner:undefined}),/OWNER_OPTIONS/);
  const evaluated=await executeBenchRetained(ledger,args('fixture:evaluate'));
  assert.equal(evaluated.status,'completed');
  const metrics=evaluated.occurrence.result.data.nativeOutput;
  assert.deepEqual(metrics.bias,[2,.5]);assert.deepEqual(metrics.rmse,[2,.5]);
  assert.equal(metrics.nees.length,1);assert.equal(metrics.nis.length,1);
  assert.ok(Math.abs(metrics.nees[0]-1.25)<1e-12);assert.ok(Math.abs(metrics.nis[0]-1.25)<1e-12);
  assert.deepEqual(JSON.parse(jsonWire(evaluated.occurrence.execution.parameters.payload.samples[0].result)),sample.result);
  assert.deepEqual(JSON.parse(jsonWire(evaluated.occurrence.execution.parameters.payload.samples[0].innovation_covariance)),sample.innovation_covariance);
  assert.equal(metrics.claim_scope,'declared-reference-numerical-evaluation-only');assert.equal(metrics.outcome,undefined);
  const originalBytes=(await ledger.read(evaluated.id)).bytes;
  const originalCount=(await ledger.list()).length,executed=calls.filter(x=>x==='analyze').length;
  await ledger.close();ledger=await openLedger(temp+'/ledger');
  const reopened=await reopenBenchRetained(ledger,{...args('fixture:evaluate'),resultRef:evaluated.id});
  assert.deepEqual(reopened.occurrence,evaluated.occurrence);assert.equal((await ledger.list()).length,originalCount);
  assert.equal(calls.filter(x=>x==='analyze').length,executed);assert.ok((await ledger.read(evaluated.id)).bytes.equals(originalBytes));
  const altered=(id,mutate)=>({list:(...a)=>ledger.list(...a),read:async ref=>{
   const original=await ledger.read(ref);if(ref!==id)return original;
   const item={row:structuredClone(original.row),bytes:Buffer.from(original.bytes)};
   mutate(item);return item;
  }});
  const withoutDispatch=calls.length;
  await assert.rejects(executeBenchRetained(ledger,{...args('fixture:evaluate'),cutoff:'2020-01-01T00:00:00Z'}),/AFTER_CUTOFF/);
  await assert.rejects(executeBenchRetained(ledger,{...args('fixture:evaluate'),purpose:'another-purpose'}),/BENCH_REQUEST/);
  await assert.rejects(executeBenchRetained(ledger,{...args('fixture:evaluate'),product:'corridor'}),/HISTORICAL_RIGHTS/);
  await assert.rejects(executeBenchRetained(altered('fixture:result',r=>{
   r.row.data.candidate.assertion.metadata.inputRefs=['observation:batch-1',modelId];
  }),args('fixture:evaluate')),/DEPENDENCY_BINDING/);
  await assert.rejects(executeBenchRetained(altered('observation:batch-1',r=>{
   r.row.data.candidate.assertion.metadata.inputRefs=[calibrationId];
  }),args('fixture:evaluate')),/DEPENDENCY_BINDING/);
  await assert.rejects(executeBenchRetained(altered('fixture:result',r=>{
   r.bytes=Buffer.from('changed retained source');
  }),args('fixture:evaluate')),/ORIGINAL_DOCUMENT/);
  await assert.rejects(executeBenchRetained(altered(modelId,r=>{
   r.row.data.candidate.knownAt='2026-10-20T00:00:00Z';
  }),args('fixture:evaluate')),/AFTER_CUTOFF/);
  await assert.rejects(executeBenchRetained(altered(binding.qualificationRef,r=>{
   const value=JSON.parse(r.bytes);value.allowedPurposes=['another-purpose'];r.bytes=Buffer.from(jsonWire(value));
   r.row.data.candidate.provenance.artifactDigest=sha(r.bytes);
  }),args('fixture:evaluate')),/RIGHTS_SCOPE/);
  const earlyCancel=new AbortController();earlyCancel.abort();
  await assert.rejects(executeBenchRetained(ledger,{...args('fixture:evaluate'),signal:earlyCancel.signal}),/CANCELLED/);
  assert.equal(calls.length,withoutDispatch);
  await assert.rejects(reopenBenchRetained(ledger,{...args('fixture:verify'),resultRef:evaluated.id}),/REOPEN_SCOPE/);
  await assert.rejects(reopenBenchRetained(altered(evaluated.id,r=>{
   const value=JSON.parse(r.bytes);value.execution.parameters.payload.model_ref='model:forged';
   r.bytes=Buffer.from(jsonWire(value));r.row.data.candidate.provenance.artifactDigest=sha(r.bytes);
  }),{...args('fixture:evaluate'),resultRef:evaluated.id}));
  assert.equal(calls.filter(x=>x==='analyze').length,executed,'Corrupt reopen cannot dispatch a worker');
  const absent=(await executeBenchRetained(ledger,args('fixture:no-reference'))).occurrence.result.data.nativeOutput;
  assert.equal(absent.bias,null);assert.equal(absent.rmse,null);assert.deepEqual(absent.nees,[]);assert.deepEqual(absent.nis,[]);
  const uncertain=(await executeBenchRetained(ledger,args('fixture:unknown'))).occurrence.result.data.nativeOutput;
  assert.deepEqual(uncertain.nees,[]);assert.ok(uncertain.unavailable.some(x=>x.metric==='NEES'));
  const verified=await executeBenchRetained(ledger,args('fixture:verify'));
  assert.equal(verified.status,'completed',JSON.stringify(verified.occurrence.execution.refusal));
  const receipt=verified.occurrence.result.data.nativeOutput;
  assert.equal(receipt.outcome,'indeterminate');assert.equal(receipt.independent,false);
  assert.equal(receipt.subject_ref,bundle.bundle_digest);assert.match(receipt.verification_id,/^sha256:[0-9a-f]{64}$/);
  assert.equal(receipt.checks.find(c=>c.name==='retained-content-and-exchange-binding').outcome,'passed');
  assert.equal(receipt.checks.find(c=>c.name==='numerical-replay').outcome,'indeterminate');
  const replayBytes=(await ledger.read(verified.id)).bytes;
  assert.match(replayBytes.toString(),/"value":2\.0/,'Native Python numeric representation survives retention');
  assert.deepEqual((await reopenBenchRetained(ledger,{...args('fixture:verify'),resultRef:verified.id})).occurrence,verified.occurrence);
  assert.ok((await ledger.read(verified.id)).bytes.equals(replayBytes));
  const repeat=await executeBenchRetained(ledger,args('fixture:verify'));
  assert.notEqual(repeat.id,verified.id);assert.notEqual(repeat.occurrence.result.result_id,verified.occurrence.result.result_id);
  assert.equal(repeat.occurrence.result.data.nativeOutput.verification_id,receipt.verification_id,'Preserve native deterministic verification identity');
  const before=calls.length;
  await assert.rejects(executeBenchRetained(ledger,args('fixture:substitute')),/BUNDLE_ORIGINAL_BYTES/);
  assert.equal(calls.length,before);
  const refused=await executeBenchRetained(ledger,args('fixture:malformed'));
  assert.equal(refused.status,'refused');assert.equal(refused.occurrence.result,null);
  assert.equal((await reopenBenchRetained(ledger,{...args('fixture:malformed'),resultRef:refused.id})).occurrence.result,null);
  const cancellation=new AbortController();abortNext=cancellation;
  const cancelled=await executeBenchRetained(ledger,{...args('fixture:evaluate'),signal:cancellation.signal});
  assert.equal(cancelled.disposition,'cancelled');assert.equal(cancelled.occurrence.result,null);
  assert.equal((await reopenBenchRetained(ledger,{...args('fixture:evaluate'),resultRef:cancelled.id})).disposition,'cancelled');
  denyAdmission=true;const beforeDenied=(await ledger.list()).length;
  await assert.rejects(executeBenchRetained(ledger,args('fixture:evaluate')),/expired|unavailable/);
  assert.equal((await ledger.list()).length,beforeDenied,'Lost owner permission cannot admit the completed result');
  denyAdmission=false;
  denyDelivery=true;const beforeDelivery=(await ledger.list()).length;
  await assert.rejects(executeBenchRetained(ledger,args('fixture:evaluate')),/expired|unavailable/);
  assert.equal((await ledger.list()).length,beforeDelivery+1,'Delivery refusal preserves already admitted native bytes');
  denyDelivery=false;
  const scientific=await exerciseScientificReads(ledger,{
   entries:[evaluated,verified,refused,cancelled],cutoff:at,purpose,authority,conditions,calls,
  });
  await doc('fixture:bench-revoke','wls:rights-revocation',{qualificationRef:binding.qualificationRef},{},new Date().toISOString());
  const beforeRevoked=calls.length;
  await assert.rejects(executeBenchRetained(ledger,args('fixture:evaluate')),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  await assert.rejects(reopenBenchRetained(ledger,{...args('fixture:evaluate'),resultRef:evaluated.id}),/CURRENT_ACCESS|SOURCE_RIGHTS/);
  assert.equal(calls.length,beforeRevoked);
  await assert.rejects(scientific.reader.authorizeDelivery(scientific.value));
  await assert.rejects(scientific.reader.scientificContext({...scientific.scope,ref:evaluated.id}));
  assert.ok(calls.slice(beforeRevoked).every(action=>action==='normalize'));
  assert.ok((await ledger.read(evaluated.id)).bytes.equals(originalBytes));
 }finally{
  await ledger?.close();childProcess.spawn=originalSpawn;syncBuiltinESMExports();await rm(temp,{recursive:true,force:true});
 }
});

test('Bench capacity is bounded before owner callbacks and is released on cancellation',async()=>{
 const abort=new AbortController();
 const args={inputRef:'fixture:input',product:'materials',cutoff:at,purpose,authority,conditions,
  signal:abort.signal,authorizeOwner:()=>new Promise(()=>{})};
 const first=executeBenchRetained(null,args),second=executeBenchRetained(null,args);
 const outcomes=Promise.allSettled([first,second]);
 await assert.rejects(executeBenchRetained(null,args),/BENCH_CAPACITY/);
 abort.abort();
 const refused=await outcomes;
 assert.ok(refused.every(r=>r.status==='rejected'&&/BENCH_CANCELLED/.test(r.reason.message)));
 await assert.rejects(executeBenchRetained(null,{...args,signal:undefined,
  authorizeOwner:()=>({validUntil:0})}),/expired|unavailable/);
});
