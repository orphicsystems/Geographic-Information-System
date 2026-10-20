import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {createRetainedSpatialAssets,spatialAssetReadLimits as limits} from '../services/query-api/spatial-assets.mjs';
import {QueryError} from '../services/query-api/query.mjs';

// These tests exercise refusal boundaries before canonical reads. Real retained
// fixtures separately establish successful original query and occurrence reads.
const PURPOSE='fixture:spatial-asset-binding';
const PROJECTION='fixture:spatial-projection';
const CUTOFF='2026-10-19T04:00:00Z';
const occurrence=n=>'wls:ncp:execution-'+n.toString(16).padStart(32,'0');
const pin=(changes={})=>({
 projectionRef:PROJECTION,product:'corridor',purpose:PURPOSE,
 occurrenceRefs:[occurrence(1)],...changes,
});
const scope=(changes={})=>({
 purpose:PURPOSE,
 projection:{product:'corridor',cutoff:CUTOFF,projectionId:'recorded-projection:fixture',
  projectionRef:PROJECTION,dataMode:'recorded'},
 comparison:null,...changes,
});
const queryLookalike=()=>({
 schemaId:'wls.ProjectionEnvelope.v2',schemaVersion:'2.0.0',
 id:'recorded-projection:fixture',dataMode:'recorded',canonicalAdmission:true,
 admissionRef:PROJECTION,cutoff:CUTOFF,rows:[],
 parameters:[{name:'product',value:'corridor'}],
});
const code=expected=>error=>{
 assert(error instanceof QueryError);
 assert.equal(error.code,expected);
 return true;
};
function noReads(t){
 const attempts=[];
 t.after(()=>assert.deepEqual(attempts,[],'Refusal must precede every Ledger operation'));
 const ledger=Object.freeze({
  async read(...args){attempts.push(['read',...args]);throw Error('Unexpected Ledger read');},
  async list(...args){attempts.push(['list',...args]);throw Error('Unexpected Ledger inventory');},
 });
 return ledger;
}
function noAuthorization(t){
 let calls=0;
 t.after(()=>assert.equal(calls,0,'Refusal must precede the trusted view callback'));
 return async()=>{calls++;throw Error('Unexpected trusted view authorization');};
}
const reader=(ledger,changes={})=>recordedReader(ledger,{
 projectionRefs:{corridor:PROJECTION},purpose:PURPOSE,spatialAssetPins:[pin()],...changes,
});

test('spatial assets default to no owner pins, including explicit empty occurrence lists',async t=>{
 const ledger=noReads(t);
 for(const options of [
  {projectionRefs:{}},
  {projectionRefs:{corridor:PROJECTION},purpose:PURPOSE},
  {projectionRefs:{corridor:PROJECTION},purpose:PURPOSE,spatialAssetPins:[]},
  {projectionRefs:{corridor:PROJECTION},purpose:PURPOSE,spatialAssetPins:[pin({occurrenceRefs:[]})]},
  {projectionRefs:{corridor:PROJECTION},purpose:PURPOSE,
   spatialAssetPins:[{projectionRef:PROJECTION,product:'corridor',purpose:PURPOSE}]},
 ]){
  const value=recordedReader(ledger,options);
  assert.equal(value.hasSpatialAssetPins,false);
  await assert.rejects(value.spatialAssetContext(
   {current:queryLookalike(),comparison:null,purpose:PURPOSE},occurrence(1)),code('unavailable'));
  await assert.rejects(value.spatialAssetChoices(
   {current:queryLookalike(),comparison:null,purpose:PURPOSE}),code('unavailable'));
 }
});

test('the owner-pin capability is readonly and survives a lexical reader wrapper',async t=>{
 const value=reader(noReads(t)),wrapped={...value};
 assert.equal(value.hasSpatialAssetPins,true);
 assert.equal(wrapped.hasSpatialAssetPins,true);
 const property=Object.getOwnPropertyDescriptor(value,'hasSpatialAssetPins');
 assert.equal(property.enumerable,true);assert.equal(property.set,undefined);
 assert.throws(()=>{value.hasSpatialAssetPins=false;},TypeError);
 for(const method of ['spatialAssetChoices','spatialAssetContext','authorizeSpatialAsset','spatialAssetBytes'])
  assert.equal(wrapped[method],value[method]);
 await assert.rejects(wrapped.spatialAssetContext(
  {current:queryLookalike(),comparison:null,purpose:PURPOSE},occurrence(1)),code('rights-blocked'));
});

