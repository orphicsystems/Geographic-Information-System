/** Fixed owner-only Bench calls over independently retained declared evidence.
 * No replay executor, source-truth authority, browser route or alternate journal.
 */
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {boundedRead} from './read-budget.mjs';
import {parseTime} from '../query-api/query.mjs';

const fail=code=>{throw Error('BENCH_'+code);};
const fields=(v,required,optional=[])=>v&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v))
 &&required.every(k=>Object.hasOwn(v,k))
 &&Reflect.ownKeys(v).every(k=>typeof k==='string'&&(required.includes(k)||optional.includes(k))
  &&'value'in Object.getOwnPropertyDescriptor(v,k));
const clone=v=>parseStrict(jsonWire(v));
const document=item=>{
 const text=item.bytes.toString('utf8');
 if(!Buffer.from(text,'utf8').equals(item.bytes))fail('DOCUMENT_UTF8');
 return parseStrict(text);
};
const operations=['bench.evaluate.v1','bench.verify-replay.v1'];
const actions=['access','retention','transformation','internal-display'];
let active=0;

function options(value,reopen,readRole=false){
 if(!fields(value,['inputRef','product','cutoff','purpose',
  ...(readRole?['authorizeRead','viewCutoff']:['authority','conditions','authorizeOwner']),
  ...(reopen?['resultRef']:[])],['signal'])
  ||!refs([value.inputRef],1)||reopen&&!refs([value.resultRef],1)
  ||!['materials','corridor','procurement'].includes(value.product)
  ||typeof value.purpose!=='string'||!value.purpose.trim()||value.purpose.length>256
  ||typeof value[readRole?'authorizeRead':'authorizeOwner']!=='function'||value.signal!==undefined&&!(value.signal instanceof AbortSignal)
  ||parseTime(value.cutoff)>Date.now())fail('OWNER_OPTIONS');
 if(readRole){
  if(parseTime(value.viewCutoff)<parseTime(value.cutoff)||parseTime(value.viewCutoff)>Date.now())fail('READ_CUTOFF');
  return {...value};
 }
 requireExecutionAuthor(value.authority,value.conditions);
 return {...value,conditions:clone(value.conditions)};
}
async function ownerPermit(fixed,phase,signal){
 if(signal?.aborted)fail('CANCELLED');
 let timer,abort;
 const interrupted=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('BENCH_OWNER_TIMEOUT')),5000);
  abort=()=>reject(Error('BENCH_CANCELLED'));signal?.addEventListener('abort',abort,{once:true});
 });
 const context=Object.freeze({phase,inputRef:fixed.inputRef,product:fixed.product,
  cutoff:fixed.cutoff,purpose:fixed.purpose,...(fixed.authorizeRead
   ?{resultRef:fixed.resultRef,viewCutoff:fixed.viewCutoff}
   :{authority:fixed.authority,conditions:Object.freeze([...fixed.conditions])})});
 try{return deliveryPermit(await Promise.race([Promise.resolve().then(()=>(fixed.authorizeRead??fixed.authorizeOwner)(context)),interrupted]));}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

