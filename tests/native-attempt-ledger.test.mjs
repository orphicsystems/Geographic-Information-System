/** Actual native NCP/RecoveryStore plus native Ledger; authored permissions only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {openNativeAttemptOwner} from '../services/pipeline/native-attempts.mjs';

const at='2020-01-01T00:00:00Z',cutoff='2020-01-01T01:00:00Z';
const authority='fixture:accepted-attempt-owner',conditions=['Authored native retry/recovery fixture; no genuine source or production authorization.'];
const purpose='fixture-native-attempt-ledger',product='corridor';
const bytes=v=>Buffer.isBuffer(v)?v:Buffer.from(jsonWire(v));

test('actual native completion and partial canonical retention retry preserve original artifacts without execution',{timeout:90000},async()=>{
 const directory=await mkdtemp('/tmp/wls-native-attempt-ledger-');let ledger,owner;
 const originalSpawn=childProcess.spawn,actions=[];
 childProcess.spawn=function(...args){
  const child=Reflect.apply(originalSpawn,this,args);
  if(args[1]?.includes('wls.native_attempt_worker')){
   const end=child.stdin.end;
   child.stdin.end=function(raw,...rest){actions.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
  }
  return child;
 };syncBuiltinESMExports();
 try{
  ledger=await openLedger(directory+'/ledger');
  const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{
   id,kind,bytes:bytes(value),metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,
   authority,conditions,rightsDecision:'PERMITTED',
  });
  await doc('fixture:attempt-terms','wls:source-terms',{scope:'Authored fixture declarations only.'});
  const gate={state:'allowed',reviewedTermsRef:'fixture:attempt-terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  for(const role of ['source','request'])await doc('fixture:attempt-'+role+'-rights','wls:rights-qualification',{
   sourceId:'fixture:attempt-'+role+'-author',recordRefs:['fixture:attempt-'+role],
   allowedProducts:[product],allowedPurposes:[purpose],
   gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,gate])),
  });
  const source=bytes({type:'FeatureCollection',features:[{type:'Feature',id:'point',geometry:{type:'Point',coordinates:[-0,0]},properties:{label:'été_日本',signed:-0}}]});
  await doc('fixture:attempt-source','wls:scientific-artifact',source,{
   purpose,mediaType:'application/geo+json',inputRefs:[],
   accessBinding:{qualificationRef:'fixture:attempt-source-rights',sourceId:'fixture:attempt-source-author'},
  });
  await doc('fixture:attempt-request','wls:scientific-input',{
   schema:'wls.retained-spatial-request.v1',operation:'wls.geo.inspect-source.v1',purpose,cutoff,
   sourceRef:'fixture:attempt-source',sourceDigest:sha(source),crs:'EPSG:4326',verticalDatum:null,
   parameters:{bbox:[-1,-1,1,1],fields:['label','signed']},
  },{purpose,inputRefs:['fixture:attempt-source'],accessBinding:{qualificationRef:'fixture:attempt-request-rights',sourceId:'fixture:attempt-request-author'}});
  let attempted=0,failAt=3;
  const writable={read:id=>ledger.read(id),list:()=>ledger.list(),async admit(request){
   attempted++;if(attempted===failAt)throw Error('AUTHORED_CANONICAL_ADMISSION_FAILURE');
   return ledger.admit(request);
  }};
  const options={inputRef:'fixture:attempt-request',product,cutoff,purpose,
   operation:'wls.geo.inspect-source.v1',nativeOutputRoot:directory+'/native',mode:'initialize',
   authority,conditions,resourcePolicy:'wls.point-native-attempt-4k.fixed.v1'};
  owner=await openNativeAttemptOwner(writable,options);
  const before=(await ledger.list()).length;
  const first=await owner.execute({attempt:'original'});
  assert.equal(first.nativeState,'finished');assert.equal(first.readback.nativeResponse.status,'completed');
  assert.equal((await ledger.list()).length,before,'Native completion does not admit into Ledger');
  const retry=await owner.execute({attempt:'original'});
  assert.equal(retry.nativeExecutionId,first.nativeExecutionId);assert.equal(retry.nativeResultId,first.nativeResultId);
  assert.deepEqual(retry.readback.artifacts,first.readback.artifacts);
  assert.equal(retry.readback.reusedResponse,true);
  const intent={at:new Date().toISOString(),authority,conditions};
  await assert.rejects(owner.retain({attempt:'original',intent}),/NATIVE_ATTEMPT_LEDGER_ADMISSION_UNAVAILABLE/);
  assert.equal((await ledger.list()).length,before+2,'Earlier original documents remain admitted');
  failAt=0;
  const retained=await owner.retain({attempt:'original',intent});
  assert.equal(retained.admissions.length,7);assert.equal(retained.admissions.filter(x=>x.existing).length,2);
  assert.equal(retained.receiptRef,'wls:ncp-attempt:'+first.nativeExecutionId);
  const receipt=(await ledger.read(retained.receiptRef)).bytes;
  const document=JSON.parse(receipt);
  assert.equal(document.intent.at,intent.at);assert.equal(document.nativeSessionId,first.nativeSessionId);
  assert.equal(document.originalNativeResponseDigest,sha(await readFile(directory+'/native/original/response.json')));
  assert.equal(document.originals.length,6);
  for(const item of document.originals){
   const original=(await ledger.read(item.recordRef)).bytes;
   assert.equal(sha(original),item.byteDigest);
   if(item.role==='response')assert.deepEqual(original,await readFile(directory+'/native/original/response.json'));
  }
  assert.equal((await ledger.list()).length,before+7);
  assert.deepEqual(actions,['execute','execute','reopen','reopen']);
  await owner.close();owner=null;await ledger.close();ledger=await openLedger(directory+'/ledger');
  owner=await openNativeAttemptOwner(writable,{...options,mode:'resume'});
  const recovered=await owner.retain({attempt:'original',intent});
  assert.equal(recovered.admissions.filter(x=>x.existing).length,7);
  assert.deepEqual((await ledger.read(retained.receiptRef)).bytes,receipt);
  assert.equal(actions.at(-1),'reopen');assert.equal(actions.filter(x=>x==='execute').length,2);
  await doc('fixture:attempt-revocation','wls:rights-revocation',{qualificationRef:'fixture:attempt-source-rights'},{},new Date().toISOString());
  const calls=actions.length;
  await assert.rejects(owner.reopen({attempt:'original'}),/CURRENT_ACCESS/);
  await assert.rejects(owner.execute({attempt:'original'}),/CURRENT_ACCESS/);
  assert.equal(actions.length,calls,'Revoked scope cannot invoke native read or execution');
  assert.deepEqual((await ledger.read('fixture:attempt-source')).bytes,source);
  assert.deepEqual((await ledger.read(retained.receiptRef)).bytes,receipt);
 }finally{
  childProcess.spawn=originalSpawn;syncBuiltinESMExports();await owner?.close();await ledger?.close();await rm(directory,{recursive:true,force:true});
 }
});
