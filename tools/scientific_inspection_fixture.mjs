/** Authored numerical/permission declarations for UI qualification, never production inputs. */
import {readFile} from 'node:fs/promises';
import childProcess,{execFile} from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {sha} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {executeAffineRetained} from '../services/pipeline/affine.mjs';
import {executeBenchRetained} from '../services/pipeline/bench.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';

export async function scientificInspectionFixture(ledger){
 const root=resolve(import.meta.dirname,'..'),product='corridor',at='2026-10-19T00:00:00Z';
 const purpose='fixture:scientific-interface',authority='fixture:scientific-interface-owner';
 const conditions=['Authored numerical and permission declarations for interface tests. No physical truth, production authorization or genuine source-rights qualification.'];
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{
  id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,
  publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED',
 });
 const py=async name=>JSON.parse((await promisify(execFile)(root+'/.venv/bin/python',
  [root+'/tests/support/'+name+'_fixture.py'],{cwd:root,timeout:10000,maxBuffer:131072})).stdout);
 const affine=await py('affine'),bench=await py('bench'),artifacts=new Map(),requests=new Map();
 const artifact=(id,value,refs=[])=>artifacts.set(id,{value,refs});
 artifact('fixture:affine-observation',Buffer.from('Authored mass observations, not physical measurements.'));
 artifact('fixture:affine-constraint-evidence',Buffer.from('Authored closed-mass constraint, not independently verified.'));
 for(const name of ['accepted','held','unknown','malformed']){
  const value=affine.cases[name],native=JSON.parse(value.nativeJson),prefix='fixture:ui-affine:'+name+':';
  const bindings={request:prefix+'request',state:prefix+'state',constraint:prefix+'constraint',policy:prefix+'policy',sourceResult:null};
  artifact(bindings.state,{schema:'wls.affine-state.v1',...Object.fromEntries(
   ['state_id','estimate','covariance','state_labels','state_units','frame_ref','crosscov_policy'].map(k=>[k,native[k]])),
   evidence_refs:['fixture:affine-observation']},['fixture:affine-observation']);
  artifact(bindings.constraint,{schema:'wls.affine-constraint.v1',constraints:native.constraints,
   evidence_refs:['fixture:affine-constraint-evidence']},['fixture:affine-constraint-evidence']);
  artifact(bindings.policy,{schema:'wls.affine-hold-policy.v1',max_normalized_residual:native.max_normalized_residual,
   rationale:'Authored mathematical example.'});
  artifact(bindings.request,Buffer.from(value.nativeJson),[bindings.state,bindings.constraint,bindings.policy,...native.evidence_refs]);
  requests.set(prefix+'input',{profile:'affine',operation:'cbsr.affine-exact.v1',bindings,
   refs:[bindings.request,bindings.state,bindings.constraint,bindings.policy]});
 }
 const sample=bench.sample,bundle=bench.bundle,modelId='model:constant-velocity-v1',calibrationId='calibration:receiver-7';
 artifact('artifact:raw-1',Buffer.from(bundle.source.evidence[0].bytes_b64,'base64'));
 artifact(calibrationId,{schema:'fixture.calibration-declaration.v1',scope:'Declared reference only.'});
 artifact(modelId,{schema:'wls.bench-model-declaration.v1',modelRef:modelId,declaration:{model:'constant-velocity',scope:'Authored declaration.'}});
 const batch=Buffer.from(bundle.source.batch_bytes_b64,'base64');
 artifact('batch:1',batch,['artifact:raw-1',calibrationId]);
 artifact('observation:batch-1',batch,['artifact:raw-1',calibrationId]);
 artifact('fixture:ui-bench:result',sample.result,['observation:batch-1',modelId,calibrationId]);
 artifact('fixture:ui-bench:reference',{schema:'wls.bench-reference.v1',components:sample.truth_components,frame:sample.result.covariance.frame,basis:'declared-reference'});
 artifact('fixture:ui-bench:innovation',{schema:'wls.bench-innovation.v1',values:sample.innovation,covariance:sample.innovation_covariance},['observation:batch-1',calibrationId]);
 for(const [name,referenceRef,innovationRef] of [['evaluate','fixture:ui-bench:reference','fixture:ui-bench:innovation'],['unavailable',null,null]]){
  const sampleId='fixture:ui-bench:sample:'+name;
  artifact(sampleId,{schema:'wls.bench-sample.v1',resultRef:'fixture:ui-bench:result',referenceRef,innovationRef},
   ['fixture:ui-bench:result',referenceRef,innovationRef].filter(Boolean));
  requests.set('fixture:ui-bench:'+name,{profile:'bench',operation:'bench.evaluate.v1',bindings:{model:modelId,samples:[sampleId]},refs:[modelId,sampleId]});
 }
 artifact('fixture:ui-bench:bundle',Buffer.from(bench.bundleBytesB64,'base64'),['artifact:raw-1','batch:1',calibrationId,modelId]);
 requests.set('fixture:ui-bench:replay',{profile:'bench',operation:'bench.verify-replay.v1',
  bindings:{bundle:'fixture:ui-bench:bundle'},refs:['fixture:ui-bench:bundle']});
 await doc('fixture:ui-science:terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:'fixture:ui-science:terms',reviewer:authority,rightsVersion:'fixture:1',
  reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 const binding={qualificationRef:'fixture:ui-science:rights',sourceId:'fixture:ui-science'};
 await doc(binding.qualificationRef,'wls:rights-qualification',{sourceId:binding.sourceId,
  recordRefs:[...artifacts.keys(),...requests.keys()],allowedProducts:[product],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
 for(const[id,{value,refs}]of artifacts)await doc(id,'wls:scientific-artifact',value,{purpose,accessBinding:binding,inputRefs:refs});
 for(const[id,{profile,operation,bindings,refs}]of requests)await doc(id,'wls:scientific-input',
  {schema:'wls.retained-'+profile+'-request.v1',operation,purpose,cutoff:at,bindings},{purpose,accessBinding:binding,inputRefs:refs});
 const owner=inputRef=>({inputRef,product,cutoff:at,purpose,authority,conditions,
  authorizeOwner:async()=>({validUntil:Date.now()+60000})});
 const entries={};
 for(const name of ['accepted','held','unknown','malformed'])entries[name]=await executeAffineRetained(ledger,owner('fixture:ui-affine:'+name+':input'));
 const cancel=new AbortController(),spawn=childProcess.spawn;
 try{
  childProcess.spawn=function(...args){
   const child=Reflect.apply(spawn,this,args);
   if(args[1]?.includes('wls.pipeline_worker'))child.stderr.on('data',b=>{
    if(b.toString().includes('WLS_PIPELINE_READY'))cancel.abort();
   });
   return child;
  };syncBuiltinESMExports();
  entries.cancelled=await executeAffineRetained(ledger,{...owner('fixture:ui-affine:accepted:input'),signal:cancel.signal});
 }finally{childProcess.spawn=spawn;syncBuiltinESMExports();}
 for(const name of ['evaluate','unavailable','replay'])entries[name]=await executeBenchRetained(ledger,owner('fixture:ui-bench:'+name));
 if(entries.accepted.scientificStatus!=='accepted'||entries.held.scientificStatus!=='held'
  ||entries.unknown.scientificStatus!=='refused'||entries.malformed.disposition!=='failed'
  ||entries.cancelled.disposition!=='cancelled'||['evaluate','unavailable','replay'].some(n=>entries[n].status!=='completed'))
  throw Error('SCIENTIFIC_INTERFACE_FIXTURE_OUTCOME');
 // A separate product source proves scientific permission can be lost while
 // the underlying investigation's own source remains permitted.
 const raw=await readFile(root+'/fixtures/recorded-source/eccc-water.json');
 const capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:at,artifactDigest:sha(raw)};
 await doc('fixture:ui-product:raw','wls:collector-document',raw,{capture});
 await doc('fixture:ui-product:terms','wls:source-terms',{scope:conditions[0]});
 const productGate={...gate,reviewedTermsRef:'fixture:ui-product:terms'};
 await doc('fixture:ui-product:rights','wls:rights-qualification',{sourceId:'eccc-water',
  recordRefs:['fixture:ui-product:raw'],allowedProducts:[product],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,productGate]))});
 await doc('fixture:ui-product:rows','wls:normalized-source-rows',await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')}),
  {rawRecordRef:'fixture:ui-product:raw',qualificationRecordRef:'fixture:ui-product:rights',sourceId:'eccc-water'});
 const inputRefs=['fixture:ui-product:rows'];
 const result=await analyzeRetained(ledger,{inputRefs,product,operation:'wls.corridor-evidence.v1',
  parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,purpose,authority,conditions});
 if(result.status!=='completed')throw Error('SCIENTIFIC_INTERFACE_PRODUCT_FIXTURE');
 const projectionRef='fixture:ui-product:projection';
 await retainProjection(ledger,{id:projectionRef,occurrenceRef:result.id,inputRefs,product,inputCutoff:at,authority,conditions});
 const scope={product,projectionRef,cutoff:new Date().toISOString(),inputCutoff:at};
 const reader=recordedReader(ledger,{projectionRefs:{[product]:projectionRef},purpose,
  scientificPins:[{product,projectionRef,purpose,inputCutoff:at,occurrenceRefs:Object.values(entries).map(e=>e.id)}]});
 const revoke=()=>doc('fixture:ui-science:revoked','wls:rights-revocation',{qualificationRef:binding.qualificationRef},{},new Date().toISOString());
 return {reader,scope,entries,revoke};
}
