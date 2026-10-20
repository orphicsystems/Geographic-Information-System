/** Closed original-byte transport decoding and deterministic retention requests.
 * Strong native validation remains in the fixed Python owner/inspector.
 */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha,documentRequest} from '../../adapters/persistent-ledger.mjs';
import {parseTime} from '../query-api/query.mjs';
import {requireExecutionAuthor} from './runtime.mjs';
import {diagnosticProvider,validateDiagnosticReadback} from './native-worker-diagnostics.mjs';

const MAX=1048576;
const OPERATION='wls.geo.inspect-source.v1';
const NATIVE_COMMIT='861e29fa8f78e3f953991ca7f5f62790a3088df7';
const HASH=/^sha256:[0-9a-f]{64}$/;
const EXECUTION=/^execution-[0-9a-f]{32}$/;
const RESULT=/^result-[0-9a-f]{32}$/;
const SESSION=/^session-[0-9a-f]{32}$/;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,names)=>object(v)&&Reflect.ownKeys(v).length===names.length
 &&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const equal=(a,b)=>digest(a)===digest(b);
const clone=v=>parseStrict(jsonWire(v));
export const nativeAttemptFixedResources=Object.freeze({
 input_bytes:1048576,output_bytes:1048576,memory_bytes:1073741824,
 cpu_seconds:10,wall_seconds:15,
});

function document(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>MAX)
  throw Error('NATIVE_ATTEMPT_DOCUMENT_BOUND');
 return parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
}
function nativeInstantMicros(value){
 // Session.utc_now() keeps microseconds. The existing fixture cutoff parser
 // intentionally refuses them: preserve the original native clock and compare
 // exactly instead of rounding it into an earlier millisecond.
 if(typeof value!=='string')throw Error('NATIVE_ATTEMPT_NATIVE_CLOCK');
 const match=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d:\d\d)$/.exec(value);
 if(!match)throw Error('NATIVE_ATTEMPT_NATIVE_CLOCK');
 const wholeMillis=parseTime(match[1]+match[3]);
 return BigInt(wholeMillis)*1000n+BigInt((match[2]??'').padEnd(6,'0'));
}
function originalFile(value,{nativeArtifact=false}={}){
 const names=['sha256','sizeBytes','bytesBase64',...(nativeArtifact?['binding']:[])];
 if(!fields(value,names)||!HASH.test(value.sha256)
  ||!Number.isSafeInteger(value.sizeBytes)||value.sizeBytes<1||value.sizeBytes>MAX
  ||typeof value.bytesBase64!=='string'||value.bytesBase64.length>4*Math.ceil(MAX/3))
  throw Error('NATIVE_ATTEMPT_RAW_DESCRIPTOR');
 const bytes=Buffer.from(value.bytesBase64,'base64');
 if(bytes.toString('base64')!==value.bytesBase64
  ||bytes.length!==value.sizeBytes||sha(bytes)!==value.sha256)
  throw Error('NATIVE_ATTEMPT_RAW_BYTES');
 const valueDocument=document(bytes);
 if(nativeArtifact){
  const binding=value.binding;
  if(!fields(binding,['artifact_id','sha256','schema','size_bytes'])
   ||binding.artifact_id!=='a-'+value.sha256.slice(7)||binding.sha256!==value.sha256
   ||binding.size_bytes!==value.sizeBytes
   ||typeof binding.schema!=='string'||!binding.schema)
   throw Error('NATIVE_ATTEMPT_ARTIFACT_BINDING');
  const schema=valueDocument.schema??(
   Object.hasOwn(valueDocument,'workspace_version')?'workspace':'run.v1'
  );
  if(binding.schema!==schema)throw Error('NATIVE_ATTEMPT_ARTIFACT_SCHEMA');
 }
 return {bytes,document:valueDocument,descriptor:clone(value)};
}

/** Input is the ORIGINAL stdout Buffer from the fixed trusted process.
 * These checks reject transport corruption/shape confusion; they do not replace
 * the original native seals, Session profile and worker/source binding inspector.
 */