test('owner pins require a trusted view callback and a closed bounded schema',t=>{
 const ledger=noReads(t),authorizeView=noAuthorization(t);
 assert.throws(()=>createRetainedSpatialAssets(ledger),code('unavailable'));
 for(const pins of [
  null,{},[null],[{}],[pin({unexpected:true})],
  [pin({product:'unknown'})],[pin({projectionRef:''})],[pin({purpose:' '})],
  [pin({purpose:'x\0y'})],[pin({projectionRef:'é'.repeat(129)})],
  [pin({occurrenceRefs:'all'})],[pin({occurrenceRefs:[PROJECTION]})],
  [pin({occurrenceRefs:[occurrence(1),occurrence(1)]})],
  [pin(),pin()],
 ]){
  assert.throws(()=>createRetainedSpatialAssets(ledger,{pins,authorizeView}),code('malformed'));
 }
});

test('owner pin and occurrence quotas are enforced before any read',t=>{
 const ledger=noReads(t),authorizeView=noAuthorization(t);
 const refs=length=>Array.from({length},(_,i)=>occurrence(i+1));
 assert.throws(()=>createRetainedSpatialAssets(ledger,{
  pins:Array.from({length:limits.pins+1},(_,i)=>pin({projectionRef:'fixture:p'+i,occurrenceRefs:[]})),
  authorizeView,
 }),code('malformed'));
 assert.throws(()=>createRetainedSpatialAssets(ledger,{
  pins:[pin({occurrenceRefs:refs(limits.occurrencesPerPin+1)})],authorizeView,
 }),code('malformed'));
 assert.throws(()=>createRetainedSpatialAssets(ledger,{
  pins:Array.from({length:9},(_,i)=>pin({projectionRef:'fixture:p'+i,occurrenceRefs:refs(16)})),
  authorizeView,
 }),code('limit-exceeded'));
 // Each reference/purpose is individually bounded; escaped JSON wire bytes
 // still exceed the constructor's aggregate configuration budget.
 assert.throws(()=>createRetainedSpatialAssets(ledger,{
  pins:Array.from({length:16},(_,i)=>pin({
   projectionRef:'\x01'.repeat(255)+i.toString(16),purpose:'\x02'.repeat(256),occurrenceRefs:[],
  })),authorizeView,
 }),code('malformed'));
 assert.doesNotThrow(()=>createRetainedSpatialAssets(ledger,{
  pins:Array.from({length:16},(_,i)=>pin({projectionRef:'fixture:p'+i,occurrenceRefs:refs(8)})),
  authorizeView,
 }));
});

test('recorded readers reject pins outside their exact projection, product or purpose',t=>{
 const ledger=noReads(t);
 for(const changes of [
  {purpose:undefined},
  {purpose:'fixture:another-purpose'},
  {projectionRefs:{}},
  {projectionRefs:{corridor:'fixture:another-projection'}},
  {spatialAssetPins:[pin({product:'materials'})]},
  {spatialAssetPins:[pin({purpose:'fixture:another-purpose'})]},
 ]){
  assert.throws(()=>reader(ledger,changes),code('rights-blocked'));
 }
});

test('an omitted or unpinned occurrence never reaches view authorization or Ledger',async t=>{
 const ledger=noReads(t),authorizeView=noAuthorization(t);
 for(const pins of [undefined,[],[pin({occurrenceRefs:[]})],[pin()]]){
  const backend=createRetainedSpatialAssets(ledger,{pins,authorizeView});
  for(const ref of [undefined,occurrence(2),'https://example.invalid/source']){
   await assert.rejects(backend.resolve(scope(),ref,{viewAuthorization:Object.freeze({})}),
    code('unavailable'));
  }
 }
});

