/** Actual Ledger/NCP fixtures exercise read-only original-source HTTP delivery.
 * Authored declarations and pixels establish no production rights or physical truth. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {parseStrict,digest} from '../contracts/codec.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {prepareRetainedSpatialSource} from '../services/pipeline/spatial-source.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {makeRetainedGray8Tiff} from './support/retained_spatial_fixture.mjs';

const AT='2026-10-19T00:00:00Z';
const INPUT_AT='2026-10-19T04:00:00Z';
const NOW=Date.parse('2026-10-20T12:00:00Z');
const VIEW_AT='2026-10-20T13:00:00Z';
const NEXT_VIEW_AT='2026-10-20T13:00:00.001Z';
const PURPOSE='fixture:original-spatial-source-delivery';
const AUTHORITY='fixture:spatial-asset-reviewer';
const PRODUCT='corridor';
const PROJECTION='fixture:spatial-asset-projection';
const TERMS='fixture:asset-terms';
const CONDITIONS=['Authored local transport/lifecycle fixture only; no real-source license, production activation or physical-truth acceptance.'];
const SOURCE_CLOCKS={
 publishedAt:'2026-10-19T01:00:00Z',
 capturedAt:'2026-10-19T02:00:00Z',
 availableAt:'2026-10-19T03:00:00Z',
 admittedAt:'2026-10-19T03:30:00Z',
};
const buffer=value=>Buffer.isBuffer(value)?Buffer.from(value):Buffer.from(jsonWire(value));
const same=(actual,expected,message)=>assert.equal(digest(actual),digest(expected),message);
const forbidden=error=>['rights-blocked','unavailable','malformed'].includes(error?.code);
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const boundary=(entered,...requests)=>Promise.race([
 entered.promise,...requests.map(request=>request.then(response=>assert.fail(
  'Request completed before its held authorization boundary: '+response.status+' '+response.raw,
 ))),
]);
const point=(id,coordinates,properties)=>({type:'Feature',id,geometry:{type:'Point',coordinates},properties});
const originalPoints=()=>({
 type:'FeatureCollection',
 features:[
  point('east',[170,-0],{label:'East',secret:'original source field',signed:-0}),
  point('west',[-170,10],{label:'West',secret:'original source field',signed:-0}),
  point('outside',[0,0],{label:'Outside retained selection'}),
 ],
});
const gate=expiresAt=>({
 state:'allowed',reviewedTermsRef:TERMS,reviewer:AUTHORITY,rightsVersion:'fixture:1',
 reviewedAt:AT,effectiveFrom:AT,expiresAt,
});

async function fixture(t){
 t.mock.timers.enable({apis:['Date'],now:NOW});
 const directory=await mkdtemp('/tmp/wls-spatial-asset-integration-');
 let ledger=await openLedger(directory);
 const servers=[],holds=new Set(),reads=[],actions=[];
 let readHook=null;
 t.after(async()=>{
  for(const hold of holds)hold.resolve();
  for(const web of servers){
   web.server.closeAllConnections();
   await new Promise(resolve=>web.server.close(resolve));
  }
  await ledger.close();await rm(directory,{recursive:true,force:true});
 });
 const doc=(id,kind,value,metadata={},clocks={})=>retainDocument(ledger,{
  id,kind,bytes:buffer(value),metadata,
  publishedAt:clocks.publishedAt??AT,capturedAt:clocks.capturedAt??AT,
  availableAt:clocks.availableAt??AT,ruledAt:clocks.admittedAt??AT,
  authority:AUTHORITY,conditions:CONDITIONS,rightsDecision:'PERMITTED',
 });
 await doc(TERMS,'wls:source-terms',{scope:'Authored technical fixture only.'});
 const qualification=async(ref,sourceId,recordRef,expiresAt='2027-01-01T00:00:00Z')=>doc(ref,'wls:rights-qualification',{
  sourceId,recordRefs:[recordRef],allowedProducts:[PRODUCT],allowedPurposes:[PURPOSE],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,gate(expiresAt)])),
 });
 const addSource=async(name,{raster=false,leaf=false,requestExpiry='2027-01-01T00:00:00Z'}={})=>{
  const prefix='fixture:asset:'+name;
  const sourceRef=prefix+':source',requestRef=prefix+':request';
  const sourceQ=prefix+':source-rights',requestQ=prefix+':request-rights';
  const sourceId=prefix+':source-author',requestId=prefix+':request-author';
  const raw=raster?makeRetainedGray8Tiff({padTo:32768}):buffer(originalPoints());
  let leafRef=null,leafQ=null;
  if(leaf){
   leafRef=prefix+':leaf';leafQ=prefix+':leaf-rights';const leafId=prefix+':leaf-author';
   await qualification(leafQ,leafId,leafRef);
   await doc(leafRef,'wls:scientific-artifact',{schema:'fixture:transitive-source-context',note:'Independently authorized dependency'},{
    purpose:PURPOSE,inputRefs:[],accessBinding:{qualificationRef:leafQ,sourceId:leafId},
   });
  }
  await qualification(sourceQ,sourceId,sourceRef);
  await qualification(requestQ,requestId,requestRef,requestExpiry);
  await doc(sourceRef,'wls:scientific-artifact',raw,{
   purpose:PURPOSE,mediaType:raster?'image/tiff':'application/geo+json',
   inputRefs:leafRef?[leafRef]:[],accessBinding:{qualificationRef:sourceQ,sourceId},
  },SOURCE_CLOCKS);
  const request={
   schema:'wls.retained-spatial-request.v1',
   operation:raster?'wls.geo.read-raster-window.v1':'wls.geo.read-features.v1',
   purpose:PURPOSE,cutoff:INPUT_AT,sourceRef,sourceDigest:sha(raw),
   crs:'EPSG:4326',verticalDatum:null,
   parameters:raster?{level:0,window:[15,15,2,2]}:{bbox:[170,-10,-170,10],fields:['label','signed']},
  };
  await doc(requestRef,'wls:scientific-input',request,{
   purpose:PURPOSE,inputRefs:[sourceRef],
   accessBinding:{qualificationRef:requestQ,sourceId:requestId},
  },{publishedAt:INPUT_AT,capturedAt:INPUT_AT,availableAt:INPUT_AT,admittedAt:INPUT_AT});
  const run=await prepareRetainedSpatialSource(ledger,{
   inputRef:requestRef,product:PRODUCT,cutoff:INPUT_AT,authority:AUTHORITY,conditions:CONDITIONS,
  });
  assert.equal(run.status,'completed',jsonWire(run.occurrence));
  return {raw,sourceRef,requestRef,sourceQ,requestQ,leafRef,leafQ,request,run};
 };
 // Actual admitted product projection, with its own independent source grant.
 const raw=await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url));
 const capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',
  receivedAt:AT,artifactDigest:sha(raw)};
 await doc('fixture:asset-product-source','wls:collector-document',raw,{capture});
 await qualification('fixture:asset-product-rights','eccc-water','fixture:asset-product-source');
 const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
 await doc('fixture:asset-product-rows','wls:normalized-source-rows',normalized,{
  rawRecordRef:'fixture:asset-product-source',qualificationRecordRef:'fixture:asset-product-rights',sourceId:'eccc-water',
 });
 const productRun=await analyzeRetained(ledger,{
  inputRefs:['fixture:asset-product-rows'],product:PRODUCT,operation:'wls.corridor-evidence.v1',
  parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:INPUT_AT},
  cutoff:INPUT_AT,purpose:PURPOSE,authority:AUTHORITY,conditions:CONDITIONS,
 });
 assert.equal(productRun.status,'completed');
 await retainProjection(ledger,{id:PROJECTION,occurrenceRef:productRun.id,
  inputRefs:['fixture:asset-product-rows'],product:PRODUCT,inputCutoff:INPUT_AT,
  authority:AUTHORITY,conditions:CONDITIONS});
 const points=await addSource('points',{leaf:true}),raster=await addSource('raster',{raster:true});
 const expiry=await addSource('expiring-request',{requestExpiry:new Date(NOW+1000).toISOString()});
 // A valid native occurrence outside the owner's occurrence pin list.
 const unpinned=await prepareRetainedSpatialSource(ledger,{
  inputRef:points.requestRef,product:PRODUCT,cutoff:INPUT_AT,authority:AUTHORITY,conditions:CONDITIONS,
 });
 assert.equal(unpinned.status,'completed');
 const nativeCount=(await ledger.list()).length;
 // Reopen native retention before constructing all delivery adapters.
 await ledger.close();ledger=await openLedger(directory);
 const readOnly=Object.freeze({
  async read(id){
   reads.push(id);const value=await ledger.read(id);
   return readHook?await readHook(id,value):value;
  },
  list:()=>{reads.push('<inventory>');return ledger.list();},
  admit:async()=>assert.fail('Asset delivery attempted native admission'),
 });
 const pins=()=>[{
  projectionRef:PROJECTION,product:PRODUCT,purpose:PURPOSE,
  occurrenceRefs:[points.run.id,raster.run.id,expiry.run.id],
 }];
 const reader=(overrides={})=>recordedReader(readOnly,{
  projectionRefs:{corridor:PROJECTION},purpose:PURPOSE,spatialAssetPins:pins(),...overrides,
 });
 // Observe the actual runtime launcher after all fixture analyses finish.
 const spawn=childProcess.spawn;
 t.mock.method(childProcess,'spawn',function(...args){
  const child=Reflect.apply(spawn,this,args),end=child.stdin.end;
  child.stdin.end=function(raw,...rest){
   const action=parseStrict(Buffer.from(raw).toString('utf8')).action;actions.push(action);
   assert(!['analyze','analyze-scientific'].includes(action),'Delivery launched a new NCP execution');
   return Reflect.apply(end,this,[raw,...rest]);
  };
  return child;
 });
 syncBuiltinESMExports();t.after(()=>{childProcess.spawn.mock?.restore();syncBuiltinESMExports();});
 const stop=()=>{const hold=deferred();holds.add(hold);return hold;};
 const revoke=(id,qualificationRef)=>doc(id,'wls:rights-revocation',{qualificationRef,reason:'Fixture revocation'}, {},{
  publishedAt:new Date(Date.now()).toISOString(),capturedAt:new Date(Date.now()).toISOString(),
  availableAt:new Date(Date.now()).toISOString(),admittedAt:new Date(Date.now()).toISOString(),
 });
 return {
  get ledger(){return ledger;},readOnly,reader,pins,points,raster,expiry,unpinned,
  nativeCount,reads,actions,servers,stop,revoke,
  set readHook(hook){readHook=hook;},
 };
}

async function startWeb(f,reader,{purpose=PURPOSE,clock=()=>Date.now(),sessionTtlMs=900000}={}){
 const web=createMapServer(reader,{initialCutoff:VIEW_AT,spatialAssetPurpose:purpose,clock,sessionTtlMs});
 f.servers.push(web);
 await new Promise(resolve=>web.server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+web.server.address().port;
 const call=async(path,{method='GET',body,headers={},token=web.token}={})=>{
  const response=await fetch(origin+path,{
   method,headers:{...(token?{'x-wls-session':token}:{}),
    ...(method==='POST'?{origin,'content-type':'application/json'}:{}),...headers},
   ...(body===undefined?{}:{body:jsonWire(body)}),
  });
  const raw=Buffer.from(await response.arrayBuffer());
  return {status:response.status,headers:response.headers,raw,
   value:response.headers.get('content-type')?.startsWith('application/json')?parseStrict(raw.toString('utf8')):null};
 };
 const boot=await call('/api/session',{method:'POST',headers:{'x-wls-bootstrap':web.bootstrap},body:{client:'map-workbench'}});
 assert.equal(boot.status,200);web.token=boot.value.sessionToken;
 return Object.assign(web,{origin,call,capabilities:boot.value.capabilities});
}
async function projection(web,cutoff=VIEW_AT){
 const response=await web.call('/api/projection?'+new URLSearchParams({product:PRODUCT,cutoff}));
 assert.equal(response.status,200,response.raw.toString());return response.value;
}
async function issue(web,entry,choice=null){
 const response=await web.call('/api/spatial-asset?'+new URLSearchParams(choice?{choice}:{ref:entry.run.id}));
 assert.equal(response.status,200,response.raw.toString());
 assert.deepEqual(Object.keys(response.value).sort(),['descriptor','descriptorDigest','expiresAt','handle','schema','scope']);
 assert.equal(response.value.schema,'wls.spatial-asset-handle.v1');
 assert.equal(response.value.descriptor.execution.occurrenceRef,entry.run.id);
 assert(!/\b(?:viewAuthorization|authorization)\b/.test(response.raw.toString()),'Opaque host keys never cross HTTP');
 return response.value;
}
const bytesPath=handle=>'/api/spatial-asset-bytes?'+new URLSearchParams({handle});
const statusPath=handle=>'/api/spatial-asset-status?'+new URLSearchParams({handle});
function rawGet(web,path,headers){
 return new Promise((resolve,reject)=>{
  const request=http.request(web.origin+path,{method:'GET',agent:false,headers:[
   'Host',new URL(web.origin).host,'x-wls-session',web.token,...headers,
  ]},response=>{
   const chunks=[];response.on('data',chunk=>chunks.push(chunk));
   response.once('end',()=>resolve({status:response.statusCode,headers:response.headers,raw:Buffer.concat(chunks)}));
   response.once('error',reject);
  });
  request.once('error',reject);request.setTimeout(5000,()=>request.destroy(Error('fixture-http-timeout')));request.end();
 });
}

test('original retained spatial sources require exact private view keys and bounded HTTP ownership',{timeout:180000},async t=>{
 const f=await fixture(t),reader=f.reader();
 let current,view,asset;
 await t.test('owner pins and original query identity fail closed before storage reads',async()=>{
  assert.equal(reader.hasSpatialAssetPins,true);
  const empty=f.reader({spatialAssetPins:[]});
  assert.equal(empty.hasSpatialAssetPins,false);
  let before=f.reads.length;
  await assert.rejects(empty.spatialAssetContext({current:{},comparison:null,purpose:PURPOSE},f.points.run.id),forbidden);
  await assert.rejects(empty.spatialAssetChoices({current:{},comparison:null,purpose:PURPOSE}),forbidden);
  assert.equal(f.reads.length,before);
  assert.throws(()=>f.reader({spatialAssetPins:[{...f.pins()[0],projectionRef:'fixture:other-projection'}]}),forbidden);
  assert.throws(()=>f.reader({spatialAssetPins:[{...f.pins()[0],purpose:'fixture:other-purpose'}]}),forbidden);
  current=await reader.query(new URLSearchParams({product:PRODUCT,cutoff:VIEW_AT}));
  view={current,comparison:null,purpose:PURPOSE};
  const other=f.reader(),otherCurrent=await other.query(new URLSearchParams({product:PRODUCT,cutoff:VIEW_AT}));
  for(const input of [{...view,current:structuredClone(current)},{...view,current:otherCurrent},
   {...view,comparison:structuredClone(current)},{...view,purpose:'fixture:other-purpose'}]){
   before=f.reads.length;await assert.rejects(reader.spatialAssetContext(input,f.points.run.id),forbidden);
   await assert.rejects(reader.spatialAssetChoices(input),forbidden);
   assert.equal(f.reads.length,before,'Invalid identity rejected before native storage or inspection');
  }
  before=f.reads.length;
  await assert.rejects(reader.spatialAssetContext(view,f.unpinned.id),forbidden);
  assert.equal(f.reads.length,before,'An admitted but unpinned occurrence is not discovered or inspected');
  const changed=await reader.query(new URLSearchParams({product:PRODUCT,cutoff:VIEW_AT}));
  changed.cutoff=NEXT_VIEW_AT;
  before=f.reads.length;
  await assert.rejects(reader.spatialAssetContext({...view,current:changed},f.points.run.id),forbidden);
  await assert.rejects(reader.spatialAssetChoices({...view,current:changed}),forbidden);
  assert.equal(f.reads.length,before,'Mutation cannot retain original identity with a different saved binding');
 });
 await t.test('original key survives spread and descriptor cloning; source clocks and result identity stay literal',async()=>{
  const spread={...reader};
  asset=await spread.spatialAssetContext(view,f.points.run.id);
  assert(Object.isFrozen(asset));assert(Object.isFrozen(asset.authorization));
  assert.equal(Reflect.ownKeys(asset.authorization).length,0);
  const descriptor=structuredClone(asset.descriptor),scope=structuredClone(asset.scope);
  const permit=await spread.authorizeSpatialAsset(scope,descriptor,asset.authorization);
  assert(Number.isSafeInteger(permit.validUntil));assert(permit.validUntil>NOW);
  assert.equal((await spread.authorizeDelivery(asset.authorization)).validUntil,permit.validUntil);
  assert.deepEqual(await spread.spatialAssetBytes(scope,descriptor,asset.authorization,{maxBytes:32768}),f.points.raw);
  same(descriptor.source.clocks,SOURCE_CLOCKS);
  assert.equal(descriptor.source.observationTime,null);
  assert.equal(descriptor.execution.createdAt,f.points.run.occurrence.execution.created_at);
  assert.equal(descriptor.execution.executionId,f.points.run.occurrence.execution.execution_id);
  assert.equal(descriptor.execution.resultId,f.points.run.occurrence.result.result_id);
  assert.equal(descriptor.execution.resultDigest,f.points.run.occurrence.result.record_digest);
  assert.equal(descriptor.execution.occurrenceDigest,sha((await f.ledger.read(f.points.run.id)).bytes));
  assert.equal(descriptor.request.digest,sha((await f.ledger.read(f.points.requestRef)).bytes));
  same(descriptor.selection,f.points.request.parameters);
  for(const key of [Object.freeze({}),Object.freeze(structuredClone(asset.authorization))]){
   const before=f.reads.length;
   await assert.rejects(spread.authorizeSpatialAsset(scope,descriptor,key),forbidden);
   await assert.rejects(spread.spatialAssetBytes(scope,descriptor,key,{maxBytes:32768}),forbidden);
   assert.equal(f.reads.length,before,'A copied empty object cannot act as the original private key');
  }
  const changed=structuredClone(descriptor);changed.source.clocks.publishedAt=AT;
  await assert.rejects(spread.authorizeSpatialAsset(scope,changed,asset.authorization),forbidden);
  const comparison=await reader.query(new URLSearchParams({product:PRODUCT,cutoff:NEXT_VIEW_AT}));
  const compared=await reader.spatialAssetContext({...view,comparison},f.points.run.id);
  assert.equal(compared.scope.comparison.projectionId,comparison.id);
  await assert.rejects(reader.authorizeSpatialAsset({...compared.scope,comparison:null},compared.descriptor,compared.authorization),forbidden);
  const before=f.reads.length;
  await assert.rejects(reader.spatialAssetBytes(scope,descriptor,asset.authorization,{maxBytes:32768,signal:AbortSignal.abort()}));
  assert.equal(f.reads.length,before,'Already cancelled source delivery never reaches Ledger');
 });
 let web,handle,rasterHandle,configuredChoices;
 const observedCalls={resolve:0,bytes:0,choices:0};
 await t.test('actual HTTP full and bounded ranges deliver original GeoJSON and TIFF only',async()=>{
  const knownKeys=new WeakSet(),observed={
   ...reader,
   spatialAssetChoices(...args){observedCalls.choices++;return reader.spatialAssetChoices(...args);},
   async spatialAssetContext(...args){
    observedCalls.resolve++;
    const result=await reader.spatialAssetContext(...args);knownKeys.add(result.authorization);return result;
   },
   authorizeSpatialAsset(scope,descriptor,key,options){
    assert(knownKeys.has(key),'BFF must preserve the original returned empty key');
    return reader.authorizeSpatialAsset(scope,descriptor,key,options);
   },
   spatialAssetBytes(scope,descriptor,key,options){
    observedCalls.bytes++;
    assert(knownKeys.has(key),'BFF byte delivery must preserve the original empty key');
    return reader.spatialAssetBytes(scope,descriptor,key,options);
   },
  };
  web=await startWeb(f,observed);assert(web.capabilities.includes('retained-spatial-assets'));
  await projection(web);
  const beforeList=f.reads.length,actionsBeforeList=f.actions.length;
  const list=await web.call('/api/spatial-assets');
  assert.equal(list.status,200,list.raw.toString());
  assert.deepEqual(Object.keys(list.value).sort(),['choices','expiresAt','schema','scope']);
  assert.equal(list.value.schema,'wls.retained-spatial-asset-choices.v1');
  assert.equal(list.value.choices.length,3);
  assert.deepEqual(list.value.choices.map(choice=>choice.ordinal),[1,2,3]);
  assert.equal(new Set(list.value.choices.map(choice=>choice.choice)).size,3);
  for(const choice of list.value.choices){
   assert.deepEqual(Object.keys(choice).sort(),['choice','ordinal']);
   assert.match(choice.choice,/^choice_[A-Za-z0-9_-]{43}$/);
  }
  configuredChoices=list.value;
  assert.equal(new Date(list.value.expiresAt).toISOString(),list.value.expiresAt);
  assert(Date.parse(list.value.expiresAt)>NOW&&Date.parse(list.value.expiresAt)<=NOW+60000);
  for(const entry of [f.points,f.raster,f.expiry]){
   for(const ref of [entry.run.id,entry.sourceRef,entry.requestRef]){
    assert(!list.raw.includes(ref),'Configured list must not disclose original source identity');
    assert(!f.reads.slice(beforeList).includes(ref),'Listing must not read source/request/native occurrence');
   }
  }
  assert.equal(f.actions.length,actionsBeforeList,'Listing performs no native receipt inspection');
  assert.equal(observedCalls.resolve,0);assert.equal(observedCalls.bytes,0);
  // Reuse the already-required Point resolution; no extra native fixture or
  // native inspection is added merely to test the opaque selection route.
  handle=await issue(web,f.points,list.value.choices[0].choice);
  rasterHandle=await issue(web,f.raster);
  for(const [entry,h] of [[f.points,handle],[f.raster,rasterHandle]]){
   const response=await web.call(bytesPath(h.handle));
   assert.equal(response.status,200,response.raw.toString());
   assert.deepEqual(response.raw,entry.raw);assert.equal(sha(response.raw),h.descriptor.source.digest);
   assert.equal(response.headers.get('content-type'),h.descriptor.source.mediaType);
   assert.equal(response.headers.get('content-length'),String(entry.raw.length));
   assert.equal(response.headers.get('cache-control'),'no-store');
   assert.equal(response.headers.get('x-content-type-options'),'nosniff');
   assert.equal(response.headers.get('content-encoding'),null);
   assert.match(response.headers.get('content-disposition'),/^attachment;/);
   same(h.descriptor.source.clocks,SOURCE_CLOCKS);
  }
  const all=parseStrict((await web.call(bytesPath(handle.handle))).raw.toString());
  assert.equal(all.features.length,3,'Downloaded bytes contain the complete source, not the selected two features');
  assert.equal(all.features[0].properties.secret,'original source field');
  assert(Object.is(all.features[0].geometry.coordinates[1],-0));
  same(rasterHandle.descriptor.spatial.sourceTransform,{originX:-80,originY:45,pixelWidth:.01,pixelHeight:-.01});
  same(rasterHandle.descriptor.selection,{level:0,window:[15,15,2,2]});
  const chunks=[];
  for(const [start,end] of [[0,16383],[16384,32767]]){
   const response=await web.call(bytesPath(rasterHandle.handle),{headers:{range:`bytes=${start}-${end}`}});
   assert.equal(response.status,206,response.raw.toString());chunks.push(response.raw);
   assert.equal(response.headers.get('content-range'),`bytes ${start}-${end}/32768`);
   assert.equal(response.headers.get('content-length'),'16384');
  }
  assert.equal(sha(Buffer.concat(chunks)),sha(f.raster.raw));
  const before=f.reads.length;
  const unpinned=await web.call('/api/spatial-asset?'+new URLSearchParams({ref:f.unpinned.id}));
  assert.notEqual(unpinned.status,200);
  assert(!f.reads.slice(before).includes(f.unpinned.id),'HTTP cannot expand owner occurrence pins');
 });
 await t.test('status checks current canonical identity without resolving, native inspection or byte delivery',async()=>{
  const beforeActions=f.actions.length,beforeCalls={...observedCalls},before=f.reads.length;
  const status=await web.call(statusPath(handle.handle));
  assert.equal(status.status,200,status.raw.toString());
  assert.deepEqual(Object.keys(status.value).sort(),['descriptorDigest','expiresAt','handle','schema','scope']);
  assert.equal(status.value.schema,'wls.spatial-asset-status.v1');
  assert.equal(status.value.handle,handle.handle);
  assert.equal(status.value.expiresAt,handle.expiresAt);
  assert.equal(status.value.descriptorDigest,handle.descriptorDigest);
  same(status.value.scope,handle.scope);
  assert.equal(observedCalls.resolve,beforeCalls.resolve);
  assert.equal(observedCalls.bytes,beforeCalls.bytes);
  assert.equal(f.actions.length,beforeActions,'Status never reopens the native receipt');
  assert(f.reads.slice(before).includes(f.points.sourceRef),
   'Status still verifies original canonical identity; it is not a cache permission');
  const repeated=await web.call('/api/spatial-assets');
  assert.equal(repeated.status,200,repeated.raw.toString());
  same(repeated.value,configuredChoices,'Refresh does not renew opaque choice expiry or tokens');
 });
 await t.test('capability defaults off and keys remain local to the issuing server/session',async()=>{
  const disabled=await startWeb(f,f.reader({spatialAssetPins:[]}));
  assert(!disabled.capabilities.includes('retained-spatial-assets'));
  await projection(disabled);assert.notEqual((await disabled.call('/api/spatial-asset?ref='+encodeURIComponent(f.points.run.id))).status,200);
  const noPurpose=await startWeb(f,f.reader(),{purpose:null});
  assert(!noPurpose.capabilities.includes('retained-spatial-assets'));
  const other=await startWeb(f,f.reader());await projection(other);
  const beforeWrongChoice=f.reads.length;
  assert.equal((await other.call('/api/spatial-asset?'+new URLSearchParams({
   choice:configuredChoices.choices[0].choice,
  }))).status,410);
  assert.equal(f.reads.length,beforeWrongChoice,'Foreign token refuses before source or view IO');
  assert.notEqual((await web.call(bytesPath(handle.handle),{token:other.token})).status,200);
  assert.notEqual((await other.call(bytesPath(handle.handle))).status,200);
  assert.equal((await web.call(bytesPath(handle.handle))).status,200,'Wrong-session attempt must not delete owner handle');
  const local=await issue(other,f.points);assert.notEqual(local.handle,handle.handle);
  assert.equal((await other.call(bytesPath(local.handle))).status,200);
  other.resetSession();assert.notEqual((await other.call(bytesPath(local.handle))).status,200);
 });
 await t.test('strict HTTP selectors and Range headers refuse ambiguous or over-budget reads',async()=>{
  const path=bytesPath(rasterHandle.handle);
  for(const range of ['bytes=0-16384','bytes=00-1','bytes=1-0','bytes=-10','bytes=0-','bytes=0-1,4-5','items=0-1','bytes=32768-32768']){
   const response=await web.call(path,{headers:{range}});
   assert.equal(response.status,416,range+': '+response.raw);
   assert.notEqual(response.headers.get('content-type'),'image/tiff');
  }
  const duplicate=await rawGet(web,path,['Range','bytes=0-1','Range','bytes=2-3']);
  assert.equal(duplicate.status,416);
  for(const name of ['if-range','if-match','if-none-match','if-modified-since','if-unmodified-since']){
   const before=f.reads.length;
   const response=await web.call(path,{headers:{[name]:'"fixture-conditional-value"',range:'bytes=0-1'}});
   assert.notEqual(response.status,200);assert.notEqual(response.status,206);
   assert.equal(f.reads.length,before,name+' is rejected before native view/byte reads');
  }
  const beforeDuplicate=f.reads.length;
  assert.equal((await rawGet(web,path,['Range','bytes=0-1','Range','bytes=2-3'])).status,416);
  assert.equal(f.reads.length,beforeDuplicate,'Duplicate Range fields are rejected before native reads');
  for(const query of [
   '/api/spatial-asset?ref='+encodeURIComponent(f.points.run.id)+'&ref='+encodeURIComponent(f.points.run.id),
   path+'&handle='+rasterHandle.handle,
   path+'&url=https%3A%2F%2Fexample.invalid%2Fsource.tif',
   '/api/spatial-assets?ref='+encodeURIComponent(f.points.run.id),
   '/api/spatial-asset?'+new URLSearchParams({ref:f.points.run.id,choice:configuredChoices.choices[0].choice}),
   '/api/spatial-asset?choice='+configuredChoices.choices[0].choice+'&choice='+configuredChoices.choices[0].choice,
   statusPath(handle.handle)+'&handle='+handle.handle,
   statusPath(handle.handle)+'&ref='+encodeURIComponent(f.points.run.id),
  ])assert.notEqual((await web.call(query)).status,200);
  for(const endpoint of ['/api/spatial-assets',statusPath(handle.handle)]){
   const before=f.reads.length;
   assert.equal((await web.call(endpoint,{headers:{range:'bytes=0-1'}})).status,416);
   for(const name of ['if-range','if-match','if-none-match','if-modified-since','if-unmodified-since'])
    assert.notEqual((await web.call(endpoint,{headers:{[name]:'fixture'}})).status,200);
   assert.equal(f.reads.length,before,'Malformed list/status headers perform no native or view reads');
  }
  assert.equal((await web.call('/api/spatial-asset?ref='+encodeURIComponent(f.points.run.id),{headers:{range:'bytes=0-1'}})).status,416);
  assert.notEqual((await web.call(path,{headers:{origin:'https://example.invalid'}})).status,200);
 });
 await t.test('two held asset reads acquire permits before all Ledger access; a third performs none',async()=>{
  const entered=f.stop(),release=f.stop();let held=0;
  f.readHook=async(id,value)=>{
   if(id==='fixture:asset-product-rights'&&held<2){
    held++;if(held===2)entered.resolve();await release.promise;
   }
   return value;
  };
  const first=web.call(bytesPath(handle.handle)),second=web.call(bytesPath(handle.handle));
  try{
   await boundary(entered,first,second);
   const before=f.reads.length,third=await web.call(bytesPath(handle.handle));
   assert.equal(third.status,429,third.raw.toString());
   assert.equal(f.reads.length,before,'Refused capacity cannot run general projection-policy preflight');
   release.resolve();
   for(const response of await Promise.all([first,second])){
    assert.equal(response.status,200,response.raw.toString());assert.deepEqual(response.raw,f.points.raw);
   }
  }finally{release.resolve();f.readHook=null;await Promise.allSettled([first,second]);}
 });
 await t.test('status shares the two acquired permits with byte delivery before every Ledger read',async()=>{
  const entered=f.stop(),release=f.stop();let held=0;
  const beforeActions=f.actions.length,beforeCalls={...observedCalls};
  f.readHook=async(id,value)=>{
   if(id==='fixture:asset-product-rights'&&held<2){
    held++;if(held===2)entered.resolve();await release.promise;
   }
   return value;
  };
  const first=web.call(statusPath(handle.handle)),second=web.call(statusPath(handle.handle));
  try{
   await boundary(entered,first,second);
   const before=f.reads.length,third=await web.call('/api/spatial-assets');
   assert.equal(third.status,429,third.raw.toString());assert.equal(f.reads.length,before);
   release.resolve();
   for(const response of await Promise.all([first,second])){
    assert.equal(response.status,200,response.raw.toString());
    assert.equal(response.value.expiresAt,handle.expiresAt);
   }
   assert.equal(f.actions.length,beforeActions);
   assert.equal(observedCalls.resolve,beforeCalls.resolve);
   assert.equal(observedCalls.bytes,beforeCalls.bytes);
  }finally{release.resolve();f.readHook=null;await Promise.allSettled([first,second]);}
 });
 await t.test('camera changes preserve source scope while cutoff intent and comparison changes revoke handles',async()=>{
  let state=web.state();
  const moved=await web.call('/api/event',{method:'POST',body:{
   schema:'wls.map-event.v1',requestId:'fixture:asset-camera',session:state.session,
   generation:state.generation+1,capability:'view',origin:'web',action:'camera',
   payload:{longitude:1,latitude:1,zoom:2},
  }});
  assert.equal(moved.status,200,moved.raw.toString());
  assert.equal((await web.call(bytesPath(handle.handle))).status,200);
  assert.equal((await web.call(statusPath(handle.handle))).status,200);
  same((await web.call('/api/spatial-assets')).value,configuredChoices);
  state=web.state();
  const changed=await web.call('/api/event',{method:'POST',body:{
   schema:'wls.map-time-event.v1',requestId:'fixture:asset-cutoff',session:state.session,
   generation:state.generation+1,capability:'view',origin:'web',action:'set-cutoff',
   payload:{cutoff:NEXT_VIEW_AT,mode:'system-available-as-of'},
  }});
  assert.equal(changed.status,200,changed.raw.toString());
  assert.notEqual((await web.call(bytesPath(handle.handle))).status,200,'Intent fences bytes before replacement projection finishes');
  const beforeStaleChoice=f.reads.length;
  assert.notEqual((await web.call('/api/spatial-asset?'+new URLSearchParams({
   choice:configuredChoices.choices[0].choice,
  }))).status,200);
  assert.equal(f.reads.length,beforeStaleChoice,'Cutoff intent invalidates selection before resolver entry');
  const loaded=await projection(web,NEXT_VIEW_AT);
  assert.equal(loaded.comparisonProjection.id,handle.scope.projection.projectionId);
  handle=await issue(web,f.points);rasterHandle=await issue(web,f.raster);
  assert.equal(handle.scope.comparison.projectionId,loaded.comparisonProjection.id);
 });
 await t.test('session expiration refuses an already cached source',async()=>{
  let wall=NOW;const short=await startWeb(f,f.reader(),{clock:()=>wall,sessionTtlMs:1000});
  await projection(short);const h=await issue(short,f.points);
  assert.equal((await short.call(bytesPath(h.handle))).status,200);
  wall+=1000;
  assert.notEqual((await short.call(bytesPath(h.handle))).status,200);
 });
 await t.test('cache cannot mask changed native source bytes',async()=>{
  assert.equal((await web.call(bytesPath(rasterHandle.handle))).status,200);
  f.readHook=async(id,value)=>{
   if(id!==f.raster.sourceRef)return value;
   const bytes=Buffer.from(value.bytes);bytes[bytes.length-1]^=1;return {...value,bytes};
  };
  try{
   const response=await web.call(bytesPath(rasterHandle.handle));
   assert.notEqual(response.status,200);assert.notEqual(response.headers.get('content-type'),'image/tiff');
  }finally{f.readHook=null;}
  await projection(web,NEXT_VIEW_AT);handle=await issue(web,f.points);rasterHandle=await issue(web,f.raster);
 });
 await t.test('request-rights expiry during an awaited fresh check refuses already cached bytes',async()=>{
  const expiring=await startWeb(f,f.reader());await projection(expiring);const h=await issue(expiring,f.expiry);
  assert.equal(h.expiresAt,new Date(NOW+1000).toISOString(),
   'Advertised handle expiry is clipped to the actual request grant');
  assert.equal((await expiring.call(bytesPath(h.handle))).status,200);
  const entered=f.stop(),release=f.stop();let held=false;
  f.readHook=async(id,value)=>{
   if(id===f.expiry.requestQ&&!held){held=true;entered.resolve();await release.promise;}
   return value;
  };
  const pending=expiring.call(bytesPath(h.handle));
  try{
   await boundary(entered,pending);t.mock.timers.setTime(NOW+1000);release.resolve();
   const response=await pending;
   assert.equal(response.status,403,response.raw.toString());assert.equal(response.value.code,'access-revoked');
   assert.equal(expiring.state().projectionId,'unavailable');assert.deepEqual(expiring.state().layers,[]);
  }finally{release.resolve();f.readHook=null;await pending;}
  // No test rewinds the rights clock after this actual expiry.
 });
 await t.test('fresh transitive and source revocations block held/cache reads and clear visible projection',async()=>{
  // Existing projection guards deliberately reject any changed policy epoch.
  // Reopen the surviving current view before testing the next independent grant.
  await projection(web,NEXT_VIEW_AT);handle=await issue(web,f.points);
  assert.equal((await web.call(bytesPath(handle.handle))).status,200);
  const entered=f.stop(),release=f.stop();let held=false;
  f.readHook=async(id,value)=>{
   if(id===f.points.leafQ&&!held){held=true;entered.resolve();await release.promise;}
   return value;
  };
  const pending=web.call(bytesPath(handle.handle));
  try{
   await boundary(entered,pending);
   await f.revoke('fixture:asset-leaf-revoked',f.points.leafQ);
   release.resolve();const response=await pending;
   assert.equal(response.status,403,response.raw.toString());assert.equal(response.value.code,'access-revoked');
   assert.equal(web.state().projectionId,'unavailable');
  }finally{release.resolve();f.readHook=null;await pending;}
  await projection(web,NEXT_VIEW_AT);rasterHandle=await issue(web,f.raster);
  assert.equal((await web.call(bytesPath(rasterHandle.handle))).status,200);
  await f.revoke('fixture:asset-source-revoked',f.raster.sourceQ);
  const response=await web.call(bytesPath(rasterHandle.handle));
  assert.equal(response.status,403,response.raw.toString());assert.equal(response.value.code,'access-revoked');
  assert.deepEqual(web.state().layers,[]);
 });
 assert.equal((await f.ledger.list()).length,f.nativeCount+2,'Delivery writes no journal; only two explicit test revocations were admitted');
 assert(f.actions.includes('inspect-spatial-source-occurrence'),'Actual sealed spatial occurrence inspection was used');
 assert(f.actions.every(action=>!['analyze','analyze-scientific'].includes(action)),'Read-only delivery never reruns source computation');
});
