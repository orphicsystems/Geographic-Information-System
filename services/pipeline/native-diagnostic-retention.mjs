/** Canonical documents from verified originals only; no dispatch or provider API. */
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {documentRequest,sha} from '../../adapters/persistent-ledger.mjs';
import {requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {admitNativeDocument} from './native-attempt-retention.mjs';
import {validateDiagnosticReadback,verifyDiagnosticStreams} from './native-worker-diagnostics.mjs';
const clone=v=>parseStrict(jsonWire(v)),equal=(a,b)=>digest(a)===digest(b);
const fields=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&Reflect.ownKeys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const fail=()=>{throw Error('NATIVE_DIAGNOSTIC_RETENTION_BINDING');};
function publishedMicros(value){
 const m=typeof value==='string'&&/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d:\d\d)$/.exec(value);
 if(!m)fail();return BigInt(parseTime(m[1]+m[3]))*1000n+BigInt((m[2]??'').padEnd(6,'0'));
}
export function nativeDiagnosticRetentionPlan(readback,pinned,intent,owner,captures){
 validateDiagnosticReadback(readback);
 if(!fields(intent,['at','authority','conditions']))fail();
 requireExecutionAuthor(intent.authority,intent.conditions);
 const at=parseTime(intent.at);
 if(at>Date.now()||intent.authority!==owner.authority||!equal(intent.conditions,owner.conditions)||!(captures instanceof Map))fail();
 const {value,inputs,artifacts,responseFile}=readback,i=value.inspection,d=value.diagnostics;
 if(value.nativeState!=='finished'||!['completed','incomplete'].includes(value.nativeResponse.status)||!i||!/^execution-[0-9a-f]{32}$/.test(i.executionId)||!/^session-[0-9a-f]{32}$/.test(i.sessionId)||!responseFile||Object.keys(artifacts).sort().join(',')!=='experiment,graph-run,workspace'||publishedMicros(artifacts.workspace.document.saved_at)>BigInt(at)*1000n)fail();
 if(!equal(value.nativeResponse.execution_ids,[i.executionId])||!equal(value.nativeResponse.result_ids,i.resultId===null?[]:[i.resultId])||value.nativeResponse.session_id!==i.sessionId||(value.nativeResponse.status==='completed')!==(i.retentionEligible===true&&i.resultId!==null))fail();
 const nativeBindings=d.state==='bound'?[d.receipt,...Object.values(d.streams).flatMap(s=>s.parts)]:[];
 if(captures.size!==nativeBindings.length)fail();
 for(const b of nativeBindings){const c=captures.get(b.artifact_id);if(!c||!equal(c.binding,b)||sha(c.bytes)!==b.sha256||c.bytes.length!==b.size_bytes)fail();}
 if(d.state==='bound'){
  const receipt=captures.get(d.receipt.artifact_id),parts=new Map(captures);parts.delete(d.receipt.artifact_id);
  verifyDiagnosticStreams(receipt,parts);
 }
 const base='wls:ncp-diagnostic-attempt:'+i.executionId;
 const common={profile:'wls:native-attempt-point-4k-diagnostics-session.v1',
  inputRefs:[...pinned.configuration.artifactRefs],requestRef:pinned.nativeScope.inputRef,
  sourceRef:pinned.nativeScope.sourceRef,sourceDigest:pinned.nativeScope.sourceDigest,
  inputClosureDigest:pinned.nativeScope.inputClosureDigest,
  product:pinned.nativeScope.product,purpose:pinned.nativeScope.purpose,cutoff:pinned.nativeScope.cutoff,
  operation:value.runtime.operationId,nativeAttempt:value.attempt,nativeSessionId:i.sessionId,
  nativeExecutionId:i.executionId,nativeResultId:i.resultId,nativeDisposition:i.disposition,
  diagnosticState:d.state,hostPolicyDigest:value.hostPolicyDigest,ownerScopeDigest:value.ownerScopeDigest,
  runtime:clone(value.runtime),nativeWorkspaceSavedAt:artifacts.workspace.document.saved_at,
  retentionIntent:clone(intent)};
 const request=(id,kind,bytes,metadata)=>documentRequest({
  id,kind,bytes,metadata,publishedAt:intent.at,capturedAt:intent.at,availableAt:intent.at,
  ruledAt:intent.at,authority:intent.authority,conditions:clone(intent.conditions),rightsDecision:'PERMITTED'});
 // Deterministic create-only control record fences changed intents on restart.
 // Partial admission can be retried with these exact originals, never executed.
 const intentId=base+':retention-intent';
 const control={schema:'wls.native-diagnostic-retention-intent.v1',nativeExecutionId:i.executionId,
  nativeAttempt:value.attempt,originalNativeResponseDigest:sha(responseFile.bytes),
  sourceRefs:[...pinned.configuration.artifactRefs],diagnostics:clone(d),intent:clone(intent)};
 const records=[request(intentId,'wls:ncp-diagnostic-retention-intent',Buffer.from(jsonWire(control)),clone(common))];
 const originals=[
  ['source',inputs.source.bytes,inputs.source.descriptor.binding],
  ['input-experiment',inputs.inspection.bytes,inputs.inspection.descriptor.binding],
  ['output-experiment',artifacts.experiment.bytes,artifacts.experiment.descriptor.binding],
  ['graph-run',artifacts['graph-run'].bytes,artifacts['graph-run'].descriptor.binding],
  ['workspace',artifacts.workspace.bytes,artifacts.workspace.descriptor.binding],
  ['response',responseFile.bytes,null],
  ...nativeBindings.map(b=>['diagnostic:'+b.artifact_id,captures.get(b.artifact_id).bytes,b]),
 ];
 for(const [role,bytes,binding] of originals){
  records.push(request(base+':'+role,'wls:ncp-diagnostic-attempt-artifact',bytes,{
   ...clone(common),nativeArtifactRole:role,originalByteDigest:sha(bytes),
   originalNativeBinding:clone(binding),inputRefs:[...common.inputRefs,intentId]}));
 }
 const receipt={schema:'wls.native-diagnostic-attempt-retention.v1',
  nativeAttempt:value.attempt,nativeSessionId:i.sessionId,nativeExecutionId:i.executionId,
  nativeResultId:i.resultId,nativeDisposition:i.disposition,diagnostics:clone(d),
  hostPolicyDigest:value.hostPolicyDigest,ownerScopeDigest:value.ownerScopeDigest,
  originalNativeResponseDigest:sha(responseFile.bytes),sourceRefs:[...pinned.configuration.artifactRefs],
  nativeWorkspaceSavedAt:artifacts.workspace.document.saved_at,intent:clone(intent),intentRef:intentId,
  originals:originals.map(([role,bytes,binding])=>({role,recordRef:base+':'+role,byteDigest:sha(bytes),nativeBinding:clone(binding)})),
  limitation:'Original native outcome and separately bound worker diagnostic bytes; partial captures establish no terminal worker outcome. No source-truth promotion.'};
 records.push(request(base,'wls:ncp-diagnostic-attempt-retention',Buffer.from(jsonWire(receipt)),{
  ...clone(common),inputRefs:[...common.inputRefs,...records.map(r=>r.candidate.recordId)]}));
 return {receiptId:base,records};
}

export async function retainDiagnosticReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live,captures}){
 const plan=nativeDiagnosticRetentionPlan(readback,pinned,intent,fixed,captures),admissions=[];
 for(const request of plan.records){
  const {permit}=await authorize('retainDiagnostics','ledger-admission',attempt,signal,intent);
  live();if(signal?.aborted)throw Error('NATIVE_DIAGNOSTIC_RETENTION_CANCELLED');deliveryPermit(permit);
  admissions.push(await admitNativeDocument(ledger,request));
 }
 const {permit}=await authorize('retainDiagnostics','delivery',attempt,undefined,intent);
 live();deliveryPermit(permit);
 return {schema:'wls.native-diagnostic-attempt-retained.v1',attempt,
  nativeExecutionId:readback.value.inspection.executionId,nativeResultId:readback.value.inspection.resultId,
  receiptRef:plan.receiptId,diagnosticState:readback.value.diagnostics.state,admissions,authorization:permit};
}
