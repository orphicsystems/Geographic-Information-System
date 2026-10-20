/** Fixed owner-only exact-affine reconciliation over retained declarations.
 * Native receipts remain numerical claims; no physical action or alternate journal.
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

const fail=code=>{throw Error('AFFINE_'+code);};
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
const operations=['cbsr.affine-exact.v1'];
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
  timer=setTimeout(()=>reject(Error('AFFINE_OWNER_TIMEOUT')),5000);
  abort=()=>reject(Error('AFFINE_CANCELLED'));signal?.addEventListener('abort',abort,{once:true});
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
  ||request.schema!=='wls.retained-affine-request.v1'||!operations.includes(request.operation)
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
 for(const [id,item] of closure.records){
  const m=item.row.data.candidate.assertion.metadata;
  if(['wls:rights-qualification','wls:source-terms'].includes(item.row.predicate))continue;
  if(!['wls:scientific-input','wls:scientific-artifact'].includes(item.row.predicate)||m.purpose!==fixed.purpose)fail('DEPENDENCY_SCOPE');
  const binding=m.accessBinding,q=closure.records.get(binding?.qualificationRef);
  if(q?.row.predicate!=='wls:rights-qualification')fail('RIGHTS_BINDING');
  const permission=document(q);
  if(!permission.recordRefs?.includes(id)||!permission.allowedPurposes?.includes(fixed.purpose))fail('RIGHTS_SCOPE');
  for(const action of actions)if(!eligible(permission,binding.sourceId,fixed.product,action,parseTime(fixed.cutoff)))fail('HISTORICAL_RIGHTS');

 }
 const b=request.bindings;
 if(!fields(b,['request','state','constraint','policy','sourceResult'])
  ||b.sourceResult!==null&&!refs([b.sourceResult],1)
  ||!refs([b.request,b.state,b.constraint,b.policy,...(b.sourceResult===null?[]:[b.sourceResult])],5))fail('BINDINGS');
 const sourceRefs=b.sourceResult===null?[]:[b.sourceResult];
 exactInputs(fixed.inputRef,[b.request,b.state,b.constraint,b.policy,...sourceRefs]);
 const payload=decode(b.request),state=decode(b.state),constraint=decode(b.constraint),policy=decode(b.policy);
 const stateFields=['state_id','estimate','covariance','state_labels','state_units','frame_ref','crosscov_policy'];
 if(!fields(payload,[...stateFields,'constraints','max_normalized_residual','evidence_refs','execution_id'],['source_result_id','source_result_digest'])
  ||!fields(state,['schema',...stateFields,'evidence_refs'])||state.schema!=='wls.affine-state.v1'
  ||!fields(constraint,['schema','constraints','evidence_refs'])||constraint.schema!=='wls.affine-constraint.v1'
  ||!fields(policy,['schema','max_normalized_residual','rationale'])||policy.schema!=='wls.affine-hold-policy.v1'
  ||typeof policy.rationale!=='string'||!policy.rationale.trim()||policy.rationale.length>4096
  ||!refs(state.evidence_refs,32)||!refs(constraint.evidence_refs,32)||!refs(payload.evidence_refs,32))fail('DECLARATIONS');
 for(const key of stateFields)if(digest(state[key])!==digest(payload[key]))fail('STATE_BINDING');
 if(digest(constraint.constraints)!==digest(payload.constraints)
  ||digest(policy.max_normalized_residual)!==digest(payload.max_normalized_residual))fail('CONSTRAINT_POLICY_BINDING');
 const evidence=[...new Set([...state.evidence_refs,...constraint.evidence_refs])];
 if(digest([...evidence].sort())!==digest([...payload.evidence_refs].sort()))fail('EVIDENCE_BINDING');
 exactInputs(b.state,[...state.evidence_refs,...sourceRefs]);
 exactInputs(b.constraint,constraint.evidence_refs);exactInputs(b.policy,[]);
 exactInputs(b.request,[b.state,b.constraint,b.policy,...evidence,...sourceRefs]);
 if(b.sourceResult===null){
  if(Object.hasOwn(payload,'source_result_id')||Object.hasOwn(payload,'source_result_digest'))fail('SOURCE_BINDING');
 }else{
  const source=decode(b.sourceResult),original=closure.records.get(b.sourceResult);
  if(typeof source.result_id!=='string'||payload.source_result_id!==source.result_id
   ||typeof payload.source_result_digest!=='string'
   ||!(/^(?:sha256:)?[0-9a-f]{64}$/).test(payload.source_result_digest)
   ||payload.source_result_digest.replace(/^sha256:/,'')!==sha(original.bytes).slice(7))fail('SOURCE_BINDING');
 }
 // Keep the original native request's numeric types and Unicode JSON identity.
 const requestJson=closure.records.get(b.request).bytes.toString('utf8');
 const inputRefs=[fixed.inputRef,...[...closure.records].filter(([,r])=>r.row.predicate==='wls:scientific-artifact').map(([id])=>id).sort()];
 const transport={action:'analyze',operation:request.operation,inputRefs,
  payload:{requestJson}};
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
 if(output&&(output.operation_id!=='cbsr.affine-exact.v1'
  ||!['accepted','held','refused'].includes(output.status)
  ||output.source_binding_verification!=='caller_assertion_only'
  ||digest(output.request)!==digest(prepared.payload)
  ||['physical_validity','fault_isolation','evidence_admission','stability'].some(k=>output.claims?.[k]!==false)))fail('NATIVE_CLAIM_SCOPE');
}

export async function executeAffineRetained(ledger,args){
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
    nativeResultId:occurrence.result?.result_id??null,nativeDeclaredExecutionId:prepared.payload.execution_id,
    nativeReceiptId:occurrence.result?.data.nativeOutput.result_id??null,nativeScientificStatus:occurrence.result?.data.nativeOutput.status??null,profile:'wls.retained-affine.v1'},
   publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority:fixed.authority,
   conditions:fixed.conditions,rightsDecision:'PERMITTED'});
  const permit=await fence(ledger,fixed,prepared,'delivery',undefined);
  return {...saved,status:occurrence.execution.status,disposition:occurrence.disposition,scientificStatus:occurrence.result?.data.nativeOutput.status??null,occurrence,authorization:deliveryPermit(permit)};
 }finally{active--;}
}

export async function reopenAffineRetained(ledger,args){
 return reopen(ledger,args,false);
}
/** Trusted read adapter seam. No execution-author identity or admission capability. */
export async function inspectAffineRetained(ledger,args){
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
   ||retained.row.predicate!=='wls:ncp-occurrence'||m.profile!=='wls.retained-affine.v1'
   ||digest(m.inputRefs)!==digest([fixed.inputRef])||m.product!==fixed.product||m.purpose!==fixed.purpose
   ||m.cutoff!==fixed.cutoff||m.operation!==prepared.request.operation)fail('REOPEN_SCOPE');
  await fence(ledger,fixed,prepared,'native-read',fixed.signal);
  const occurrence=await pipelineCall({action:'inspect-affine-occurrence'},{signal:fixed.signal,retainedOccurrence:retained.bytes});
  checkOccurrence(occurrence,prepared);
  if(fixed.resultRef!=='wls:ncp:'+occurrence.execution.execution_id
   ||m.nativeExecutionId!==occurrence.execution.execution_id||m.nativeResultId!==(occurrence.result?.result_id??null)
   ||m.nativeDeclaredExecutionId!==prepared.payload.execution_id
   ||m.nativeReceiptId!==(occurrence.result?.data.nativeOutput.result_id??null)
   ||m.nativeScientificStatus!==(occurrence.result?.data.nativeOutput.status??null))fail('REOPEN_IDENTITY');
  const permit=await fence(ledger,fixed,prepared,'delivery',fixed.signal);
  return {id:fixed.resultRef,status:occurrence.execution.status,disposition:occurrence.disposition,scientificStatus:occurrence.result?.data.nativeOutput.status??null,occurrence,authorization:deliveryPermit(permit),
   ...(readRole?{sourceGuard:prepared.guard,artifactDigest:sha(retained.bytes)}:{})};
 }finally{active--;}
}