export function decodeNativeAttemptReadback(wire,{attempt,nativeScope,prior=null}){
 return decodeReadback(wire,{attempt,nativeScope,prior},'wls.native-attempt-point-4k-worker.v1');
}
export function decodeNativeAsyncAttemptReadback(wire,{attempt,nativeScope,prior=null}){
 return decodeReadback(wire,{attempt,nativeScope,prior},'wls.native-attempt-point-4k-async-worker.v1');
}
export function decodeNativeDiagnosticAttemptReadback(wire,{attempt,nativeScope,prior=null}){
 return validateDiagnosticReadback(decodeReadback(wire,{attempt,nativeScope,prior},diagnosticProvider));
}
function decodeReadback(wire,{attempt,nativeScope,prior},provider){
 const diagnostics=provider===diagnosticProvider;
 const value=document(wire);
 if(!fields(value,['schema','attempt','nativeState','nativeResponse','reusedResponse',
  'hostPolicyDigest','ownerScopeDigest','runtime','inputs','artifacts','responseFile','inspection',...(diagnostics?['diagnostics']:[])])
  ||value.schema!==(diagnostics?'wls.native-diagnostic-attempt-readback.v1':'wls.native-attempt-readback.v1')||value.attempt!==attempt
  ||!['claimed','finished'].includes(value.nativeState)
  ||typeof value.reusedResponse!=='boolean'||!HASH.test(value.hostPolicyDigest)
  ||value.ownerScopeDigest!==digest(nativeScope))
  throw Error('NATIVE_ATTEMPT_READBACK_SCOPE');
 const runtime=value.runtime;
 if(!fields(runtime,['provider','codeDigest','operationId','isolation','resourcePolicy',
  'ownerScopeDigest','nativeCommit','adapterCodeDigest'])
  ||runtime.provider!==provider||!HASH.test(runtime.codeDigest)
  ||runtime.operationId!==OPERATION||runtime.isolation!=='cpu/subprocess/resource-limits'
  ||!equal(runtime.resourcePolicy,nativeAttemptFixedResources)
  ||runtime.ownerScopeDigest!==value.ownerScopeDigest||runtime.nativeCommit!==NATIVE_COMMIT
  ||!HASH.test(runtime.adapterCodeDigest))
  throw Error('NATIVE_ATTEMPT_RUNTIME_PROFILE');
 if(prior!==null&&(prior.hostPolicyDigest!==value.hostPolicyDigest
  ||!equal(prior.runtime,runtime)))
  throw Error('NATIVE_ATTEMPT_FROZEN_RUNTIME_CHANGED');
 if(!fields(value.inputs,['source','inspection'])||!object(value.artifacts))
  throw Error('NATIVE_ATTEMPT_ARTIFACT_ROLES');
 const inputs={
  source:originalFile(value.inputs.source,{nativeArtifact:true}),
  inspection:originalFile(value.inputs.inspection,{nativeArtifact:true}),
 };
 if(inputs.source.descriptor.binding.schema!=='run.v1'
  ||inputs.inspection.descriptor.binding.schema!=='ciw.experiment.v1')
  throw Error('NATIVE_ATTEMPT_INPUT_SCHEMAS');
 const names=Object.keys(value.artifacts);
 const roles=['experiment','graph-run','workspace'];
 if(names.length>3||!equal([...names].sort(),roles.slice(0,names.length).sort()))
  throw Error('NATIVE_ATTEMPT_ARTIFACT_ROLES');
 const artifacts=Object.fromEntries(names.map(name=>[
  name,originalFile(value.artifacts[name],{nativeArtifact:true}),
 ]));
 const response=value.nativeResponse;
 if(!object(response)||response.attempt!==attempt||response.reused_response!==false
  ||!object(response.artifacts)||!equal(Object.keys(response.artifacts).sort(),[...names].sort()))
  throw Error('NATIVE_ATTEMPT_NATIVE_RESPONSE');
 for(const name of names){
  if(!equal(response.artifacts[name],artifacts[name].descriptor.binding))
   throw Error('NATIVE_ATTEMPT_RESPONSE_ARTIFACTS');
 }
 let responseFile=null;
 if(value.nativeState==='claimed'){
  if(response.status!=='incomplete'||response.execution_outcome!=='unknown'
   ||names.length!==0||value.responseFile!==null||value.inspection!==null
   ||Object.hasOwn(response,'execution_ids')||Object.hasOwn(response,'result_ids')
   ||Object.hasOwn(response,'session_id'))
   throw Error('NATIVE_ATTEMPT_UNKNOWN_OUTCOME');
 }else{
  responseFile=originalFile(value.responseFile);
  if(!equal(responseFile.document,response))
   throw Error('NATIVE_ATTEMPT_ORIGINAL_RESPONSE_FILE');
  if(!['completed','incomplete','failed'].includes(response.status))
   throw Error('NATIVE_ATTEMPT_NATIVE_STATUS');
 }
 const inspection=value.inspection;
 if(inspection!==null){
  if(!fields(inspection,['schema','operation','sessionId','executionId','resultId',
   'recordingFile','disposition','retentionEligible'])
   ||inspection.schema!=='wls.native-attempt-source-inspection.v1'
   ||inspection.operation!==OPERATION||!SESSION.test(inspection.sessionId)
   ||!EXECUTION.test(inspection.executionId)
   ||!(inspection.resultId===null||RESULT.test(inspection.resultId))
   ||!(inspection.recordingFile===null||/^recording-[0-9a-f]{64}\.json$/.test(inspection.recordingFile))
   ||!['completed','refused','cancelled','time-limited','failed'].includes(inspection.disposition)
   ||typeof inspection.retentionEligible!=='boolean'
   ||value.nativeState!=='finished'||response.session_id!==inspection.sessionId
   ||!equal(response.execution_ids,[inspection.executionId])
   ||!equal(response.result_ids,inspection.resultId===null?[]:[inspection.resultId]))
   throw Error('NATIVE_ATTEMPT_INSPECTION');
  if(inspection.retentionEligible&&(response.status!=='completed'||names.length!==3
   ||inspection.disposition!=='completed'||inspection.resultId===null
   ||inspection.recordingFile===null))
   throw Error('NATIVE_ATTEMPT_RETENTION_PROFILE');
 }
 // The owner keeps this object private until it obtains a fresh final permit.
 // Buffers are copies of original bytes; none are JSON reserializations.
 return {
  value:clone(value),wire:Buffer.from(wire),inputs,artifacts,responseFile,
  policy:{hostPolicyDigest:value.hostPolicyDigest,runtime:clone(runtime)},
 };
}

