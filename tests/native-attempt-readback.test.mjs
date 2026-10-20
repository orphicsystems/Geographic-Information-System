// These deliberately minimal transport fixtures are NOT qualified native runs.
// They test byte/envelope/admission construction, not native seal validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../contracts/codec.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {sha} from '../adapters/persistent-ledger.mjs';
import {
 decodeNativeAttemptReadback,nativeAttemptRetentionPlan,nativeAttemptFixedResources,
} from '../services/pipeline/native-attempt-readback.mjs';

const hash='sha256:'+'1'.repeat(64);
const attempt='fixture001';
const scope={
 inputRef:'fixture:request',sourceRef:'fixture:source',sourceDigest:hash,
 product:'corridor',purpose:'fixture-point-inspection',cutoff:'2020-01-01T00:00:00Z',
 inputClosureDigest:hash,
};
const nativeExecutionId='execution-'+'2'.repeat(32);
const nativeResultId='result-'+'3'.repeat(32);
const nativeSessionId='session-'+'4'.repeat(32);
const owner={authority:'fixture-owner',conditions:['Unqualified transport fixture only.']};
const pinned={nativeScope:scope,configuration:{artifactRefs:[scope.inputRef,scope.sourceRef]}};
const wire=v=>Buffer.from(jsonWire(v));
function file(bytes){
 return {sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')};
}
function artifact(bytes,schema){
 const descriptor=file(bytes);
 return {...descriptor,binding:{
  artifact_id:'a-'+descriptor.sha256.slice(7),sha256:descriptor.sha256,
  schema,size_bytes:bytes.length,
 }};
}
function fixture(savedAt='2020-01-02T00:00:00.000001+00:00'){
 const source=artifact(wire({run_id:'fixture-run',channels:{}}),'run.v1');
 const experiment=artifact(Buffer.from(
  '{"schema":"ciw.experiment.v1", "parameters":{"coordinate":-0.0}}\n'
 ),'ciw.experiment.v1');
 const graph=artifact(wire({schema:'ciw.graph-run.v1'}),'ciw.graph-run.v1');
 const workspace=artifact(wire({workspace_version:2,saved_at:savedAt}),'workspace');
 const artifacts={experiment,'graph-run':graph,workspace};
 const response={
  attempt,status:'completed',reused_response:false,authority:{},
  artifacts:Object.fromEntries(Object.entries(artifacts).map(([k,v])=>[k,v.binding])),
  session_id:nativeSessionId,execution_ids:[nativeExecutionId],result_ids:[nativeResultId],
 };
 return {
  schema:'wls.native-attempt-readback.v1',attempt,nativeState:'finished',
  nativeResponse:response,reusedResponse:true,hostPolicyDigest:hash,
  ownerScopeDigest:digest(scope),
  runtime:{
   provider:'wls.native-attempt-point-4k-worker.v1',codeDigest:hash,
   operationId:'wls.geo.inspect-source.v1',isolation:'cpu/subprocess/resource-limits',
   resourcePolicy:{...nativeAttemptFixedResources},ownerScopeDigest:digest(scope),
   nativeCommit:'861e29fa8f78e3f953991ca7f5f62790a3088df7',adapterCodeDigest:hash,
  },
  inputs:{source,inspection:experiment},artifacts,responseFile:file(wire(response)),
  inspection:{
   schema:'wls.native-attempt-source-inspection.v1',operation:'wls.geo.inspect-source.v1',
   sessionId:nativeSessionId,executionId:nativeExecutionId,resultId:nativeResultId,
   recordingFile:'recording-'+'5'.repeat(64)+'.json',
   disposition:'completed',retentionEligible:true,
  },
 };
}
const decode=value=>decodeNativeAttemptReadback(wire(value),{attempt,nativeScope:scope});
const intent=at=>({at,authority:owner.authority,conditions:[...owner.conditions]});

test('transport keeps original artifact spelling and separate reuse status',()=>{
 const readback=decode(fixture());
 assert.equal(readback.value.nativeResponse.reused_response,false);
 assert.equal(readback.value.reusedResponse,true);
 assert.equal(readback.inputs.inspection.bytes.toString(),
  '{"schema":"ciw.experiment.v1", "parameters":{"coordinate":-0.0}}\n');
 assert(Object.is(readback.inputs.inspection.document.parameters.coordinate,-0));
});

test('transport refuses noncanonical base64 and byte-hash substitution',()=>{
 const padding=fixture();padding.inputs.source.bytesBase64+=' ';
 assert.throws(()=>decode(padding),/NATIVE_ATTEMPT_RAW_BYTES/);
 const wrong=fixture();wrong.artifacts.workspace.sha256='sha256:'+'0'.repeat(64);
 assert.throws(()=>decode(wrong),/NATIVE_ATTEMPT_RAW_BYTES/);
});

test('original response file cannot be replaced by retry-modified response',()=>{
 const value=fixture();
 value.responseFile=file(wire({...value.nativeResponse,reused_response:true}));
 assert.throws(()=>decode(value),/NATIVE_ATTEMPT_ORIGINAL_RESPONSE_FILE/);
});

test('claimed unknown cannot take a terminal file as checkpoint authority',()=>{
 const value=fixture();
 value.nativeState='claimed';
 value.nativeResponse={
  attempt,status:'incomplete',reused_response:false,execution_outcome:'unknown',
  artifacts:{},authority:{},reason:'Fixture interrupted.',
 };
 value.artifacts={};value.inspection=null;
 assert.throws(()=>decode(value),/NATIVE_ATTEMPT_UNKNOWN_OUTCOME/);
 value.responseFile=null;
 const result=decode(value);
 assert.equal(result.responseFile,null);
 assert.throws(
  ()=>nativeAttemptRetentionPlan(result,pinned,intent('2020-01-02T00:00:01.000Z'),owner),
  /NATIVE_ATTEMPT_RETENTION_NOT_QUALIFIED/,
 );
});

test('frozen runtime differs when fixed resource policy changes',()=>{
 const value=fixture();value.runtime.resourcePolicy.cpu_seconds=11;
 assert.throws(()=>decode(value),/NATIVE_ATTEMPT_RUNTIME_PROFILE/);
});

test('retention preserves exact native bytes and explicit immutable intent',()=>{
 const original=decode(fixture());
 const fixed=intent('2020-01-02T00:00:01.000Z');
 const first=nativeAttemptRetentionPlan(original,pinned,fixed,owner);
 const second=nativeAttemptRetentionPlan(original,pinned,fixed,owner);
 assert.equal(first.records.length,7);
 assert.equal(first.receiptId,'wls:ncp-attempt:'+nativeExecutionId);
 assert.deepEqual(first,second);
 const experiment=first.records.find(r=>r.candidate.recordId.endsWith(':input-experiment'));
 assert.deepEqual(experiment.bytes,original.inputs.inspection.bytes);
 for(const request of first.records){
  assert.equal(request.ruledAt,fixed.at);
  assert.equal(request.candidate.knownAt,fixed.at);
  assert.equal(request.candidate.provenance.capturedAt,fixed.at);
 }
 const changed=nativeAttemptRetentionPlan(original,pinned,
  intent('2020-01-02T00:00:02.000Z'),owner);
 assert.equal(changed.receiptId,first.receiptId);
 assert.notDeepEqual(changed.records[0].candidate,first.records[0].candidate);
 // Actual native Ledger admission/conflict is an integration test, not implied
 // by this pure construction check.
});

test('native microseconds never round behind an earlier millisecond intent',()=>{
 const original=decode(fixture('2020-01-02T00:00:00.000001+00:00'));
 assert.throws(()=>nativeAttemptRetentionPlan(original,pinned,
  intent('2020-01-02T00:00:00.000Z'),owner),/RETENTION_BEFORE_PUBLICATION/);
 assert.doesNotThrow(()=>nativeAttemptRetentionPlan(original,pinned,
  intent('2020-01-02T00:00:00.001Z'),owner));
 const invalid=decode(fixture('2020-02-31T00:00:00.000001+00:00'));
 assert.throws(()=>nativeAttemptRetentionPlan(invalid,pinned,
  intent('2020-03-03T00:00:00.000Z'),owner),/Invalid calendar time/);
});
