/** Canonical replay control intent; no native execution or admission capability. */
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {documentRequest,sha} from '../../adapters/persistent-ledger.mjs';
import {parseTime} from '../query-api/query.mjs';
import {requireExecutionAuthor} from './runtime.mjs';
import {nativeAttemptRetentionPlan,nativeAttemptOutcomeRetentionPlan} from './native-attempt-readback.mjs';
import {nativeDiagnosticRetentionPlan} from './native-diagnostic-retention.mjs';
const fields=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v))
 &&Reflect.ownKeys(v).length===keys.length
 &&keys.every(k=>Object.hasOwn(v,k)&&'value'in Object.getOwnPropertyDescriptor(v,k));
const clone=v=>parseStrict(jsonWire(v)),fail=code=>{throw Error(code);};

export function nativeReplayPlan(readback,pinned,retentionReceipt,intent,owner){
 return replayPlan(readback,pinned,retentionReceipt,intent,owner,false);
}
export function nativeDiagnosticReplayPlan(readback,pinned,retentionReceipt,intent,owner){
 return replayPlan(readback,pinned,retentionReceipt,intent,owner,true);
}
function replayPlan(readback,pinned,retentionReceipt,intent,owner,diagnostics){
 if(!fields(intent,['requestId','at','authority','conditions'])
  ||typeof intent.requestId!=='string'||!/^replay-request-[0-9a-f]{32}$/.test(intent.requestId))
  fail('NATIVE_REPLAY_INTENT');
 requireExecutionAuthor(intent.authority,intent.conditions);
 if(intent.authority!==owner.authority||digest(intent.conditions)!==digest(owner.conditions))
  fail('NATIVE_REPLAY_OWNER');
 if(!retentionReceipt||typeof retentionReceipt!=='object'||!retentionReceipt.intent)
  fail('NATIVE_REPLAY_ORIGINAL_RETENTION');
 if(diagnostics&&(readback.value.nativeState!=='finished'
  ||readback.value.nativeResponse.status!=='completed'
  ||readback.value.inspection?.retentionEligible!==true
  ||readback.value.diagnostics.state!=='unavailable'))fail('NATIVE_REPLAY_ORIGINAL_NOT_QUALIFIED');
 if(readback.value.attempt.startsWith('replay_'))fail('NATIVE_REPLAY_RECURSIVE_PROFILE_UNAVAILABLE');
 const originalPlan=diagnostics
  ?nativeDiagnosticRetentionPlan(readback,pinned,retentionReceipt.intent,owner,new Map())
  :nativeAttemptRetentionPlan(readback,pinned,retentionReceipt.intent,owner);
 const expected=originalPlan.records.at(-1);
 // The caller must separately verify every originalPlan record against the
 // actual Ledger. A caller-provided receipt object alone grants no authority.
 if(!Buffer.from(jsonWire(retentionReceipt)).equals(expected.bytes))
  fail('NATIVE_REPLAY_ORIGINAL_RETENTION');
 const at=parseTime(intent.at);
 if(at>Date.now()||at<parseTime(retentionReceipt.intent.at))fail('NATIVE_REPLAY_TIME');
 const {value,responseFile}=readback,inspection=value.inspection;
 if(value.runtime.provider!==(diagnostics?'wls.native-attempt-point-4k-diagnostics-worker.v1':'wls.native-attempt-point-4k-async-worker.v1'))
  fail('NATIVE_REPLAY_PROFILE');
 const body={
  schema:'wls.native-replay-intent.v1',profile:diagnostics?'wls.native-replay-point-4k-diagnostics.v1':'wls.native-replay-point-4k.v1',
  requestId:intent.requestId,at:intent.at,authority:intent.authority,conditions:clone(intent.conditions),
  operation:owner.operation,ownerScopeDigest:value.ownerScopeDigest,
  hostPolicyDigest:value.hostPolicyDigest,originalRetentionRef:originalPlan.receiptId,
  sourceRefs:[...pinned.configuration.artifactRefs],
  original:{attempt:value.attempt,sessionId:inspection.sessionId,
   executionId:inspection.executionId,resultId:inspection.resultId,
   responseDigest:sha(responseFile.bytes)},
  limitation:'Explicit owner replay intent; not an upstream native lineage field, recovery, or a new source-truth claim.',
 };
 const bytes=Buffer.from(jsonWire(body));
 if(bytes.length>16384)fail('NATIVE_REPLAY_INTENT_BUDGET');
 const attempt='replay_'+digest(body).slice(7);
 const intentRef='wls:ncp-replay-intent:'+attempt;
 // A second immutable key prevents changing the same explicit request's time
 // or content to silently allocate a different occurrence on transport retry.
 const requestRef='wls:ncp-replay-request:'+inspection.executionId+':'+intent.requestId;
 const binding={schema:'wls.native-replay-request-binding.v1',requestId:intent.requestId,
  originalExecutionId:inspection.executionId,intentRef,intentDigest:sha(bytes),attempt};
 const common={publishedAt:intent.at,capturedAt:intent.at,availableAt:intent.at,
  ruledAt:intent.at,authority:intent.authority,conditions:clone(intent.conditions),rightsDecision:'PERMITTED'};
 const metadata={purpose:pinned.nativeScope.purpose,product:pinned.nativeScope.product,
  ownerScopeDigest:value.ownerScopeDigest,hostPolicyDigest:value.hostPolicyDigest,
  nativeAttempt:attempt,originalExecutionId:inspection.executionId};
 const records=[
  documentRequest({...common,id:requestRef,kind:'wls:ncp-replay-request',
   bytes:Buffer.from(jsonWire(binding)),metadata:{...metadata,inputRefs:[originalPlan.receiptId]}}),
  documentRequest({...common,id:intentRef,kind:'wls:ncp-replay-intent',bytes,
   metadata:{...metadata,inputRefs:[requestRef,originalPlan.receiptId,...pinned.configuration.artifactRefs]}}),
 ];
 return {attempt,intentRef,requestRef,body,records,originalPlan};
}