async function prepare(ledger,fixed){
 const budget=boundedRead(ledger,{signal:fixed.signal,deadline:performance.now()+5000});
 const seen=new Set();let bytes=0;
 const limited={...budget.ledger,async read(id){
  const item=await budget.ledger.read(id),c=item?.row?.data?.candidate,r=item?.row?.data?.ruling;
  if(!Buffer.isBuffer(item?.bytes)||item.bytes.length>131072||item.row.recordId!==id||c?.recordId!==id
   ||c.rightsDecision!=='PERMITTED'||!['ADMITTED','ADMITTED_WITH_CONDITIONS'].includes(r?.outcome)
   ||c.provenance.artifactDigest!==sha(item.bytes))fail('ORIGINAL_DOCUMENT');
  if(!seen.has(id)){seen.add(id);bytes+=item.bytes.length;if(seen.size>64||bytes>262144)fail('CLOSURE_BUDGET');}
  if(parseTime(c.provenance.capturedAt)>Math.min(parseTime(c.knownAt),parseTime(r.ruledAt)))fail('DOCUMENT_CLOCK');
  return item;
 }};
 const closure=await recordClosure(limited,[fixed.inputRef],fixed.cutoff);
 const root=closure.records.get(fixed.inputRef);
 if(root.row.predicate!=='wls:scientific-input')fail('INPUT_KIND');
 const request=document(root);
 if(!fields(request,['schema','operation','purpose','cutoff','bindings'])
  ||request.schema!=='wls.retained-bench-request.v1'||!operations.includes(request.operation)
  ||request.purpose!==fixed.purpose||request.cutoff!==fixed.cutoff)fail('REQUEST');
 const decode=id=>{
  const item=closure.records.get(id);
  if(!item||item.row.predicate!=='wls:scientific-artifact')fail('ARTIFACT_BINDING');
  return document(item);
 };
 const exactInputs=(id,expected)=>{
  const inputs=closure.records.get(id)?.row.data.candidate.assertion.metadata.inputRefs;
  const unique=[...new Set(expected)];
  if(!Array.isArray(inputs)||inputs.length!==unique.length||new Set(inputs).size!==inputs.length
   ||unique.length&&!refs(unique,64)||digest([...inputs].sort())!==digest(unique.sort()))fail('DEPENDENCY_BINDING');
  for(const ref of unique)if(closure.records.get(ref)?.row.predicate!=='wls:scientific-artifact')fail('DEPENDENCY_KIND');
 };
 const nativeInputs=(id,value)=>{
  if(value?.schema==='notation.instrument.result-artifact.v1')
   exactInputs(id,[...value.input_refs,...value.model_refs,...value.calibration_refs,
    ...value.covariance.source_refs,...value.covariance.calibration_refs]);
  if(value?.schema==='notation.instrument.observation-batch.v1')
   exactInputs(id,[...value.source_artifact_refs,...value.calibration_refs,
    ...value.covariance.source_refs,...value.covariance.calibration_refs]);
 };
 for(const [id,item] of closure.records){
  const m=item.row.data.candidate.assertion.metadata;
  if(['wls:rights-qualification','wls:source-terms'].includes(item.row.predicate))continue;
  if(!['wls:scientific-input','wls:scientific-artifact'].includes(item.row.predicate)||m.purpose!==fixed.purpose)fail('DEPENDENCY_SCOPE');
  const binding=m.accessBinding,q=closure.records.get(binding?.qualificationRef);
  if(q?.row.predicate!=='wls:rights-qualification')fail('RIGHTS_BINDING');
  const permission=document(q);
  if(!permission.recordRefs?.includes(id)||!permission.allowedPurposes?.includes(fixed.purpose))fail('RIGHTS_SCOPE');
  for(const action of actions)if(!eligible(permission,binding.sourceId,fixed.product,action,parseTime(fixed.cutoff)))fail('HISTORICAL_RIGHTS');
  if(item.row.predicate==='wls:scientific-artifact'){
   // Evidence may be binary. Where a dependency is a native exchange JSON
   // artifact, its own declared sources/model/calibration cannot be dropped.
   let value;try{value=document(item);}catch{}
   if(value)nativeInputs(id,value);
  }
 }
 let payload,bundleJson;
 if(request.operation==='bench.evaluate.v1'){
  const b=request.bindings;
  if(!fields(b,['model','samples'])||!refs(b.samples,16)||typeof b.model!=='string')fail('EVALUATION_BINDINGS');
  exactInputs(fixed.inputRef,[b.model,...b.samples]);
  const model=decode(b.model);
  if(!fields(model,['schema','modelRef','declaration'])||model.schema!=='wls.bench-model-declaration.v1'
   ||model.modelRef!==b.model||!model.declaration||typeof model.declaration!=='object'||Array.isArray(model.declaration)
   ||!Object.keys(model.declaration).length)fail('MODEL_DECLARATION');
  const samples=b.samples.map(id=>{
   const sample=decode(id);
   if(!fields(sample,['schema','resultRef','referenceRef','innovationRef'])||sample.schema!=='wls.bench-sample.v1')fail('SAMPLE');
   exactInputs(id,[sample.resultRef,...[sample.referenceRef,sample.innovationRef].filter(x=>x!==null)]);
   const result=decode(sample.resultRef);
   if(result?.schema!=='notation.instrument.result-artifact.v1'||!result.model_refs?.includes(b.model))fail('RESULT_MODEL');
   nativeInputs(sample.resultRef,result);
   const value={result};
   if(sample.referenceRef!==null){
    const reference=decode(sample.referenceRef);
    if(!fields(reference,['schema','components','frame','basis'])||reference.schema!=='wls.bench-reference.v1'
     ||reference.basis!=='declared-reference')fail('DECLARED_REFERENCE');
    value.truth_components=reference.components;value.truth_frame=reference.frame;
   }
   if(sample.innovationRef!==null){
    const innovation=decode(sample.innovationRef);
    if(!fields(innovation,['schema','values','covariance'])||innovation.schema!=='wls.bench-innovation.v1')fail('INNOVATION');
    exactInputs(sample.innovationRef,[...innovation.covariance.source_refs,...innovation.covariance.calibration_refs]);
    value.innovation=innovation.values;value.innovation_covariance=innovation.covariance;
   }
   return value;
  });
  payload={samples,model_ref:b.model};
 }else{
  const b=request.bindings;
  if(!fields(b,['bundle'])||!refs([b.bundle],1))fail('REPLAY_BINDINGS');
  exactInputs(fixed.inputRef,[b.bundle]);
  const bundle=decode(b.bundle),evidence=bundle?.source?.evidence;
  // Python's native bundle identity distinguishes 2 from 2.0. Carry original
  // JSON text through the JS transport; never reserialize its parsed numbers.
  bundleJson=closure.records.get(b.bundle).bytes.toString('utf8');
  if(!Array.isArray(evidence)||!evidence.length||evidence.length>32)fail('BUNDLE_EVIDENCE');
  const required=[];
  for(const item of evidence){
   if(!fields(item,['artifact_ref','sha256','bytes_b64'])||typeof item.bytes_b64!=='string'
    ||item.bytes_b64.length>174764)fail('BUNDLE_EVIDENCE');
   const original=closure.records.get(item.artifact_ref);
   if(original?.row.predicate!=='wls:scientific-artifact')fail('BUNDLE_EVIDENCE');
   const raw=Buffer.from(item.bytes_b64,'base64');
   if(raw.toString('base64')!==item.bytes_b64||sha(raw)!==item.sha256||!raw.equals(original.bytes))fail('BUNDLE_ORIGINAL_BYTES');
   required.push(item.artifact_ref);
  }
  if(!refs(required,32))fail('BUNDLE_EVIDENCE');
  if(bundle.schema==='ciw.telemetry-session.v1'){
   const batch=bundle.source.batch,id=batch?.batch_id,original=closure.records.get(id);
   if(original?.row.predicate!=='wls:scientific-artifact'||typeof bundle.source.batch_bytes_b64!=='string')fail('BUNDLE_BATCH');
   const raw=Buffer.from(bundle.source.batch_bytes_b64,'base64');
   if(raw.toString('base64')!==bundle.source.batch_bytes_b64||!raw.equals(original.bytes)
    ||sha(raw)!==bundle.source.batch_sha256||digest(decode(id))!==digest(batch))fail('BUNDLE_BATCH');
   nativeInputs(id,batch);
   required.push(id);
  }
  // Declared calibration/model references still need their own retained
  // evidence and rights. This does not verify their physical adequacy.
  const pending=[bundle];
  while(pending.length){
   const value=pending.pop();
   if(value&&typeof value==='object'){
    if(['notation.instrument.result-artifact.v1','notation.instrument.observation-batch.v1'].includes(value.schema))
     required.push(...(value.model_refs??[]),...(value.calibration_refs??[]),...(value.covariance?.calibration_refs??[]));
    pending.push(...Object.values(value).filter(v=>v&&typeof v==='object'));
   }
  }
  exactInputs(b.bundle,required);
  // No replay_results or verifier selection is passed to the native call.
  // Subject receipts remain untrusted bundle content; replay stays indeterminate.
  payload={bundle};
 }
 const inputRefs=[fixed.inputRef,...[...closure.records].filter(([,r])=>r.row.predicate==='wls:scientific-artifact').map(([id])=>id).sort()];
 const transport={action:'analyze',operation:request.operation,inputRefs,
  payload:bundleJson===undefined?payload:{bundleJson}};
 if(Buffer.byteLength(jsonWire(transport))>131072)fail('TRANSPORT_BUDGET');
 const guard=await closureGuard(budget.ledger,closure,fixed.product,fixed.cutoff);
 // closureGuard requires access in addition to the shared retention,
 // transformation and display checks. Preserve that same policy on reopen.
 const permit=await assertGuard(budget.ledger,guard);budget.check();deliveryPermit(permit);
 return {request,payload,inputRefs,transport,guard};
}