test('backend owner pins snapshot configuration and bind the complete owner scope',async t=>{
 const ledger=noReads(t),authorizeView=noAuthorization(t),configured=pin();
 const backend=createRetainedSpatialAssets(ledger,{pins:[configured],authorizeView});
 configured.occurrenceRefs.push(occurrence(2));
 configured.projectionRef='fixture:changed';
 configured.purpose='fixture:changed';
 for(const [view,ref] of [
  [scope(),occurrence(2)],
  [scope({purpose:'fixture:another-purpose'}),occurrence(1)],
  [scope({projection:{...scope().projection,projectionRef:'fixture:another-projection'}}),occurrence(1)],
  [scope({projection:{...scope().projection,product:'materials'}}),occurrence(1)],
 ]){
  await assert.rejects(backend.resolve(view,ref,{viewAuthorization:Object.freeze({})}),code('unavailable'));
 }
});

test('lookalike recorded projections cannot replace original query object identity',async t=>{
 const value=reader(noReads(t)),lookalike=queryLookalike();
 for(const current of [lookalike,structuredClone(lookalike),Object.freeze({...lookalike}),
  {...lookalike,dataMode:'synthetic-main',canonicalAdmission:false},null,{}]){
  await assert.rejects(value.spatialAssetContext(
   {current,comparison:null,purpose:PURPOSE},occurrence(1)),code('rights-blocked'));
  await assert.rejects(value.spatialAssetChoices(
   {current,comparison:null,purpose:PURPOSE}),code('rights-blocked'));
 }
 for(const input of [
  {current:lookalike,purpose:PURPOSE},
  {current:lookalike,comparison:null,purpose:'fixture:another-purpose'},
  {current:lookalike,comparison:null,purpose:PURPOSE,projectionRef:PROJECTION},
 ]){
  await assert.rejects(value.spatialAssetContext(input,occurrence(1)),code('rights-blocked'));
  await assert.rejects(value.spatialAssetChoices(input),code('rights-blocked'));
 }
});

test('empty frozen object shape is not an opaque delivery authorization',async t=>{
 const ledger=noReads(t),value=reader(ledger);
 const backend=createRetainedSpatialAssets(ledger,{pins:[pin()],authorizeView:noAuthorization(t)});
 const descriptor={schema:'wls.retained-spatial-source-asset.v1'};
 for(const authorization of [Object.freeze({}),Object.freeze(Object.create(null)),
  structuredClone(Object.freeze({})),Object.freeze({allowed:true}),Object.freeze([]),null]){
  await assert.rejects(value.authorizeSpatialAsset(scope(),descriptor,authorization),code('rights-blocked'));
  await assert.rejects(value.spatialAssetBytes(scope(),descriptor,authorization,{maxBytes:32768}),code('rights-blocked'));
  await assert.rejects(value.authorizeDelivery(authorization),code('rights-blocked'));
  await assert.rejects(backend.authorize(scope(),descriptor,authorization),code('rights-blocked'));
  await assert.rejects(backend.readBytes(scope(),descriptor,authorization,{maxBytes:32768}),code('rights-blocked'));
 }
});

test('backend resolve rejects malformed host options before authorization or reads',async t=>{
 const ledger=noReads(t),backend=createRetainedSpatialAssets(ledger,{
  pins:[pin()],authorizeView:noAuthorization(t),
 });
 const viewAuthorization=Object.freeze({});
 for(const options of [
  null,[],{}, {viewAuthorization,extra:true},{viewAuthorization,maxBytes:32768},
  {viewAuthorization,signal:{}},{viewAuthorization,signal:'aborted'},
  {viewAuthorization,deadline:Infinity},{viewAuthorization,deadline:NaN},
  {viewAuthorization,deadline:-1},{viewAuthorization,deadline:'3000'},
 ]){
  await assert.rejects(backend.resolve(scope(),occurrence(1),options),code('malformed'));
  await assert.rejects(backend.choices(scope(),options),code('malformed'));
 }
 for(const key of [{},Object.freeze({scope:scope()}),Object.freeze([]),null]){
  await assert.rejects(backend.resolve(scope(),occurrence(1),{viewAuthorization:key}),code('rights-blocked'));
  await assert.rejects(backend.choices(scope(),{viewAuthorization:key}),code('rights-blocked'));
 }
});

