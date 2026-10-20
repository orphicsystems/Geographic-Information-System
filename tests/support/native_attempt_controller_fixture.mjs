/** Authored memory rights/transport fixtures; no native seals or genuine rights qualification. */
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {documentRequest,sha} from '../../adapters/persistent-ledger.mjs';
import {nativeAttemptFixedResources} from '../../services/pipeline/native-attempt-readback.mjs';
export const at='2020-01-01T00:00:00Z',cutoff='2020-01-01T01:00:00Z';
export const purpose='fixture-async-controller',authority='fixture:async-controller-owner',conditions=['Authored control fixture only; no genuine source or production authority.'];
const raw=v=>Buffer.from(jsonWire(v)),clone=v=>parseStrict(jsonWire(v));
export function memory(){
 const records=new Map();let reads=0;
 function add(id,kind,value,metadata={},time=at){
  const bytes=Buffer.isBuffer(value)?Buffer.from(value):raw(value),r=documentRequest({id,kind,bytes,metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
  records.set(id,{bytes,row:{recordId:id,predicate:kind,data:{corpusId:r.corpusId,releaseId:r.releaseId,candidate:clone(r.candidate),ruling:{candidateId:r.candidate.candidateId,recordId:id,authority,ruledAt:time,outcome:'ADMITTED_WITH_CONDITIONS',conditions:[...conditions]}}}});
 }
 const ledger={async read(id){reads++;const r=records.get(id);if(!r)throw Error('missing fixture record');return {bytes:Buffer.from(r.bytes),row:structuredClone(r.row)};},async list(){return [...records].map(([id,r])=>({id,kind:r.row.predicate,availableAt:r.row.data.candidate.knownAt,admittedAt:r.row.data.ruling.ruledAt}));}};
 add('fixture:terms','wls:source-terms',{scope:'Authored controller fixture declarations.'});
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 for(const role of ['source','request'])add('fixture:'+role+'-rights','wls:rights-qualification',{sourceId:'fixture:'+role+'-author',recordRefs:['fixture:'+role],allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,gate]))});
 const source=raw({type:'FeatureCollection',features:[{type:'Feature',id:'point',geometry:{type:'Point',coordinates:[-0,0]},properties:{label:'fixture',signed:-0}}]});
 add('fixture:source','wls:scientific-artifact',source,{purpose,mediaType:'application/geo+json',inputRefs:[],accessBinding:{qualificationRef:'fixture:source-rights',sourceId:'fixture:source-author'}});
 add('fixture:request','wls:scientific-input',{schema:'wls.retained-spatial-request.v1',operation:'wls.geo.inspect-source.v1',purpose,cutoff,sourceRef:'fixture:source',sourceDigest:sha(source),crs:'EPSG:4326',verticalDatum:null,parameters:{bbox:[-1,-1,1,1],fields:['label','signed']}},{purpose,inputRefs:['fixture:source'],accessBinding:{qualificationRef:'fixture:request-rights',sourceId:'fixture:request-author'}});
 return {ledger,records,add,get reads(){return reads;},revoke(){add('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:source-rights'},{},new Date().toISOString());}};
}
export const options=(root,extra={})=>({inputRef:'fixture:request',product:'corridor',cutoff,purpose,operation:'wls.geo.inspect-source.v1',nativeOutputRoot:root,mode:'initialize',authority,conditions:[...conditions],resourcePolicy:'wls.point-native-attempt-4k.async.v1',...extra});
const file=bytes=>({sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')});
const artifact=(bytes,schema)=>({...file(bytes),binding:{artifact_id:'a-'+sha(bytes).slice(7),sha256:sha(bytes),schema,size_bytes:bytes.length}});
export function authoredFrames(request){
 const attempt=request.attempt,scope=request.configuration.scope,h='sha256:'+'1'.repeat(64),profile='wls.native-attempt-point-4k-async.v1',op='wls.geo.inspect-source.v1';
 const runtime={provider:'wls.native-attempt-point-4k-async-worker.v1',codeDigest:h,operationId:op,isolation:'cpu/subprocess/resource-limits',resourcePolicy:{...nativeAttemptFixedResources},ownerScopeDigest:digest(scope),nativeCommit:'861e29fa8f78e3f953991ca7f5f62790a3088df7',adapterCodeDigest:h};
 const source=artifact(raw({run_id:'authored-control-only',channels:{}}),'run.v1'),experiment=artifact(raw({schema:'ciw.experiment.v1'}),'ciw.experiment.v1');
 const policy={catalog:{schema:'ciw.provider-catalog.v1',authorizes_execution:false,providers:{[profile]:{}},operations:{[op]:{provider:profile,runtime,bound:true}}},allowed_operations:[op],candidate_domains:{},comparison_policies:{},check_suites:{},max_executions:8,max_nodes:1},policyBytes=raw(policy),policyHash=sha(policyBytes);
 const nativeAuthority={baseline_acceptance:'not_permitted',state_admission:'not_performed',verification_id:null,verification_status:'not_verified',physical_validation:'not_established'};
 const response={attempt,status:'incomplete',reused_response:false,execution_outcome:'unknown',reason:'Authored transport fixture only; not a native claim.',artifacts:{},authority:nativeAuthority};
 const state={schema:'ciw.agent-recovery.v1',policy,aliases:{source:source.binding.artifact_id,inspection:experiment.binding.artifact_id},artifacts:{[source.binding.artifact_id]:source.sizeBytes,[experiment.binding.artifact_id]:experiment.sizeBytes},generated:[],domains:{},attempts:{[attempt]:{request:{source:source.binding,experiment:experiment.binding,host_policy_sha256:policyHash},response,state:'claimed'}}};
 const stateBytes=raw(state),checkpoint=Buffer.concat([Buffer.from('{"sha256":"'+sha(stateBytes).slice(7)+'","state":'),stateBytes,Buffer.from('}')]);
 const accepted={schema:'wls.native-attempt-accepted.v1',attempt,nativeState:'claimed',nativeResponse:response,hostPolicyDigest:policyHash,ownerScopeDigest:digest(scope),runtime,checkpointFile:file(checkpoint),nativePolicyFile:file(policyBytes),inputs:{source:source.binding,inspection:experiment.binding}};
 const dispatch={schema:'wls.native-attempt-provider-dispatch.v1',attempt,operation:op,hostPolicyDigest:policyHash,ownerScopeDigest:digest(scope),acceptedCheckpointDigest:accepted.checkpointFile.sha256};
 const suffix=sha(Buffer.from(attempt)).slice(7,39),ids={execution:'execution-'+suffix,result:'result-'+suffix,session:'session-'+suffix};
 const graph=artifact(raw({schema:'ciw.graph-run.v1'}),'ciw.graph-run.v1'),workspace=artifact(raw({workspace_version:2,saved_at:'2020-01-02T00:00:00.000001+00:00'}),'workspace');
 const artifacts={experiment,'graph-run':graph,workspace};
 const finished={attempt,status:'completed',reused_response:false,artifacts:Object.fromEntries(Object.entries(artifacts).map(([k,v])=>[k,v.binding])),authority:nativeAuthority,session_id:ids.session,execution_ids:[ids.execution],result_ids:[ids.result]};
 const readback={schema:'wls.native-attempt-readback.v1',attempt,nativeState:'finished',nativeResponse:finished,reusedResponse:false,hostPolicyDigest:policyHash,ownerScopeDigest:digest(scope),runtime,inputs:{source,inspection:experiment},artifacts,responseFile:file(raw(finished)),inspection:{schema:'wls.native-attempt-source-inspection.v1',operation:op,sessionId:ids.session,executionId:ids.execution,resultId:ids.result,recordingFile:'recording-'+'2'.repeat(64)+'.json',disposition:'completed',retentionEligible:true}};
 return {accepted,dispatch,readback,terminal:{schema:'wls.native-attempt-terminal.v1',reply:file(raw(readback))}};
}
export function fakeProcesses(t){
 const original=childProcess.spawn,calls=[];let pid=800000;
 t.mock.method(process,'kill',()=>true);
 childProcess.spawn=(executable,args,spawnOptions)=>{
  if(!args?.includes('wls.native_async_attempt_worker'))return Reflect.apply(original,childProcess,[executable,args,spawnOptions]);
  const child=new EventEmitter();Object.assign(child,{pid:pid++,exitCode:null,signalCode:null,stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()});let chunks=[],entry;
  const finish=(code=0)=>{if(child.exitCode!==null||child.signalCode!==null)return;child.exitCode=code;child.stdout.end();child.stderr.end();child.emit('exit',code,null);child.emit('close',code,null);};
  child.kill=signal=>{entry.signals.push(signal);return true;};
  child.stdin.on('data',b=>chunks.push(Buffer.from(b)));
  child.stdin.on('finish',()=>{
   const request=parseStrict(Buffer.concat(chunks).toString()),frames=authoredFrames(request);
   entry={child,request,args,spawnOptions,frames,signals:[],emit(frame){child.stdout.emit('data',Buffer.from(jsonWire(frame)+'\n'));},accept(){this.emit(frames.accepted);},dispatch(){this.emit(frames.dispatch);},complete(){this.emit(frames.terminal);finish();},fail(){finish(1);}};calls.push(entry);child.stderr.emit('data',Buffer.from('WLS_NATIVE_ASYNC_ATTEMPT_READY\n'));
  });return child;
 };syncBuiltinESMExports();t.after(()=>{childProcess.spawn=original;syncBuiltinESMExports();});return calls;
}
export async function until(predicate){const end=performance.now()+5000;while(!predicate()){if(performance.now()>=end)throw Error('Fixture transition did not occur');await new Promise(resolve=>setTimeout(resolve,1));}}