async function fence(ledger,fixed,prepared,phase,signal){
 const owner=await ownerPermit(fixed,phase,signal);
 const {ledger:read}=boundedRead(ledger,{signal,deadline:performance.now()+5000});
 return deliveryPermit(owner,await assertGuard(read,prepared.guard));
}
function checkOccurrence(occurrence,prepared){
 if(occurrence.schema!=='wls.ncp-domain-occurrence.v1'
  ||occurrence.execution.operation_id!==prepared.request.operation
  ||digest(occurrence.execution.parameters.payload)!==digest(prepared.payload)
  ||digest(occurrence.recording.metadata.provenance.artifactRefs)!==digest(prepared.inputRefs))fail('OCCURRENCE_BINDING');
 const output=occurrence.result?.data.nativeOutput;
 if(output&&prepared.request.operation==='bench.verify-replay.v1'
  &&(output.independent!==false||output.outcome!=='indeterminate'
   ||output.checks?.find(x=>x.name==='numerical-replay')?.outcome!=='indeterminate'))fail('REPLAY_AUTHORITY');
}

export async function executeBenchRetained(ledger,args){
 const fixed=options(args,false);
 if(active>=2)fail('CAPACITY');active++;
 try{
  await ownerPermit(fixed,'preparation',fixed.signal);
  const prepared=await prepare(ledger,fixed);
  await fence(ledger,fixed,prepared,'dispatch',fixed.signal);
  const occurrence=await pipelineCall(prepared.transport,{signal:fixed.signal});
  checkOccurrence(occurrence,prepared);
  // Preserve an actual sealed cancelled/refused outcome after worker dispatch.
  // A late transport abort cannot rewrite the native outcome.
  await fence(ledger,fixed,prepared,'admission',undefined);
  const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
  const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),
   metadata:{inputRefs:[fixed.inputRef],product:fixed.product,purpose:fixed.purpose,cutoff:fixed.cutoff,
    operation:prepared.request.operation,nativeExecutionId:occurrence.execution.execution_id,
    nativeResultId:occurrence.result?.result_id??null,profile:'wls.retained-bench.v1'},
   publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority:fixed.authority,
   conditions:fixed.conditions,rightsDecision:'PERMITTED'});
  const permit=await fence(ledger,fixed,prepared,'delivery',undefined);
  return {...saved,status:occurrence.execution.status,disposition:occurrence.disposition,occurrence,authorization:deliveryPermit(permit)};
 }finally{active--;}
}