/** Pure construction only. Caller must freshly authorize before every admit,
 * use actual native Ledger admission even for retries, and fence delivery.
 * Retention consumes verified original readback and never dispatches work.
 */
export function nativeAttemptRetentionPlan(readback,pinned,intent,owner){
 return retentionPlan(readback,pinned,intent,owner,false);
}
export function nativeAttemptOutcomeRetentionPlan(readback,pinned,intent,owner){
 return retentionPlan(readback,pinned,intent,owner,true);
}
function retentionPlan(readback,pinned,intent,owner,outcome){
 if(!fields(intent,['at','authority','conditions']))
  throw Error('NATIVE_ATTEMPT_RETENTION_INTENT');
 requireExecutionAuthor(intent.authority,intent.conditions);
 if(intent.authority!==owner.authority||!equal(intent.conditions,owner.conditions))
  throw Error('NATIVE_ATTEMPT_RETENTION_OWNER');
 const at=clone(intent.at),stamp=parseTime(at);
 if(stamp>Date.now())throw Error('NATIVE_ATTEMPT_RETENTION_FUTURE');
 const {value,inputs,artifacts,responseFile}=readback;
 if(value.schema!=='wls.native-attempt-readback.v1'
  ||!['wls.native-attempt-point-4k-worker.v1','wls.native-attempt-point-4k-async-worker.v1'].includes(value.runtime?.provider))
  throw Error('NATIVE_ATTEMPT_RETENTION_PROFILE');
 const inspected=value.inspection;
 const qualified=outcome
  ?value.nativeState==='finished'&&value.nativeResponse.status==='incomplete'
   &&inspected?.retentionEligible===false&&inspected.resultId===null&&inspected.recordingFile===null
   &&SESSION.test(inspected.sessionId)&&EXECUTION.test(inspected.executionId)
   &&value.nativeResponse.session_id===inspected.sessionId
   &&equal(value.nativeResponse.execution_ids,[inspected.executionId])&&equal(value.nativeResponse.result_ids,[])
   &&['refused','cancelled','time-limited','failed'].includes(inspected.disposition)
   &&Object.keys(artifacts).sort().join(',')==='experiment,graph-run,workspace'
  :value.nativeState==='finished'&&value.nativeResponse.status==='completed'&&inspected?.retentionEligible===true;
 if(!qualified||!responseFile)
  throw Error('NATIVE_ATTEMPT_RETENTION_NOT_QUALIFIED');
 const workspace=artifacts.workspace?.document;
 const publishedAt=workspace?.saved_at;
 if(nativeInstantMicros(publishedAt)>BigInt(stamp)*1000n)
  throw Error('NATIVE_ATTEMPT_RETENTION_BEFORE_PUBLICATION');
 // Identity derives from the original native occurrence, not a replacement
 // UUID, local path, client token or policy that two independent roots share.
 const base=(outcome?'wls:ncp-attempt-outcome:':'wls:ncp-attempt:')+inspected.executionId;
 const diagnostics={workerReceipt:null,rawStdout:null,rawStderr:null,workerExitCode:null,workerElapsedSeconds:null,
  workerInvocation:'not-established-by-retained-native-refusal',
  reason:'The native refusal contract did not retain a WorkerHost receipt or original worker diagnostic bytes.'};
 const common={
  inputRefs:[...pinned.configuration.artifactRefs],
  requestRef:pinned.nativeScope.inputRef,sourceRef:pinned.nativeScope.sourceRef,
  sourceDigest:pinned.nativeScope.sourceDigest,
  inputClosureDigest:pinned.nativeScope.inputClosureDigest,
  profile:outcome?'wls:native-attempt-point-4k-outcome.v1':value.runtime.provider==='wls.native-attempt-point-4k-async-worker.v1'
   ?'wls:native-attempt-point-4k-async-session.v1':'wls:native-attempt-point-4k-session.v1',
  ...(outcome?{nativeDisposition:inspected.disposition,sourceInspection:'not-completed',diagnostics:clone(diagnostics)}:{}),
  operation:OPERATION,product:pinned.nativeScope.product,
  purpose:pinned.nativeScope.purpose,cutoff:pinned.nativeScope.cutoff,
  nativeAttempt:value.attempt,nativeSessionId:inspected.sessionId,
  nativeExecutionId:inspected.executionId,nativeResultId:inspected.resultId,
  hostPolicyDigest:value.hostPolicyDigest,ownerScopeDigest:value.ownerScopeDigest,
  runtime:clone(value.runtime),nativeWorkspaceSavedAt:publishedAt,
  retentionIntent:clone(intent),
 };
 const originals=[
  ['source',inputs.source],['input-experiment',inputs.inspection],
  ['output-experiment',artifacts.experiment],['graph-run',artifacts['graph-run']],
  ['workspace',artifacts.workspace],['response',responseFile],
 ];
 const records=originals.map(([role,original])=>{
  const id=base+':'+role;
  const metadata={
   ...clone(common),nativeArtifactRole:role,
   originalByteDigest:sha(original.bytes),
   originalNativeBinding:original.descriptor.binding??null,
  };
  return documentRequest({
   id,kind:outcome?'wls:ncp-attempt-outcome-artifact':'wls:ncp-attempt-artifact',bytes:original.bytes,metadata,
   publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,
   authority:intent.authority,conditions:clone(intent.conditions),rightsDecision:'PERMITTED',
  });
 });
 const receipt={
  schema:outcome?'wls.native-attempt-outcome-retention.v1':'wls.native-attempt-retention.v1',
  ...(outcome?{nativeDisposition:inspected.disposition,sourceInspection:'not-completed',diagnostics:clone(diagnostics)}:{}),
  nativeAttempt:value.attempt,nativeSessionId:inspected.sessionId,
  nativeExecutionId:inspected.executionId,nativeResultId:inspected.resultId,
  hostPolicyDigest:value.hostPolicyDigest,ownerScopeDigest:value.ownerScopeDigest,
  originalNativeResponseDigest:sha(responseFile.bytes),
  sourceRefs:[...pinned.configuration.artifactRefs],
  nativeWorkspaceSavedAt:publishedAt,intent:clone(intent),
  originals:records.map((record,index)=>({
   role:originals[index][0],recordRef:record.candidate.recordId,
   byteDigest:sha(originals[index][1].bytes),
   nativeBinding:originals[index][1].descriptor.binding??null,
  })),
  limitation:outcome?'Documented non-successful native outcome and original artifacts; unavailable worker diagnostics remain unavailable; no successful source inspection or source-truth promotion.':'Documented retention of original native artifacts; no source-truth promotion.',
 };
 const receiptBytes=Buffer.from(jsonWire(receipt));
 records.push(documentRequest({
  id:base,kind:outcome?'wls:ncp-attempt-outcome-retention':'wls:ncp-attempt-retention',bytes:receiptBytes,
  metadata:{
   ...clone(common),
   inputRefs:[...pinned.configuration.artifactRefs,...records.map(r=>r.candidate.recordId)],
  },
  publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,
  authority:intent.authority,conditions:clone(intent.conditions),rightsDecision:'PERMITTED',
 }));
 return {receiptId:base,records};
}
