/** Closed lifecycle observations from the fixed native CLI; not an execution journal. */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {nativeAttemptFixedResources} from './native-attempt-readback.mjs';
import {diagnosticProfile,diagnosticProvider} from './native-worker-diagnostics.mjs';
const OP='wls.geo.inspect-source.v1',PROFILE='wls.native-attempt-point-4k-async.v1';
export const nativeAsyncProvider='wls.native-attempt-point-4k-async-worker.v1';
const COMMIT='861e29fa8f78e3f953991ca7f5f62790a3088df7',HASH=/^sha256:[0-9a-f]{64}$/;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const fields=(v,names)=>object(v)&&Reflect.ownKeys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const equal=(a,b)=>digest(a)===digest(b),clone=v=>parseStrict(jsonWire(v));
const fail=code=>{throw Error(code);};
function file(value,max){
 if(!fields(value,['sha256','sizeBytes','bytesBase64'])||typeof value.sha256!=='string'||!HASH.test(value.sha256)||!Number.isSafeInteger(value.sizeBytes)||value.sizeBytes<1||value.sizeBytes>max||typeof value.bytesBase64!=='string'||value.bytesBase64.length>4*Math.ceil(max/3))fail('NATIVE_ASYNC_ORIGINAL_FILE');
 const bytes=Buffer.from(value.bytesBase64,'base64');
 if(bytes.toString('base64')!==value.bytesBase64||bytes.length!==value.sizeBytes||sha(bytes)!==value.sha256)fail('NATIVE_ASYNC_ORIGINAL_BYTES');
 const document=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));return {bytes,document};
}
function runtime(value,scopeDigest,provider){
 if(!fields(value,['provider','codeDigest','operationId','isolation','resourcePolicy','ownerScopeDigest','nativeCommit','adapterCodeDigest'])||value.provider!==provider||value.operationId!==OP||value.isolation!=='cpu/subprocess/resource-limits'||value.ownerScopeDigest!==scopeDigest||value.nativeCommit!==COMMIT||typeof value.codeDigest!=='string'||!HASH.test(value.codeDigest)||typeof value.adapterCodeDigest!=='string'||!HASH.test(value.adapterCodeDigest)||!equal(value.resourcePolicy,nativeAttemptFixedResources))fail('NATIVE_ASYNC_RUNTIME');
}
function binding(value,schema){
 if(!fields(value,['artifact_id','sha256','schema','size_bytes'])||typeof value.sha256!=='string'||!HASH.test(value.sha256)||value.artifact_id!=='a-'+value.sha256.slice(7)||value.schema!==schema||!Number.isSafeInteger(value.size_bytes)||value.size_bytes<1||value.size_bytes>131072)fail('NATIVE_ASYNC_INPUT_BINDING');
}
export function decodeNativeAccepted(frame,{attempt,nativeScope,prior=null}){
 return decodeAccepted(frame,{attempt,nativeScope,prior},false);
}
export function decodeDiagnosticAccepted(frame,{attempt,nativeScope,prior=null}){
 return decodeAccepted(frame,{attempt,nativeScope,prior},true);
}
function decodeAccepted(frame,{attempt,nativeScope,prior},diagnostics){
 const selectedProfile=diagnostics?diagnosticProfile:PROFILE;
 if(!fields(frame,['schema','attempt','nativeState','nativeResponse','hostPolicyDigest','ownerScopeDigest','runtime','checkpointFile','nativePolicyFile','inputs'])||frame.schema!=='wls.native-attempt-accepted.v1'||frame.attempt!==attempt||frame.nativeState!=='claimed'||frame.ownerScopeDigest!==digest(nativeScope)||typeof frame.hostPolicyDigest!=='string'||!HASH.test(frame.hostPolicyDigest))fail('NATIVE_ASYNC_ACCEPTED_SCOPE');
 runtime(frame.runtime,frame.ownerScopeDigest,diagnostics?diagnosticProvider:nativeAsyncProvider);
 if(prior&&(prior.hostPolicyDigest!==frame.hostPolicyDigest||!equal(prior.runtime,frame.runtime)))fail('NATIVE_ASYNC_POLICY_CHANGED');
 if(!fields(frame.inputs,['source','inspection']))fail('NATIVE_ASYNC_INPUTS');binding(frame.inputs.source,'run.v1');binding(frame.inputs.inspection,'ciw.experiment.v1');
 const checkpoint=file(frame.checkpointFile,65536),policy=file(frame.nativePolicyFile,16384);
 if(sha(policy.bytes)!==frame.hostPolicyDigest||!fields(checkpoint.document,['sha256','state'])||typeof checkpoint.document.sha256!=='string'||!/^[0-9a-f]{64}$/.test(checkpoint.document.sha256))fail('NATIVE_ASYNC_CHECKPOINT');
 // Native RecoveryStore seals these EXACT compact state bytes. JSON.stringify
 // of a parsed state would change native 15.0 and cannot validate its hash.
 const prefix=Buffer.from('{"sha256":"'+checkpoint.document.sha256+'","state":');
 if(!checkpoint.bytes.subarray(0,prefix.length).equals(prefix)||checkpoint.bytes.at(-1)!==125||sha(checkpoint.bytes.subarray(prefix.length,-1))!=='sha256:'+checkpoint.document.sha256)fail('NATIVE_ASYNC_ORIGINAL_STATE_SEAL');
 const state=checkpoint.document.state,p=policy.document;
 if(!fields(state,['schema','policy','aliases','artifacts','generated','domains','attempts'])||state.schema!=='ciw.agent-recovery.v1'||!equal(state.policy,p)||!equal(state.aliases,{source:frame.inputs.source.artifact_id,inspection:frame.inputs.inspection.artifact_id})||!object(state.attempts)||!Object.hasOwn(state.attempts,attempt)||Object.keys(state.attempts).length>8||!equal(state.domains,{}))fail('NATIVE_ASYNC_CHECKPOINT_SCOPE');
 if(!fields(p,['catalog','allowed_operations','candidate_domains','comparison_policies','check_suites','max_executions','max_nodes'])||!equal(p.allowed_operations,[OP])||p.max_executions!==8||p.max_nodes!==1||!equal(p.candidate_domains,{})||!equal(p.comparison_policies,{})||!equal(p.check_suites,{}))fail('NATIVE_ASYNC_HOST_POLICY');
 const catalog=p.catalog;
 if(!fields(catalog,['schema','authorizes_execution','providers','operations'])||catalog.schema!=='ciw.provider-catalog.v1'||catalog.authorizes_execution!==false||!fields(catalog.providers,[selectedProfile])||!fields(catalog.operations,[OP])||catalog.operations[OP].provider!==selectedProfile||catalog.operations[OP].bound!==true||!equal(catalog.operations[OP].runtime,frame.runtime))fail('NATIVE_ASYNC_NATIVE_CATALOG');
 const saved=state.attempts[attempt],response=frame.nativeResponse;
 if(!fields(saved,['request','response','state'])||saved.state!=='claimed'||!equal(saved.response,response)||!equal(saved.request,{source:frame.inputs.source,experiment:frame.inputs.inspection,host_policy_sha256:frame.hostPolicyDigest})||!fields(response,['attempt','status','reused_response','execution_outcome','reason','artifacts','authority'])||response.attempt!==attempt||response.status!=='incomplete'||response.reused_response!==false||response.execution_outcome!=='unknown'||typeof response.reason!=='string'||!response.reason||response.reason.length>2048||!equal(response.artifacts,{}))fail('NATIVE_ASYNC_ORIGINAL_CLAIM');
 if(!object(state.artifacts)||Object.keys(state.artifacts).length>(diagnostics?66:26)||!Array.isArray(state.generated)||state.generated.length>(diagnostics?64:24))fail('NATIVE_ASYNC_ARTIFACT_BUDGET');
 let size=0;for(const [id,bytes] of Object.entries(state.artifacts)){if(!/^a-[0-9a-f]{64}$/.test(id)||!Number.isSafeInteger(bytes)||bytes<1||bytes>1048576)fail('NATIVE_ASYNC_ARTIFACT_BUDGET');size+=bytes;}if(size>(diagnostics?33554432:8388608))fail('NATIVE_ASYNC_ARTIFACT_BUDGET');
 for(const value of Object.values(frame.inputs))if(state.artifacts[value.artifact_id]!==value.size_bytes)fail('NATIVE_ASYNC_INPUT_BYTES');
 return {value:clone(frame),checkpointBytes:Buffer.from(checkpoint.bytes),policyBytes:Buffer.from(policy.bytes),policy:{hostPolicyDigest:frame.hostPolicyDigest,runtime:clone(frame.runtime)}};
}
export function decodeNativeProviderDispatch(frame,accepted){
 const original=accepted.value;
 if(!fields(frame,['schema','attempt','operation','hostPolicyDigest','ownerScopeDigest','acceptedCheckpointDigest'])||frame.schema!=='wls.native-attempt-provider-dispatch.v1'||frame.attempt!==original.attempt||frame.operation!==OP||frame.hostPolicyDigest!==original.hostPolicyDigest||frame.ownerScopeDigest!==original.ownerScopeDigest||frame.acceptedCheckpointDigest!==original.checkpointFile.sha256)fail('NATIVE_ASYNC_PROVIDER_OBSERVATION');
 return clone(frame);
}
export function decodeNativeTerminal(frame){
 if(!fields(frame,['schema','reply'])||frame.schema!=='wls.native-attempt-terminal.v1')fail('NATIVE_ASYNC_TERMINAL');return file(frame.reply,524288).bytes;
}