export async function reopenBenchRetained(ledger,args){
 return reopen(ledger,args,false);
}
/** Trusted read adapter seam. No execution-author identity or admission capability. */
export async function inspectBenchRetained(ledger,args){
 return reopen(ledger,args,true);
}
async function reopen(ledger,args,readRole){
 const fixed=options(args,true,readRole);
 if(active>=2)fail('CAPACITY');active++;
 try{
  await ownerPermit(fixed,'reopen',fixed.signal);
  const prepared=await prepare(ledger,fixed);
  const {ledger:read}=boundedRead(ledger,{signal:fixed.signal,deadline:performance.now()+5000});
  const retained=await read.read(fixed.resultRef),c=retained.row.data.candidate,m=c.assertion.metadata;
  if(!Buffer.isBuffer(retained.bytes)||retained.bytes.length>1048576
   ||retained.row.recordId!==fixed.resultRef||c.recordId!==fixed.resultRef
   ||c.rightsDecision!=='PERMITTED'||c.provenance.artifactDigest!==sha(retained.bytes)
   ||!['ADMITTED','ADMITTED_WITH_CONDITIONS'].includes(retained.row.data.ruling.outcome)
   ||Math.max(parseTime(c.knownAt),parseTime(retained.row.data.ruling.ruledAt))>(readRole?parseTime(fixed.viewCutoff):Date.now())
   ||parseTime(c.provenance.capturedAt)>Math.min(parseTime(c.knownAt),parseTime(retained.row.data.ruling.ruledAt))
   ||retained.row.predicate!=='wls:ncp-occurrence'||m.profile!=='wls.retained-bench.v1'
   ||digest(m.inputRefs)!==digest([fixed.inputRef])||m.product!==fixed.product||m.purpose!==fixed.purpose
   ||m.cutoff!==fixed.cutoff||m.operation!==prepared.request.operation)fail('REOPEN_SCOPE');
  await fence(ledger,fixed,prepared,'native-read',fixed.signal);
  const occurrence=await pipelineCall({action:'inspect-bench-occurrence'},{signal:fixed.signal,retainedOccurrence:retained.bytes});
  checkOccurrence(occurrence,prepared);
  if(fixed.resultRef!=='wls:ncp:'+occurrence.execution.execution_id
   ||m.nativeExecutionId!==occurrence.execution.execution_id||m.nativeResultId!==(occurrence.result?.result_id??null))fail('REOPEN_IDENTITY');
  const permit=await fence(ledger,fixed,prepared,'delivery',fixed.signal);
  return {id:fixed.resultRef,status:occurrence.execution.status,disposition:occurrence.disposition,occurrence,authorization:deliveryPermit(permit),
   ...(readRole?{sourceGuard:prepared.guard,artifactDigest:sha(retained.bytes)}:{})};
 }finally{active--;}
}