test('expired deadlines and aborted reads stop before the trusted view callback',async t=>{
 const ledger=noReads(t),backend=createRetainedSpatialAssets(ledger,{
  pins:[pin()],authorizeView:noAuthorization(t),
 });
 const viewAuthorization=Object.freeze({}),controller=new AbortController();
 controller.abort();
 await assert.rejects(backend.resolve(scope(),occurrence(1),
  {viewAuthorization,signal:controller.signal}),code('unavailable'));
 await assert.rejects(backend.choices(scope(),
  {viewAuthorization,signal:controller.signal}),code('unavailable'));
 await assert.rejects(backend.resolve(scope(),occurrence(1),
  {viewAuthorization,deadline:0}),code('limit-exceeded'));
 await assert.rejects(backend.choices(scope(),
  {viewAuthorization,deadline:0}),code('limit-exceeded'));
});

test('reader asset adapters reject malformed options before checking opaque bindings',async t=>{
 const value=reader(noReads(t)),authorization=Object.freeze({}),descriptor={};
 for(const options of [null,[],{unknown:true},{signal:{}},{deadline:Infinity},{deadline:-1}]){
  await assert.rejects(value.spatialAssetContext(
   {current:queryLookalike(),comparison:null,purpose:PURPOSE},occurrence(1),options),code('malformed'));
  await assert.rejects(value.spatialAssetChoices(
   {current:queryLookalike(),comparison:null,purpose:PURPOSE},options),code('malformed'));
  await assert.rejects(value.authorizeSpatialAsset(scope(),descriptor,authorization,options),code('malformed'));
  await assert.rejects(value.spatialAssetBytes(scope(),descriptor,authorization,options),code('malformed'));
 }
});

test('trusted view reads consume the backend aggregate budget before underlying read 257',async()=>{
 const bytes=Buffer.from('Authored read-budget fixture');
 const artifactDigest='sha256:'+createHash('sha256').update(bytes).digest('hex');
 const ref='fixture:spatial-view-budget',viewAuthorization=Object.freeze({});
 let reads=0,authorizations=0;
 const ledger=Object.freeze({
  async read(id){
   assert.equal(id,ref);reads++;
   return {bytes,row:{recordId:id,predicate:'fixture:read-budget',
    data:{candidate:{provenance:{artifactDigest}}}}};
  },
  async list(){assert.fail('This read-count regression does not inventory Ledger');},
 });
 const backend=createRetainedSpatialAssets(ledger,{
  pins:[pin()],
  async authorizeView(key,view,options,readLedger){
   authorizations++;
   assert.equal(key,viewAuthorization);assert.deepEqual(structuredClone(view),scope());
   assert(options.signal instanceof AbortSignal);assert(Number.isFinite(options.deadline));
   assert.notEqual(readLedger,ledger);
   assert(Object.isFrozen(readLedger));
   assert.equal(typeof readLedger.read,'function');assert.equal(typeof readLedger.list,'function');
   // This is the same wrapper used by the source resolver. The first 256
   // callback reads are accepted; attempt 257 must fail before host Ledger IO.
   for(let i=0;i<=limits.readCalls;i++)await readLedger.read(ref);
   assert.fail('The aggregate backend read budget was reset or bypassed');
  },
 });
 await assert.rejects(backend.resolve(scope(),occurrence(1),{viewAuthorization}),error=>{
  assert(error instanceof QueryError);assert.equal(error.code,'limit-exceeded');
  assert.equal(error.message,'Asset read count budget exceeded');
  return true;
 });
 assert.equal(authorizations,1);
 assert.equal(reads,256);
 assert.equal(reads,limits.readCalls);
});

