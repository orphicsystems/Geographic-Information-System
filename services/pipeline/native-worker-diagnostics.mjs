/** Independent original-byte, stream and terminal-link checks. No execution or IO. */
import {canonical,digest,parseStrict} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
export const diagnosticProfile='wls.native-attempt-point-4k-diagnostics.v1';
export const diagnosticProvider='wls.native-attempt-point-4k-diagnostics-worker.v1';
const OP='wls.geo.inspect-source.v1',PART=524288,BLOCK=49152,MAX=1048576;
const PART_SCHEMA='wls.native-worker-diagnostic-part.v1',RECEIPT_SCHEMA='wls.native-worker-diagnostics.v1';
const HASH=/^sha256:[0-9a-f]{64}$/,ID=/^a-[0-9a-f]{64}$/;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,names)=>object(v)&&Reflect.ownKeys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const equal=(a,b)=>digest(a)===digest(b),fail=()=>{throw Error('NATIVE_DIAGNOSTIC_BINDING');};
const hash=v=>typeof v==='string'&&HASH.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max&&!Object.is(v,-0);
const decode=raw=>parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw));
function binding(v){
 if(!fields(v,['artifact_id','sha256','schema','size_bytes'])||!hash(v.sha256)||v.artifact_id!=='a-'+v.sha256.slice(7)||v.schema!=='ciw.artifact.v1'||!integer(v.size_bytes,1,MAX))fail();
}
function streams(value){
 if(!fields(value,['stdout','stderr']))fail();
 const seen=new Set();
 for(const stream of Object.values(value)){
  if(!fields(stream,['sizeBytes','sha256','parts'])||!integer(stream.sizeBytes,0,MAX)||!hash(stream.sha256)||!Array.isArray(stream.parts)||stream.parts.length!==Math.ceil(stream.sizeBytes/PART)||stream.sizeBytes===0&&stream.sha256!==sha(Buffer.alloc(0)))fail();
  for(const part of stream.parts){binding(part);if(seen.has(part.artifact_id))fail();seen.add(part.artifact_id);}
 }
}
function occurrence(readback){
 let node=readback.artifacts['graph-run']?.document.nodes?.inspect;
 if(node?.status==='output_rejected')node=node.retained;
 const execution=node?.execution;
 if(node?.status!=='refused'||node.result!==null||!execution||execution.status!=='refused'||execution.result_id!==null||!equal(execution.runtime,readback.value.runtime)||execution.execution_id!==readback.value.inspection?.executionId)fail();
 return execution;
}
function contextFor(readback,nativeScope){
 const execution=occurrence(readback);
 return {profile:diagnosticProfile,attempt:readback.value.attempt,operation:OP,
  ownerScopeDigest:readback.value.ownerScopeDigest,runtimeDigest:digest(readback.value.runtime),
  inputDigest:digest({operation:OP,payload:execution.parameters.payload}),sourceDigest:nativeScope.sourceDigest};
}
export function validateDiagnosticReadback(readback){
 const {value}=readback,d=value.diagnostics;
 if(value.schema!=='wls.native-diagnostic-attempt-readback.v1'||value.runtime.provider!==diagnosticProvider||!object(d))fail();
 let node=readback.artifacts['graph-run']?.document.nodes?.inspect;
 if(node?.status==='output_rejected')node=node.retained;
 const reason=node?.execution?.refusal?.reason_code;
 if(typeof reason==='string'&&reason.startsWith('native-diagnostic:')&&d.state!=='bound')fail();
 if(d.state==='unavailable'){
  if(!fields(d,['state','reason'])||d.reason!=='No retained failed-worker capture for this attempt.')fail();
 }else if(d.state==='unbound'){
  if(!fields(d,['state','partCount','receiptCount','reason'])||!integer(d.partCount,0,4)||!integer(d.receiptCount,0,1)||d.partCount+d.receiptCount===0||d.reason!=='No original terminal execution binds this capture; outcome is not established.')fail();
 }else if(d.state==='bound'){
  if(!fields(d,['state','receipt','workerStatus','exitCode','elapsedSeconds','streams','executionId'])||value.nativeState!=='finished'||value.nativeResponse.status!=='incomplete'||value.inspection?.retentionEligible!==false||value.inspection?.resultId!==null||!['failed','invalid-output','cancelled','time-limited'].includes(d.workerStatus)||!integer(d.exitCode,-64,255)||typeof d.elapsedSeconds!=='number'||!Number.isFinite(d.elapsedSeconds)||d.elapsedSeconds<0)fail();
  binding(d.receipt);streams(d.streams);
  const e=occurrence(readback);
  if(d.executionId!==e.execution_id||e.refusal?.code!=='worker_'+d.workerStatus||e.refusal.reason_code!=='native-diagnostic:'+d.receipt.artifact_id)fail();
  if(value.inspection.disposition!==({'failed':'failed','invalid-output':'refused','cancelled':'cancelled','time-limited':'time-limited'}[d.workerStatus])
   ||d.workerStatus==='invalid-output'&&d.exitCode!==0||d.workerStatus==='failed'&&d.exitCode===0
   ||['cancelled','time-limited'].includes(d.workerStatus)&&d.exitCode!==-9
   ||d.workerStatus==='time-limited'&&d.elapsedSeconds<value.runtime.resourcePolicy.wall_seconds)fail();
  if(Object.values(d.streams).some(s=>s.parts.some(b=>b.artifact_id===d.receipt.artifact_id)))fail();
 }else fail();
 return readback;
}
function partPayload(p,context){
 if(!fields(p,['schema','context','stream','index','offset','sizeBytes','sha256','totalBytes','totalSha256','bytesBase64Parts'])||p.schema!==PART_SCHEMA||!equal(p.context,context)||!['stdout','stderr'].includes(p.stream)||!integer(p.index,0,1)||p.offset!==p.index*PART||!integer(p.totalBytes,1,MAX)||!integer(p.offset,0,p.totalBytes-1)||p.sizeBytes!==Math.min(PART,p.totalBytes-p.offset)||!hash(p.sha256)||!hash(p.totalSha256)||!Array.isArray(p.bytesBase64Parts)||p.bytesBase64Parts.length!==Math.ceil(p.sizeBytes/BLOCK))fail();
 const raw=Buffer.concat(p.bytesBase64Parts.map((text,i)=>{
  if(typeof text!=='string'||text.length<1||text.length>65536)fail();
  const b=Buffer.from(text,'base64');if(b.toString('base64')!==text||b.length!==Math.min(BLOCK,p.sizeBytes-i*BLOCK))fail();return b;
 }));
 if(sha(raw)!==p.sha256)fail();return raw;
}
function receipt(value,readback,context){
 if(!fields(value,['schema','context','worker','streams'])||value.schema!==RECEIPT_SCHEMA||!equal(value.context,context)||!equal(value.streams,readback.value.diagnostics.streams))fail();
 streams(value.streams);
 const w=value.worker,r=readback.value.runtime,d=readback.value.diagnostics;
 if(!fields(w,['status','output','exitCode','elapsedSeconds','codeDigest','inputDigest','resourcePolicy','nativeOutputBytesHex','nativeOutputDigest','diagnostic','isolation'])
  ||w.status!==d.workerStatus||w.exitCode!==d.exitCode||w.elapsedSeconds!==d.elapsedSeconds||w.output!==null||w.nativeOutputBytesHex!==null||w.nativeOutputDigest!==null
  ||w.codeDigest!==r.codeDigest||w.inputDigest!==context.inputDigest||!equal(w.resourcePolicy,r.resourcePolicy)
  ||w.isolation!=='process/resource limits; trusted code only, not an OS network sandbox'
  ||typeof w.diagnostic!=='string'||[...w.diagnostic].length>4096
  ||w.status==='invalid-output'&&w.exitCode!==0||w.status==='failed'&&w.exitCode===0
  ||['cancelled','time-limited'].includes(w.status)&&w.exitCode!==-9
  ||w.status==='time-limited'&&w.elapsedSeconds<r.resourcePolicy.wall_seconds)fail();
 return canonical(value);
}
export function decodeDiagnosticArtifact(wire,{readback,nativeScope,artifactId}){
 validateDiagnosticReadback(readback);
 const info=readback.value.diagnostics;
 if(info.state!=='bound'||!Buffer.isBuffer(wire)||wire.length<1||wire.length>MAX)fail();
 const allowed=[info.receipt,...Object.values(info.streams).flatMap(s=>s.parts)],expected=allowed.find(b=>b.artifact_id===artifactId);
 if(!expected)fail();
 const value=decode(wire);
 if(!fields(value,['schema','attempt','ownerScopeDigest','runtime','executionId','receipt','artifact'])||value.schema!=='wls.native-diagnostic-artifact.v1'||value.attempt!==readback.value.attempt||value.ownerScopeDigest!==digest(nativeScope)||!equal(value.runtime,readback.value.runtime)||value.executionId!==info.executionId||!equal(value.receipt,info.receipt))fail();
 const a=value.artifact;
 if(!fields(a,['binding','sha256','sizeBytes','bytesBase64'])||!equal(a.binding,expected)||a.sha256!==expected.sha256||a.sizeBytes!==expected.size_bytes||typeof a.bytesBase64!=='string'||a.bytesBase64.length>4*Math.ceil(MAX/3))fail();
 const bytes=Buffer.from(a.bytesBase64,'base64');
 if(bytes.toString('base64')!==a.bytesBase64||bytes.length!==expected.size_bytes||sha(bytes)!==expected.sha256)fail();
 const wrapped=decode(bytes),context=contextFor(readback,nativeScope);
 if(!fields(wrapped,['schema','record_digest','sha256','size_bytes','media_type','producer','experiment_id','created_at','metadata'])||wrapped.schema!=='ciw.artifact.v1'||!hash(wrapped.record_digest)||wrapped.producer!==diagnosticProvider||wrapped.experiment_id!==context.attempt||typeof wrapped.created_at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(wrapped.created_at)||!Number.isFinite(Date.parse(wrapped.created_at))||!fields(wrapped.metadata,['diagnostic']))fail();
 const typed=wrapped.metadata.diagnostic;
 const isReceipt=artifactId===info.receipt.artifact_id;
 const payload=isReceipt?receipt(typed,readback,context):partPayload(typed,context);
 if(wrapped.sha256!==sha(payload)||wrapped.size_bytes!==payload.length||wrapped.media_type!==(isReceipt?'application/vnd.wls.canonical-v1':'application/octet-stream'))fail();
 if(!isReceipt){
  const stream=info.streams[typed.stream];
  if(!equal(stream.parts[typed.index],expected)||typed.totalBytes!==stream.sizeBytes||typed.totalSha256!==stream.sha256)fail();
 }
 // The native owner checks the native seal. These independent checks bind the
 // original native bytes and literal payload to the already bound execution.
 return {bytes,document:wrapped,typed,payload,binding:expected};
}
export function verifyDiagnosticStreams(receiptArtifact,parts){
 const r=receiptArtifact.typed;
 if(r.schema!==RECEIPT_SCHEMA||!(parts instanceof Map)||parts.size!==Object.values(r.streams).reduce((n,s)=>n+s.parts.length,0))fail();
 const result={};
 for(const [name,stream] of Object.entries(r.streams)){
  const bytes=Buffer.concat(stream.parts.map((b,i)=>{
   const p=parts.get(b.artifact_id);
   if(!p||!equal(p.binding,b)||p.typed.stream!==name||p.typed.index!==i||!equal(p.typed.context,r.context))fail();
   return p.payload;
  }));
  if(bytes.length!==stream.sizeBytes||sha(bytes)!==stream.sha256)fail();result[name]=bytes;
 }
 if(result.stderr.subarray(0,4096).toString('utf8')!==r.worker.diagnostic)fail();
 if(r.worker.status==='invalid-output'){
  let invalid=false;try{decode(result.stdout);}catch{invalid=true;}if(!invalid)fail();
 }
 return result;
}