export function nativeReplayLineagePlan(readback,pinned,replayPlan,intent,owner){
 return replayLineagePlan(readback,pinned,replayPlan,intent,owner,false);
}
export function nativeReplayOutcomeLineagePlan(readback,pinned,replayPlan,intent,owner){
 return replayLineagePlan(readback,pinned,replayPlan,intent,owner,true);
}
export function nativeDiagnosticReplayLineagePlan(readback,pinned,replayPlan,intent,owner,captures){
 return replayLineagePlan(readback,pinned,replayPlan,intent,owner,
  readback.value.nativeResponse.status!=='completed',captures);
}
function replayLineagePlan(readback,pinned,replayPlan,intent,owner,outcome,captures){
 const diagnostics=captures!==undefined;
 const nativeRetention=diagnostics?nativeDiagnosticRetentionPlan(readback,pinned,intent,owner,captures)
  :(outcome?nativeAttemptOutcomeRetentionPlan:nativeAttemptRetentionPlan)(readback,pinned,intent,owner);
 const {value,responseFile}=readback,inspection=value.inspection,control=replayPlan.body;
 if(control.profile!==(diagnostics?'wls.native-replay-point-4k-diagnostics.v1':'wls.native-replay-point-4k.v1')
  ||value.attempt!==replayPlan.attempt||value.attempt!=='replay_'+digest(control).slice(7)
  ||value.ownerScopeDigest!==control.ownerScopeDigest||value.hostPolicyDigest!==control.hostPolicyDigest
  ||inspection.executionId===control.original.executionId||inspection.sessionId===control.original.sessionId
  ||inspection.resultId===control.original.resultId)fail('NATIVE_REPLAY_LINEAGE_BINDING');
 const body={schema:diagnostics?'wls.native-diagnostic-replay-lineage.v1':outcome?'wls.native-replay-outcome-lineage.v1':'wls.native-replay-lineage.v1',
  ...(outcome||diagnostics?{nativeDisposition:inspection.disposition,sourceInspection:outcome?'not-completed':'completed'}:{}),
  ...(diagnostics?{diagnosticState:value.diagnostics.state}:{}),
  replayIntentRef:replayPlan.intentRef,replayRequestRef:replayPlan.requestRef,
  replayIntentDigest:sha(replayPlan.records.at(-1).bytes),
  original:clone(control.original),originalRetentionRef:control.originalRetentionRef,
  replay:{attempt:value.attempt,sessionId:inspection.sessionId,executionId:inspection.executionId,
   resultId:inspection.resultId,responseDigest:sha(responseFile.bytes)},
  replayRetentionRef:nativeRetention.receiptId,retentionIntent:clone(intent),
  ownerScopeDigest:value.ownerScopeDigest,hostPolicyDigest:value.hostPolicyDigest,
  limitation:outcome?'Canonical owner lineage for a non-successful replay; no successful source inspection or source-truth qualification.':'Canonical owner replay lineage over original native identities; not an upstream native field or source-truth qualification.',
 };
 const kind=diagnostics?'wls:ncp-diagnostic-replay-lineage':outcome?'wls:ncp-replay-outcome-lineage':'wls:ncp-replay-lineage';
 const id=kind+':'+inspection.executionId;
 const request=documentRequest({id,kind,bytes:Buffer.from(jsonWire(body)),
  metadata:{purpose:pinned.nativeScope.purpose,product:pinned.nativeScope.product,
   inputRefs:[replayPlan.requestRef,replayPlan.intentRef,control.originalRetentionRef,nativeRetention.receiptId],
   originalExecutionId:control.original.executionId,nativeExecutionId:inspection.executionId,
   ownerScopeDigest:value.ownerScopeDigest,hostPolicyDigest:value.hostPolicyDigest},
  publishedAt:intent.at,capturedAt:intent.at,availableAt:intent.at,ruledAt:intent.at,
  authority:intent.authority,conditions:clone(intent.conditions),rightsDecision:'PERMITTED'});
 return {id,body,request};
}