// Configured choice listing needs original view authorization, but must not
// inspect any source/native receipt or silently union comparison/product pins.
// This projection-only host throws on every other byte read and inventory call.
function choicesHost(t,{configured=[pin()],authorize}={}){
 const reads=[],calls=[],viewAuthorization=Object.freeze({});
 const at='2026-10-19T01:00:00Z',inputCutoff='2026-10-19T02:00:00Z';
 const ledger=Object.freeze({
  async read(id){
   reads.push(id);
   assert([PROJECTION,'fixture:comparison','fixture:unconfigured'].includes(id),
    'Choice discovery must not read a source, request, occurrence or native receipt');
   const bytes=Buffer.from(JSON.stringify({
    schema:'wls.recorded-projection.v2',product:'corridor',inputCutoff,
   }));
   return {bytes,row:{recordId:id,predicate:'wls:recorded-projection',
    data:{candidate:{sourceTime:at,knownAt:at,provenance:{
     capturedAt:at,artifactDigest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),
    },assertion:{metadata:{product:'corridor',purpose:PURPOSE,inputCutoff}}},
    ruling:{ruledAt:at}}}};
  },
  async list(){assert.fail('No broad occurrence inventory is used for configured choices');},
 });
 const backend=createRetainedSpatialAssets(ledger,{pins:configured,
  async authorizeView(key,view,options,readLedger){
   assert.equal(key,viewAuthorization);assert.notEqual(readLedger,ledger);
   assert(options.signal instanceof AbortSignal);assert(Number.isFinite(options.deadline));
   calls.push(structuredClone(view));
   return authorize?authorize(calls.length,view):{validUntil:Date.now()+60000};
  },
 });
 return {backend,reads,calls,viewAuthorization};
}

test('choice associations use only exact primary pins and preserve private configuration order',async t=>{
 const primary=pin({occurrenceRefs:[occurrence(2),occurrence(1)]});
 const comparisonPin=pin({projectionRef:'fixture:comparison',occurrenceRefs:[occurrence(3)]});
 const h=choicesHost(t,{configured:[primary,comparisonPin]});
 primary.occurrenceRefs.push(occurrence(4));
 const view=scope({comparison:{...scope().projection,projectionRef:'fixture:comparison'}});
 const listed=await h.backend.choices(view,{viewAuthorization:h.viewAuthorization});
 assert.deepEqual(listed.occurrenceRefs,[occurrence(2),occurrence(1)]);
 assert.deepEqual(structuredClone(listed.scope),view);assert(Object.isFrozen(listed.occurrenceRefs));
 assert.deepEqual(h.calls,[view,view],'Both view fences retain the full comparison scope');
 assert.deepEqual(h.reads,[PROJECTION],'Only original primary projection bytes are inspected');
 const absent=scope({projection:{...scope().projection,projectionRef:'fixture:unconfigured'}});
 const empty=await h.backend.choices(absent,{viewAuthorization:h.viewAuthorization});
 assert.deepEqual(empty.occurrenceRefs,[],
  'Empty exact configuration does not discover other same-product occurrences');
 assert.deepEqual(h.reads,[PROJECTION,'fixture:unconfigured']);
});

test('choice listing intersects an earlier view grant after a later successful fence',async t=>{
 const now=Date.parse('2026-10-20T12:00:00Z');
 t.mock.timers.enable({apis:['Date'],now});
 const h=choicesHost(t,{authorize:call=>{
  if(call===1)return {validUntil:now+1};
  t.mock.timers.setTime(now+1);return {validUntil:Number.MAX_SAFE_INTEGER};
 }});
 await assert.rejects(h.backend.choices(scope(),{viewAuthorization:h.viewAuthorization}),code('rights-blocked'));
 assert.equal(h.calls.length,2);assert.deepEqual(h.reads,[PROJECTION]);
});

test('a failed final view fence returns no configured association list',async t=>{
 const h=choicesHost(t,{authorize:call=>{
  if(call===2)throw new QueryError('rights-blocked','Fixture comparison access revoked');
  return {validUntil:Date.now()+60000};
 }});
 await assert.rejects(h.backend.choices(scope(),{viewAuthorization:h.viewAuthorization}),code('rights-blocked'));
 assert.equal(h.calls.length,2);assert.deepEqual(h.reads,[PROJECTION]);
});
