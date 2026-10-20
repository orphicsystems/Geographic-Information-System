/** Real fixed async CLI plus closed original-claim/framing contracts; authored scope only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {jsonWire} from '../contracts/json-wire.ts';
import {parseStrict,digest} from '../contracts/codec.ts';
import {sha} from '../adapters/persistent-ledger.mjs';
import {nativeAsyncAttemptProcess} from '../services/pipeline/native-async-attempt-process.mjs';
import {nativeAsyncStream} from '../services/pipeline/native-async-attempt-stream.mjs';
import {decodeNativeAccepted,decodeNativeProviderDispatch,decodeNativeTerminal} from '../services/pipeline/native-async-attempt-readback.mjs';
import {decodeNativeAsyncAttemptReadback,decodeNativeAttemptReadback} from '../services/pipeline/native-attempt-readback.mjs';
const wire=v=>Buffer.from(jsonWire(v)),clone=v=>parseStrict(jsonWire(v));
const file=bytes=>({sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')});
function config(){
 const source={type:'FeatureCollection',features:[{type:'Feature',id:'point',geometry:{type:'Point',coordinates:[-0,0]},properties:{label:'été_日本',signed:-0}}]};
 const raw=wire(source),scope={inputRef:'fixture:request',sourceRef:'fixture:source',sourceDigest:sha(raw),product:'corridor',purpose:'fixture-native-async-process',cutoff:'2020-01-01T01:00:00Z',inputClosureDigest:digest(['authored fixture'])};
 return {scope,payload:{inputRef:scope.sourceRef,crs:'EPSG:4326',verticalDatum:null,payload:{source,bbox:[-1,-1,1,1],fields:['label','signed']}},artifactRefs:[scope.inputRef,scope.sourceRef],sourceBytesBase64:raw.toString('base64')};
}

test('actual async process delivers original durable claim before final native readback and never accepts twice',{timeout:45000},async t=>{
 const directory=await mkdtemp('/tmp/wls-native-async-process-');t.after(()=>rm(directory,{recursive:true,force:true}));
 const configuration=config(),attempt='original',request={schema:'wls.native-async-attempt-request.v1',action:'execute',attempt,authorizationValidUntil:Date.now()+90000,configuration};
 let accepted,dispatch,observations=[],arrived,settled=false;const seen=new Promise(resolve=>arrived=resolve);
 const work=nativeAsyncAttemptProcess(request,{nativeOutputRoot:directory+'/native',mode:'initialize',onObservation(frame){
  observations.push(frame);
  if(frame.schema==='wls.native-attempt-accepted.v1'){accepted=decodeNativeAccepted(frame,{attempt,nativeScope:configuration.scope});arrived();}
  else dispatch=decodeNativeProviderDispatch(frame,accepted);
 }});work.finally(()=>settled=true).catch(()=>{});
 await Promise.race([seen,work.then(()=>{throw Error('NO_CLAIM_OBSERVATION');})]);
 assert.equal(settled,false,'Original claim is observable while the owned native call is pending');
 const original=await work,readback=decodeNativeAsyncAttemptReadback(original,{attempt,nativeScope:configuration.scope,prior:accepted.policy});
 assert.equal(readback.value.nativeResponse.status,'completed');assert(dispatch);assert.equal(observations.length,2);
 assert.throws(()=>decodeNativeAttemptReadback(original,{attempt,nativeScope:configuration.scope}),/RUNTIME_PROFILE/);
 const retry=await nativeAsyncAttemptProcess({...request,authorizationValidUntil:Date.now()+90000},{nativeOutputRoot:directory+'/native',mode:'resume',onObservation(){assert.fail('retry emitted fresh acceptance');}});
 const reused=decodeNativeAsyncAttemptReadback(retry,{attempt,nativeScope:configuration.scope,prior:accepted.policy});
 assert.equal(reused.value.reusedResponse,true);assert.deepEqual(reused.value.inspection,readback.value.inspection);assert.deepEqual(reused.value.artifacts,readback.value.artifacts);
 await t.test('claim transport binds policy, original checkpoint bytes, inputs and native unknown response',()=>{
  for(const mutate of [
   f=>f.checkpointFile.sha256='sha256:'+'0'.repeat(64),
   f=>f.nativePolicyFile.bytesBase64='eA==',
   f=>f.nativeResponse.reused_response=true,
   f=>f.ownerScopeDigest='sha256:'+'0'.repeat(64),
   f=>f.runtime.resourcePolicy.cpu_seconds=11,
   f=>f.inputs.source.artifact_id='a-'+'0'.repeat(64),
   f=>f.nativeResponse.execution_ids=['execution-'+'1'.repeat(32)],
   f=>f.extra='injected',
  ]){const changed=clone(observations[0]);mutate(changed);assert.throws(()=>decodeNativeAccepted(changed,{attempt,nativeScope:configuration.scope}));}
 });
 await t.test('native floating spelling is checked from exact sealed bytes, without JS reserialization',()=>{
  const changed=clone(observations[0]),oldPolicy=Buffer.from(changed.nativePolicyFile.bytesBase64,'base64');
  const policy=Buffer.from(oldPolicy.toString().replaceAll('"wall_seconds":15','"wall_seconds":15.0'));
  assert.notDeepEqual(policy,oldPolicy);const oldHash=changed.hostPolicyDigest,newHash=sha(policy);
  const oldCheckpoint=Buffer.from(changed.checkpointFile.bytesBase64,'base64'),parsed=parseStrict(oldCheckpoint.toString());
  const prefix=Buffer.from('{"sha256":"'+parsed.sha256+'","state":');
  const state=Buffer.from(oldCheckpoint.subarray(prefix.length,-1).toString().replaceAll(oldPolicy.toString(),policy.toString()).replaceAll(oldHash,newHash));
  const sealed=Buffer.concat([Buffer.from('{"sha256":"'+sha(state).slice(7)+'","state":'),state,Buffer.from('}')]);
  changed.hostPolicyDigest=newHash;changed.nativePolicyFile=file(policy);changed.checkpointFile=file(sealed);
  const checked=decodeNativeAccepted(changed,{attempt,nativeScope:configuration.scope});assert.deepEqual(checked.checkpointBytes,sealed);assert.deepEqual(checked.policyBytes,policy);
 });
 await t.test('dispatch observation is bound to the exact original accepted checkpoint',()=>{
  const changed=clone(observations[1]);changed.acceptedCheckpointDigest='sha256:'+'0'.repeat(64);assert.throws(()=>decodeNativeProviderDispatch(changed,accepted));
 });
 await t.test('stream keeps exact terminal bytes across every chunk boundary',()=>{
  const terminal={schema:'wls.native-attempt-terminal.v1',reply:file(original)};
  const bytes=Buffer.concat([...observations,terminal].map(f=>Buffer.from(jsonWire(f)+'\n'))),seen=[];
  const parser=nativeAsyncStream(f=>{seen.push(f.schema);});
  for(let at=0;at<bytes.length;at+=17)parser.push(bytes.subarray(at,at+17));
  assert.deepEqual(parser.finish(),original);assert.equal(seen.length,2);
 });
});

test('framed transport refuses missing/truncated/duplicate/out-of-order or oversized messages',()=>{
 const reply=Buffer.from('{"fixture":true}'),accepted={schema:'wls.native-attempt-accepted.v1',fixture:true},provider={schema:'wls.native-attempt-provider-dispatch.v1',fixture:true},terminal={schema:'wls.native-attempt-terminal.v1',reply:file(reply)};
 const frames=values=>Buffer.from(values.map(v=>jsonWire(v)+'\n').join(''));
 for(const bytes of [
  Buffer.alloc(0),frames([accepted]),frames([provider,terminal]),frames([accepted,accepted,terminal]),frames([accepted,provider,provider,terminal]),frames([terminal,accepted]),frames([terminal,terminal]),frames([terminal]).subarray(0,-1),Buffer.from('{"schema":"wls.native-attempt-terminal.v1","reply":{},"reply":{}}\n'),Buffer.from('{"schema":"unknown","extra":1}\n'),Buffer.alloc(1048577),
 ]){const parser=nativeAsyncStream(()=>{});assert.throws(()=>{parser.push(bytes);parser.finish();});}
 const parser=nativeAsyncStream(()=>Promise.resolve());assert.throws(()=>parser.push(frames([accepted])),/SYNCHRONOUS/);
 assert.throws(()=>decodeNativeTerminal({...terminal,reply:{...terminal.reply,bytesBase64:'Zh=='}}));
});

test('replay protocol selection rejects accessors before reading or spawning',()=>{
 let accessed=false;
 const request={schema:'wls.native-async-attempt-request.v1',get action(){accessed=true;return 'replay';},
  attempt:'original',authorizationValidUntil:Date.now()+5000,configuration:config(),replay:{}};
 assert.throws(()=>nativeAsyncAttemptProcess(request,{nativeOutputRoot:'/tmp/wls-replay-accessor-must-not-start',mode:'resume',onObservation(){}}),/PROCESS_REQUEST/);
 assert.equal(accessed,false);
});
