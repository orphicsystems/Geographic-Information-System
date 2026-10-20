// Authored in-memory Ledger and process transport fixtures do NOT qualify
// native execution, RecoveryStore durability, native seals or Ledger admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {parseStrict,digest} from '../contracts/codec.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {documentRequest,sha} from '../adapters/persistent-ledger.mjs';
import {openNativeAttemptOwner} from '../services/pipeline/native-attempts.mjs';
import {nativeAttemptFixedResources} from '../services/pipeline/native-attempt-readback.mjs';

const at='2020-01-01T00:00:00Z',cutoff='2020-01-01T01:00:00Z';
const clock='2026-10-20T12:00:00.000Z',intentAt='2026-10-20T11:59:00.000Z';
const authority='fixture-native-owner',conditions=['Authored orchestration fixture only.'];
const purpose='fixture-native-point-inspection',product='corridor';
const hash='sha256:'+'1'.repeat(64);
const ids={execution:'execution-'+'2'.repeat(32),result:'result-'+'3'.repeat(32),session:'session-'+'4'.repeat(32)};
const raw=value=>Buffer.from(jsonWire(value));
const clone=value=>parseStrict(jsonWire(value));
function memory(t,{sourceSize=0}={}){
 t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
 const records=new Map(),admissions=[];
 let failAdmission=0;
 function add(id,kind,value,metadata={},time=at){
  const bytes=Buffer.isBuffer(value)?Buffer.from(value):raw(value);
  const request=documentRequest({
   id,kind,bytes,metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,
   authority,conditions,rightsDecision:'PERMITTED',
  });
  records.set(id,{
   bytes,row:{recordId:id,predicate:kind,data:{
    corpusId:request.corpusId,releaseId:request.releaseId,candidate:clone(request.candidate),
    ruling:{candidateId:request.candidate.candidateId,recordId:id,authority,ruledAt:time,
     outcome:'ADMITTED_WITH_CONDITIONS',conditions:[...conditions]},
   }},
  });
 }
 const ledger={
  async read(id){
   const item=records.get(id);if(!item)throw Error('record-unavailable');
   return {row:structuredClone(item.row),bytes:Buffer.from(item.bytes)};
  },
  async list(){return [...records].map(([id,item])=>({
   id,kind:item.row.predicate,availableAt:item.row.data.candidate.knownAt,
   admittedAt:item.row.data.ruling.ruledAt,
  }));},
  async admit(request){
   admissions.push({candidate:clone(request.candidate),bytes:Buffer.from(request.bytes),ruledAt:request.ruledAt});
   if(failAdmission===admissions.length)throw Error('FIXTURE_ADMISSION_UNAVAILABLE');
   const id=request.candidate.recordId,previous=records.get(id);
   if(previous&&(digest(previous.row.data.candidate)!==digest(request.candidate)
    ||!previous.bytes.equals(request.bytes)))throw Error('FIXTURE_ADMISSION_CONFLICT');
   if(!previous)records.set(id,{
    bytes:Buffer.from(request.bytes),row:{recordId:id,predicate:request.candidate.assertion.predicate,data:{
     corpusId:request.corpusId,releaseId:request.releaseId,candidate:clone(request.candidate),
     ruling:{candidateId:request.candidate.candidateId,recordId:id,authority:request.authority,
      ruledAt:request.ruledAt,outcome:'ADMITTED_WITH_CONDITIONS',conditions:clone(request.candidate.conditions)},
    }},
   });
   return {nativeResult:{admitted:[id],inserted:previous?[]:[id],existing:previous?[id]:[],refused:[]}};
  },
 };
 add('fixture:terms','wls:source-terms',{scope:'Authored test input only.'});
 for(const name of ['source','request']){
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,
   rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  add('fixture:'+name+'-rights','wls:rights-qualification',{
   sourceId:'fixture:'+name+'-author',recordRefs:['fixture:'+name],
   allowedProducts:[product],allowedPurposes:[purpose],
   gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(key=>[key,gate])),
  });
 }
 let source=raw({type:'FeatureCollection',features:[{
  type:'Feature',id:'fixture-point',geometry:{type:'Point',coordinates:[-0,0]},properties:{label:'fixture'},
 }]});
 if(sourceSize)source=Buffer.concat([source,Buffer.alloc(sourceSize-source.length,32)]);
 add('fixture:source','wls:scientific-artifact',source,{
  purpose,mediaType:'application/geo+json',inputRefs:[],
  accessBinding:{qualificationRef:'fixture:source-rights',sourceId:'fixture:source-author'},
 });
 add('fixture:request','wls:scientific-input',{
  schema:'wls.retained-spatial-request.v1',operation:'wls.geo.inspect-source.v1',
  purpose,cutoff,sourceRef:'fixture:source',sourceDigest:sha(source),
  crs:'EPSG:4326',verticalDatum:null,parameters:{bbox:[-1,-1,1,1],fields:['label']},
 },{
  purpose,inputRefs:['fixture:source'],
  accessBinding:{qualificationRef:'fixture:request-rights',sourceId:'fixture:request-author'},
 });
 return {
  ledger,records,admissions,
  failNextAt(n){failAdmission=n;},
  revoke(){add('fixture:revocation','wls:rights-revocation',{qualificationRef:'fixture:source-rights'},{},clock);},
 };
}
function bytesDescriptor(bytes,schema){
 const d={sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')};
 if(schema)d.binding={artifact_id:'a-'+d.sha256.slice(7),sha256:d.sha256,schema,size_bytes:bytes.length};
 return d;
}
function reply(request){
 const scope=request.configuration.scope;
 const experiment=bytesDescriptor(raw({schema:'ciw.experiment.v1'}),'ciw.experiment.v1');
 const artifacts={
  experiment,'graph-run':bytesDescriptor(raw({schema:'ciw.graph-run.v1'}),'ciw.graph-run.v1'),
  workspace:bytesDescriptor(raw({workspace_version:2,saved_at:'2020-01-02T00:00:00.000001+00:00'}),'workspace'),
 };
 const response={
  attempt:request.attempt,status:'completed',reused_response:false,authority:{},
  artifacts:Object.fromEntries(Object.entries(artifacts).map(([name,value])=>[name,value.binding])),
  execution_ids:[ids.execution],result_ids:[ids.result],session_id:ids.session,
 };
 return raw({
  schema:'wls.native-attempt-readback.v1',attempt:request.attempt,nativeState:'finished',
  nativeResponse:response,reusedResponse:request.action==='reopen',hostPolicyDigest:hash,
  ownerScopeDigest:digest(scope),
  runtime:{
   provider:'wls.native-attempt-point-4k-worker.v1',codeDigest:hash,
   operationId:'wls.geo.inspect-source.v1',isolation:'cpu/subprocess/resource-limits',
   resourcePolicy:{...nativeAttemptFixedResources},ownerScopeDigest:digest(scope),
   nativeCommit:'861e29fa8f78e3f953991ca7f5f62790a3088df7',adapterCodeDigest:hash,
  },
  inputs:{source:bytesDescriptor(raw({run_id:'fixture-native-run'}),'run.v1'),inspection:experiment},
  artifacts,responseFile:bytesDescriptor(raw(response)),
  inspection:{
   schema:'wls.native-attempt-source-inspection.v1',operation:'wls.geo.inspect-source.v1',
   sessionId:ids.session,executionId:ids.execution,resultId:ids.result,
   recordingFile:'recording-'+'5'.repeat(64)+'.json',disposition:'completed',retentionEligible:true,
  },
 });
}
function processFixture(t,onRequest=(request,finish)=>finish(reply(request))){
 const original=childProcess.spawn,calls=[];
 childProcess.spawn=(executable,args,options)=>{
  const child=new EventEmitter();
  Object.assign(child,{pid:987654,exitCode:null,signalCode:null,stdin:new PassThrough(),
   stdout:new PassThrough(),stderr:new PassThrough()});
  const chunks=[];
  let finished=false,request;
  const finish=bytes=>{
   if(finished)return;finished=true;
   child.stdout.end(bytes);child.stderr.end();
   child.exitCode=0;child.emit('exit',0,null);child.emit('close',0,null);
  };
  child.kill=signal=>{calls.at(-1).stopSignal=signal;finish(reply(request));return true;};
  child.stdin.on('data',bytes=>chunks.push(Buffer.from(bytes)));
  child.stdin.on('finish',()=>queueMicrotask(()=>{
   request=parseStrict(Buffer.concat(chunks).toString('utf8'));
   calls.push({executable,args:[...args],options,request});
   child.stderr.write('WLS_NATIVE_ATTEMPT_READY\n');
   onRequest(request,finish);
  }));
  return child;
 };
 syncBuiltinESMExports();
 t.after(()=>{childProcess.spawn=original;syncBuiltinESMExports();});
 return calls;
}
const options=extra=>({
 inputRef:'fixture:request',product,cutoff,purpose,operation:'wls.geo.inspect-source.v1',
 nativeOutputRoot:'/tmp/wls-native-owner-unexecuted-fixture',mode:'initialize',
 authority,conditions:[...conditions],resourcePolicy:'wls.point-native-attempt-4k.fixed.v1',...extra,
});
const intent=()=>({at:intentAt,authority,conditions:[...conditions]});

test('owner initialization and retry retain separate native actions and immutable candidates',async t=>{
 const f=memory(t),calls=processFixture(t),owner=await openNativeAttemptOwner(f.ledger,options());
 t.after(()=>owner.close());
 await assert.rejects(owner.reopen({attempt:'fixture001'}),/INITIALIZE_REQUIRES_EXECUTE/);
 await assert.rejects(owner.retain({attempt:'fixture001',intent:intent()}),/INITIALIZE_REQUIRES_EXECUTE/);
 assert.equal(calls.length,0);
 const run=await owner.execute({attempt:'fixture001'});
 assert.equal(run.nativeExecutionId,ids.execution);
 assert.equal(calls[0].args.at(-1),'initialize');
 assert.equal(calls[0].request.action,'execute');
 await owner.reopen({attempt:'fixture001'});
 assert.equal(calls[1].args.at(-1),'resume');
 assert.equal(calls[1].request.action,'reopen');
 f.failNextAt(3);
 await assert.rejects(owner.retain({attempt:'fixture001',intent:intent()}),/LEDGER_ADMISSION_UNAVAILABLE/);
 const saved=await owner.retain({attempt:'fixture001',intent:intent()});
 assert.equal(saved.admissions.length,7);
 assert.equal(saved.admissions.filter(row=>row.existing).length,2);
 assert.deepEqual(calls.map(call=>call.request.action),['execute','reopen','reopen','reopen']);
 assert.deepEqual(f.admissions[0],f.admissions[3]);
 assert.deepEqual(f.admissions[1],f.admissions[4]);
 assert(f.admissions.every(row=>row.ruledAt===intentAt));
 await assert.rejects(owner.retain({attempt:'fixture001',
  intent:{...intent(),at:'2026-10-20T11:59:01.000Z'}}),/LEDGER_ADMISSION_UNAVAILABLE/);
});

test('synchronous outcome retention stays read-only and uses its own authorization action',async t=>{
 const f=memory(t),seen=[];
 const calls=processFixture(t,(request,finish)=>{
  const value=parseStrict(reply(request).toString());
  value.nativeResponse.status='incomplete';value.nativeResponse.result_ids=[];
  Object.assign(value.inspection,{resultId:null,recordingFile:null,disposition:'cancelled',retentionEligible:false});
  value.responseFile=bytesDescriptor(raw(value.nativeResponse));finish(raw(value));
 });
 const owner=await openNativeAttemptOwner(f.ledger,options({authorizeOwner(context){seen.push(context);return {validUntil:Date.now()+5000};}}));
 t.after(()=>owner.close());
 await assert.rejects(owner.retainOutcome({attempt:'cancelled',intent:intent()}),/INITIALIZE_REQUIRES_EXECUTE/);
 assert.equal(calls.length,0);const value=await owner.execute({attempt:'cancelled'});assert.equal(value.nativeResultId,null);
 await assert.rejects(owner.retain({attempt:'cancelled',intent:intent()}),/NOT_QUALIFIED/);
 const retained=await owner.retainOutcome({attempt:'cancelled',intent:intent()});
 assert.equal(retained.schema,'wls.native-attempt-outcome-retained.v1');assert.equal(retained.nativeDisposition,'cancelled');assert.equal(retained.admissions.length,7);
 assert.deepEqual(calls.map(c=>c.request.action),['execute','reopen','reopen']);
 assert.equal(seen.filter(c=>c.phase==='ledger-admission'&&c.action==='retainOutcome').length,7);
});

test('post-native rights refusal withholds readback and blocks another dispatch',async t=>{
 const f=memory(t);
 const calls=processFixture(t,(request,finish)=>{f.revoke();finish(reply(request));});
 const owner=await openNativeAttemptOwner(f.ledger,options());
 t.after(()=>owner.close());
 await assert.rejects(owner.execute({attempt:'fixture001'}),/CURRENT_ACCESS_FENCE/);
 await assert.rejects(owner.execute({attempt:'fixture002'}),/CURRENT_ACCESS_FENCE/);
 assert.equal(calls.length,1);assert.equal(f.admissions.length,0);
});

test('busy refuses overlap and close requests owned cancellation without replacement work',async t=>{
 const f=memory(t);let entered;
 const arrival=new Promise(resolve=>{entered=resolve;});
 const calls=processFixture(t,()=>entered());
 const owner=await openNativeAttemptOwner(f.ledger,options());
 const work=owner.execute({attempt:'fixture001'});
 await arrival;
 await assert.rejects(owner.reopen({attempt:'fixture001'}),/OWNER_BUSY/);
 const rejected=assert.rejects(work,/OWNER_CLOSED/);
 await owner.close();await rejected;
 assert.equal(calls.length,1);assert.equal(calls[0].stopSignal,'SIGTERM');
 await assert.rejects(owner.execute({attempt:'fixture002'}),/OWNER_CLOSED/);
});

test('invalid native output retires owner and never retries automatically',async t=>{
 const f=memory(t),calls=processFixture(t,(_request,finish)=>finish(Buffer.from('invalid')));
 const owner=await openNativeAttemptOwner(f.ledger,options());
 t.after(()=>owner.close());
 await assert.rejects(owner.execute({attempt:'fixture001'}),/NATIVE_RECOVERY_REQUIRED/);
 await assert.rejects(owner.reopen({attempt:'fixture001'}),/OWNER_RETIRED/);
 assert.equal(calls.length,1);assert.equal(f.admissions.length,0);
});

test('missing trusted callback permit refuses before a native process',async t=>{
 const f=memory(t),calls=processFixture(t);
 await assert.rejects(openNativeAttemptOwner(f.ledger,options({authorizeOwner:async()=>undefined})),
  /Current access permission/);
 assert.equal(calls.length,0);
});

test('4097 source bytes refuse before a native process',async t=>{
 // This separate fixture is authored padded GeoJSON, not a changed admitted
 // production artifact; its complete original bytes exceed only the new cap.
 const oversized=memory(t,{sourceSize:4097}),calls=processFixture(t);
 await assert.rejects(openNativeAttemptOwner(oversized.ledger,options()),/ORIGINAL_INPUT_BINDING/);
 assert.equal(calls.length,0);
});
