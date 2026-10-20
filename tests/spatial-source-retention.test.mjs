/** Authored technical fixtures: these permissions and samples qualify no real source. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {fileURLToPath} from 'node:url';
import {openLedger,documentRequest,sha} from '../adapters/persistent-ledger.mjs';
import {digest} from '../contracts/codec.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {
 prepareRetainedSpatialSource,resolveRetainedSpatialSource,reopenRetainedSpatialSource,
 retainedSpatialLimits,
} from '../services/pipeline/spatial-source.mjs';
import {makeRetainedGray8Tiff,expectedGray8Window,tiffTagOffset} from './support/retained_spatial_fixture.mjs';

const at='2026-10-19T00:00:00Z',cutoff='2026-10-19T01:00:00Z';
const now='2026-10-20T12:00:00Z',purpose='fixture-retained-spatial-inspection';
const authority='fixture:spatial-author';
const conditions=['Authored Point/TIFF lifecycle fixture only; no source license or physical-truth qualification.'];
const product='corridor';
const point=(id,coordinates,properties={label:id})=>({type:'Feature',id,geometry:{type:'Point',coordinates},properties});
const points=()=>({type:'FeatureCollection',features:[
 point('east',[170,-0],{label:'East',secret:'not selected',signed:-0}),
 point('west',[-170,10],{label:'West',secret:'not selected',signed:-0}),
 point('middle',[0,0],{label:'Middle'}),
]});
const bytes=value=>Buffer.isBuffer(value)?Buffer.from(value):Buffer.from(jsonWire(value));
const output=run=>run.occurrence.result.data.nativeOutput.nativeResult;
const windowEnvelope=raw=>Buffer.concat([
 Buffer.from('{"action":"inspect-spatial-source-occurrence","occurrence":'),raw,Buffer.from('}'),
]);

function fixtureDocuments(doc){
 async function add(name,options={}){
  const sourceRef='fixture:'+name+':source',inputRef='fixture:'+name+':request';
  const sourceQ='fixture:'+name+':source-rights',requestQ='fixture:'+name+':request-rights';
  const sourceId='fixture:'+name+':source-author',requestId='fixture:'+name+':request-author';
  const raw=bytes(options.raw??options.source??points());
  const operation=options.operation??'wls.geo.read-features.v1';
  const raster=operation==='wls.geo.read-raster-window.v1';
  const request={
   schema:'wls.retained-spatial-request.v1',operation,purpose,cutoff,sourceRef,sourceDigest:sha(raw),
   crs:'EPSG:4326',verticalDatum:null,
   parameters:options.parameters??(raster?{level:0,window:[15,15,2,2]}:{bbox:[170,-10,-170,10],fields:['label','signed']}),
   ...options.request,
  };
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',
   reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  for(const [ref,id,recordRef,rights] of [
   [sourceQ,sourceId,sourceRef,options.sourceRights??{}],
   [requestQ,requestId,inputRef,options.requestRights??{}],
  ]){
   await doc(ref,'wls:rights-qualification',{
    sourceId:id,recordRefs:[recordRef],allowedProducts:[product],allowedPurposes:[purpose],
    gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[
     action,{...gate,...rights.gate,...rights.gates?.[action]},
    ])),...rights.qualification,
   },{},rights.at??at);
  }
  await doc(sourceRef,options.sourceKind??'wls:scientific-artifact',raw,{
   purpose,mediaType:raster?'image/tiff':'application/geo+json',
   accessBinding:{qualificationRef:sourceQ,sourceId},inputRefs:[],
   ...options.sourceMetadata,
  },options.sourceAt??at);
  await doc(inputRef,options.requestKind??'wls:scientific-input',options.requestRaw??request,{
   purpose,accessBinding:{qualificationRef:requestQ,sourceId:requestId},inputRefs:[sourceRef],
   ...options.requestMetadata,
  },options.requestAt??at);
  return {inputRef,sourceRef,sourceQ,requestQ,request,raw,
   args:{inputRef,product,cutoff,authority,conditions},
   resolveArgs:{inputRef,product,cutoff}};
 }
 return {add};
}

async function nativeFixture(t){
 t.mock.timers.enable({apis:['Date'],now:Date.parse(now)});
 const root=await mkdtemp('/tmp/wls-spatial-source-');let ledger=await openLedger(root);
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{
  id,kind,bytes:bytes(value),metadata,publishedAt:time,capturedAt:time,availableAt:time,
  ruledAt:time,authority,conditions,rightsDecision:'PERMITTED',
 });
 t.after(async()=>{await ledger.close();await rm(root,{recursive:true,force:true});});
 await doc('fixture:terms','wls:source-terms',{scope:'Author-owned technical test input only.'});
 return {get ledger(){return ledger;},doc,...fixtureDocuments(doc),
  async restart(){await ledger.close();ledger=await openLedger(root);},
 };
}

/** Preflight-only cases use explicit immutable fixture rows, never native result substitutes. */
async function memoryFixture(t){
 t.mock.timers.enable({apis:['Date'],now:Date.parse(now)});
 const records=new Map();
 const doc=async(id,kind,value,metadata={},time=at)=>{
  const raw=bytes(value),request=documentRequest({id,kind,bytes:raw,metadata,
   publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,
   rightsDecision:'PERMITTED'});
  records.set(id,{bytes:raw,row:{recordId:id,predicate:kind,data:{
   candidate:request.candidate,ruling:{ruledAt:time},
  }}});
 };
 const ledger={
  async read(id){const item=records.get(id);if(!item)throw Error('FIXTURE_MISSING:'+id);return item;},
  async list(){return [...records].map(([id,r])=>({id,kind:r.row.predicate,
   availableAt:r.row.data.candidate.knownAt,admittedAt:r.row.data.ruling.ruledAt}));},
  async admit(){assert.fail('Read-only preflight admitted a record');},
 };
 await doc('fixture:terms','wls:source-terms',{scope:'Memory-only authored preflight fixture.'});
 return {ledger,records,doc,...fixtureDocuments(doc)};
}

async function assertWireAndReopen(f,run){
 const retained=await f.ledger.read(run.id),count=(await f.ledger.list()).length;
 assert.ok(retained.bytes.length<=1048576,'Original sealed native occurrence fits the global byte limit');
 assert.ok(windowEnvelope(retained.bytes).length<=1048576,'Original bytes plus the inspection envelope fit');
 const readOnly={...f.ledger,admit:async()=>assert.fail('Reopen admitted an occurrence')};
 const reopened=await reopenRetainedSpatialSource(readOnly,{id:run.id,product,purpose});
 assert.equal(reopened.occurrence.execution.execution_id,run.occurrence.execution.execution_id);
 assert.equal(reopened.occurrence.result?.result_id,run.occurrence.result?.result_id);
 assert.equal(reopened.occurrence.execution.record_digest,run.occurrence.execution.record_digest);
 assert.equal(reopened.artifactDigest,sha(retained.bytes));
 assert.equal(digest(reopened.occurrence),digest(run.occurrence));
 assert.equal((await f.ledger.list()).length,count);
 return retained.bytes.length;
}

test('all retained spatial operations preserve original sources, native identities and restart reads',{timeout:60000},async t=>{
 const f=await nativeFixture(t);
 const source=await f.add('features');
 const first=await prepareRetainedSpatialSource(f.ledger,source.args);
 assert.equal(first.status,'completed',JSON.stringify(first.occurrence));
 const native=output(first);
 assert.equal(native.schema,'wls.geospatial-source-result.v1');
 assert.equal(native.inputDigestCodec,'wls-canonical-v1');
 assert.equal(native.inputRef,source.sourceRef);
 assert.equal(native.inputDigest,digest({operation:source.request.operation,
  ...first.occurrence.execution.parameters.payload}));
 assert.deepEqual(native.result.features.map(f=>f.id),['east','west']);
 assert.equal(native.result.sourceFeatureCount,3);
 assert.equal(native.result.returnedFeatureCount,2);
 assert.equal(Object.hasOwn(native.result.features[0].properties,'secret'),false);
 assert.ok(Object.is(native.result.features[0].geometry.coordinates[1],-0));
 assert.ok(Object.is(native.result.features[0].properties.signed,-0));
 assert.deepEqual(first.occurrence.recording.metadata.provenance.artifactRefs,[source.inputRef,source.sourceRef]);
 assert.equal(sha((await f.ledger.read(source.sourceRef)).bytes),sha(source.raw));
 const second=await prepareRetainedSpatialSource(f.ledger,source.args);
 assert.notEqual(second.id,first.id,'Explicit replay gets a new native occurrence');
 const inspect=await f.add('inspect',{operation:'wls.geo.inspect-source.v1'});
 assert.equal(output(await prepareRetainedSpatialSource(f.ledger,inspect.args)).result.returnedFeatureCount,2);
 const empty=await f.add('empty',{source:{type:'FeatureCollection',features:[]}});
 const emptyRun=await prepareRetainedSpatialSource(f.ledger,empty.args);
 assert.deepEqual(output(emptyRun).result.features,[]);
 const raster=await f.add('raster',{raw:makeRetainedGray8Tiff(),operation:'wls.geo.read-raster-window.v1'});
 const rasterRun=await prepareRetainedSpatialSource(f.ledger,raster.args),r=output(rasterRun).result;
 assert.deepEqual(r.bands,[expectedGray8Window([15,15,2,2])]);
 assert.deepEqual(r.decodedTileIndices,[0,1,2,3]);
 assert.equal(r.sourceDigest,sha(raster.raw));
 assert.deepEqual(r.sourceDimensions,[32,32]);
 assert.equal(r.overviewLevel,0);
 const count=(await f.ledger.list()).length;await f.restart();
 await assertWireAndReopen(f,first);await assertWireAndReopen(f,rasterRun);
 assert.equal((await f.ledger.list()).length,count);
 await assert.rejects(reopenRetainedSpatialSource(f.ledger,{id:first.id,product,purpose:'other'}),/REOPEN_RECORD_SCOPE/);
 await assert.rejects(reopenRetainedSpatialSource(f.ledger,{id:first.id,product:'materials',purpose}),/REOPEN_RECORD_SCOPE/);
});

test('maximum source-byte, Point escaping and TIFF window profiles fit actual sealed native transport',{timeout:60000},async t=>{
 const f=await nativeFixture(t),L=retainedSpatialLimits;
 assert.equal(L.sourceBytes,32768);assert.equal(L.idBytes,64);
 assert.equal(L.keyBytes,32);assert.equal(L.scalarBytes,64);
 const pad=raw=>{
  assert.ok(raw.length<=L.sourceBytes,'Maximum profile fixture must fit before padding');
  return Buffer.concat([raw,Buffer.alloc(L.sourceBytes-raw.length,32)]);
 };
 // Each bound is reached jointly where the source byte cap permits it. The
 // escaped fixture stresses serializer expansion; the dense fixture reaches
 // the feature/property counts. Padding remains part of the retained source.
 const escapedKeys=Array.from({length:8},(_,i)=>String(i)+'\u0001'.repeat(31));
 const escaped={type:'FeatureCollection',features:Array.from({length:6},(_,i)=>point(
  String(i)+'\u0001'.repeat(63),[179,-0],
  Object.fromEntries(escapedKeys.map(k=>[k,'\u0001'.repeat(64)])),
 ))};
 const denseKeys=Array.from({length:16},(_,i)=>String(i).padStart(2,'0')+'k'.repeat(30));
 const dense={type:'FeatureCollection',features:Array.from({length:16},(_,i)=>point(
  String(i).padStart(2,'0')+'i'.repeat(62),[179,-0],
  Object.fromEntries(denseKeys.map(k=>[k,'\u0001\u0002'+'v'.repeat(62)])),
 ))};
 for(const [name,source,fields] of [['escaped',escaped,escapedKeys],['dense',dense,denseKeys.slice(0,8)]]){
  const entry=await f.add(name,{raw:pad(bytes(source)),parameters:{bbox:[170,-10,-170,10],fields}});
  assert.equal(entry.raw.length,L.sourceBytes);
  const run=await prepareRetainedSpatialSource(f.ledger,entry.args);
  assert.equal(run.status,'completed',JSON.stringify(run.occurrence));
  assert.equal(output(run).result.features.length,source.features.length);
  const size=await assertWireAndReopen(f,run),retained=await f.ledger.read(run.id);
  t.diagnostic(JSON.stringify({profile:name,sourceBytes:entry.raw.length,
   nativeResultBytes:run.occurrence.result.data.nativeOutput.nativeOutputBytesHex.length/2,
   occurrenceBytes:size,inspectionEnvelopeBytes:windowEnvelope(retained.bytes).length}));
 }
 const window=[56,56,16,16];
 const raster=await f.add('max-tiff',{
  raw:makeRetainedGray8Tiff({width:128,height:128,tileWidth:32,tileHeight:32,padTo:L.sourceBytes}),
  operation:'wls.geo.read-raster-window.v1',parameters:{level:0,window},
 });
 assert.equal(raster.raw.length,L.sourceBytes);
 const run=await prepareRetainedSpatialSource(f.ledger,raster.args);
 assert.equal(run.status,'completed',JSON.stringify(run.occurrence));
 assert.deepEqual(output(run).result.bands,[expectedGray8Window(window)]);
 assert.equal(output(run).result.bands[0].length,L.windowPixels);
 const size=await assertWireAndReopen(f,run),retained=await f.ledger.read(run.id);
 t.diagnostic(JSON.stringify({profile:'max-tiff',sourceBytes:raster.raw.length,
  nativeResultBytes:run.occurrence.result.data.nativeOutput.nativeOutputBytesHex.length/2,
  occurrenceBytes:size,inspectionEnvelopeBytes:windowEnvelope(retained.bytes).length}));
});

test('closed Point/request profiles refuse malformed or over-budget inputs before execution',async t=>{
 const f=await memoryFixture(t),valid=points();
 const mutate=fn=>{const value=structuredClone(valid);fn(value);return value;};
 const cases=[
  ['foreign collection',{source:{...valid,crs:{type:'name',properties:{name:'EPSG:4326'}}}}],
  ['foreign geometry',{source:mutate(s=>{s.features[0].geometry.bbox=[0,0,1,1];})}],
  ['foreign feature',{source:mutate(s=>{s.features[0].bbox=[0,0,1,1];})}],
  ['non Point',{source:mutate(s=>{s.features[0].geometry.type='MultiPoint';})}],
  ['third coordinate',{source:mutate(s=>{s.features[0].geometry.coordinates.push(0);})}],
  ['longitude',{source:mutate(s=>{s.features[0].geometry.coordinates[0]=181;})}],
  ['duplicate ID',{source:mutate(s=>{s.features[1].id=s.features[0].id;})}],
  ['long multibyte ID',{source:mutate(s=>{s.features[0].id='é'.repeat(33);})}],
  ['nested property',{source:mutate(s=>{s.features[0].properties.label={hidden:'object'};})}],
  ['long scalar',{source:mutate(s=>{s.features[0].properties.label='é'.repeat(33);})}],
  ['long key',{source:mutate(s=>{s.features[0].properties['é'.repeat(17)]='value';})}],
  ['feature count',{source:{type:'FeatureCollection',features:Array.from({length:17},(_,i)=>point(String(i),[0,0]))}}],
  ['property count',{source:mutate(s=>{s.features[0].properties=Object.fromEntries(Array.from({length:17},(_,i)=>['k'+i,i]));})}],
  ['duplicate fields',{parameters:{bbox:[170,-10,-170,10],fields:['label','label']}}],
  ['field count',{parameters:{bbox:[170,-10,-170,10],fields:Array.from({length:9},(_,i)=>'k'+i)}}],
  ['inverted latitude',{parameters:{bbox:[170,10,-170,-10],fields:['label']}}],
  ['extra parameter',{parameters:{bbox:[170,-10,-170,10],fields:['label'],url:'https://invalid.test'}}],
  ['source oversized',{raw:Buffer.alloc(32769,32)}],
  ['duplicate JSON member',{raw:Buffer.from('{"type":"FeatureCollection","features":[],"features":[]}')}],
  ['invalid UTF8',{raw:Buffer.from([123,34,120,34,58,34,255,34,125])}],
  ['JSON BOM',{raw:Buffer.concat([Buffer.from([239,187,191]),bytes(valid)])}],
  ['unsafe number',{raw:Buffer.from('{"type":"FeatureCollection","features":[{"type":"Feature","id":"x","geometry":{"type":"Point","coordinates":[9007199254740992,0]},"properties":{}}]}')}],
  ['wrong MIME',{sourceMetadata:{mediaType:'application/json'}}],
  ['wrong predicate',{sourceKind:'wls:source-attachment'}],
  ['wrong digest',{request:{sourceDigest:'sha256:'+'0'.repeat(64)}}],
  ['wrong CRS',{request:{crs:'EPSG:4267'}}],
  ['vertical datum',{request:{verticalDatum:'NAVD88'}}],
  ['unknown operation',{request:{operation:'shell'}}],
  ['source override',{request:{sourceBytesHex:'00'}}],
  ['request UTF8',{requestRaw:Buffer.from([255])}],
  ['request oversized',{requestRaw:Buffer.alloc(8193,32)}],
 ];
 for(let i=0;i<cases.length;i++){
  const [name,options]=cases[i],entry=await f.add('invalid-'+i,options);
  await assert.rejects(resolveRetainedSpatialSource(f.ledger,entry.resolveArgs),undefined,name);
 }
 const good=await f.add('good');
 const resolved=await resolveRetainedSpatialSource(f.ledger,good.resolveArgs);
 assert.ok(Object.is(resolved.payload.payload.source.features[0].geometry.coordinates[1],-0));
 await assert.rejects(prepareRetainedSpatialSource(f.ledger,{...good.args,authority:''}),/AUTHOR_SCOPE/);
 await assert.rejects(prepareRetainedSpatialSource(f.ledger,{...good.args,purpose}),/OWNER_FIELDS/);
 await assert.rejects(prepareRetainedSpatialSource(f.ledger,{...good.args,signal:AbortSignal.abort()}),/cancelled/);
});

test('single-image Gray8 TIFF preflight refuses ambiguous tags, storage, frames and windows',async t=>{
 const f=await memoryFixture(t);
 const original=makeRetainedGray8Tiff();
 const change=fn=>{const raw=Buffer.from(original);fn(raw);return raw;};
 const inline=(raw,tag,value)=>raw.writeUInt16LE(value,tiffTagOffset(raw,tag)+8);
 const data=(raw,tag)=>raw.readUInt32LE(tiffTagOffset(raw,tag)+8);
 const cases=[
  ['BigTIFF',change(b=>b.writeUInt16LE(43,2))],
  ['big endian',change(b=>b.write('MM',0))],
  ['next IFD',change(b=>b.writeUInt32LE(8,10+b.readUInt16LE(8)*12))],
  ['duplicate tag',change(b=>b.writeUInt16LE(256,tiffTagOffset(b,257)))],
  ['unknown tag',change(b=>b.writeUInt16LE(65000,tiffTagOffset(b,339)))],
  ['SubIFD',change(b=>b.writeUInt16LE(330,tiffTagOffset(b,339)))],
  ['extra samples',change(b=>b.writeUInt16LE(338,tiffTagOffset(b,339)))],
  ['strip offsets',change(b=>b.writeUInt16LE(273,tiffTagOffset(b,324)))],
  ['wrong typed width',change(b=>b.writeUInt16LE(12,tiffTagOffset(b,256)+2))],
  ['wrong tag count',change(b=>b.writeUInt32LE(2,tiffTagOffset(b,258)+4))],
  ['wide samples',change(b=>inline(b,258,16))],
  ['compression',change(b=>inline(b,259,8))],
  ['palette',change(b=>inline(b,262,3))],
  ['multiple bands',change(b=>inline(b,277,2))],
  ['signed samples',change(b=>inline(b,339,2))],
  ['overlapping tile',change(b=>b.writeUInt32LE(8,data(b,324)))],
  ['duplicated tile',change(b=>b.writeUInt32LE(b.readUInt32LE(data(b,324)),data(b,324)+4))],
  ['tile outside bytes',change(b=>b.writeUInt32LE(b.length,data(b,324)))],
  ['wrong tile count',change(b=>b.writeUInt32LE(1,data(b,325)))],
  ['short tile table',change(b=>b.writeUInt32LE(3,tiffTagOffset(b,324)+4))],
  ['overlapping tag value',change(b=>b.writeUInt32LE(data(b,33550),tiffTagOffset(b,33922)+8))],
  ['wrong GeoKey version',change(b=>b.writeUInt16LE(2,data(b,34735)))],
  ['duplicate GeoKey',change(b=>b.writeUInt16LE(1024,data(b,34735)+16))],
  ['indirect GeoKey',change(b=>b.writeUInt16LE(34736,data(b,34735)+10))],
  ['unknown GeoKey',change(b=>b.writeUInt16LE(2049,data(b,34735)+24))],
  ['PixelIsPoint',change(b=>b.writeUInt16LE(2,data(b,34735)+22))],
  ['projected CRS',change(b=>b.writeUInt16LE(1,data(b,34735)+14))],
  ['negative scale',change(b=>b.writeDoubleLE(-0.01,data(b,33550)))],
  ['nonfinite scale',change(b=>b.writeDoubleLE(Infinity,data(b,33550)))],
  ['non-origin tiepoint',change(b=>b.writeDoubleLE(1,data(b,33922)))],
  ['source crosses world',makeRetainedGray8Tiff({origin:[179.9,45],scale:[0.01,0.01]})],
  ['truncated source',original.subarray(0,original.length-1)],
  ['source byte cap',Buffer.concat([original,Buffer.alloc(32769-original.length)])],
 ];
 for(let i=0;i<cases.length;i++){
  const [name,raw]=cases[i],entry=await f.add('bad-tiff-'+i,{raw,operation:'wls.geo.read-raster-window.v1'});
  await assert.rejects(resolveRetainedSpatialSource(f.ledger,entry.resolveArgs),undefined,name);
 }
 for(const [name,parameters] of [
  ['overview',{level:1,window:[0,0,1,1]}],['negative zero level',{level:-0,window:[0,0,1,1]}],
  ['negative zero offset',{level:0,window:[-0,0,1,1]}],['fraction',{level:0,window:[0,0,1.5,1]}],
  ['zero size',{level:0,window:[0,0,0,1]}],['outside',{level:0,window:[31,31,2,2]}],
  ['pixel cap',{level:0,window:[0,0,17,16]}],['boolean',{level:0,window:[false,0,1,1]}],
 ]){
  const entry=await f.add('bad-window-'+name,{raw:original,operation:'wls.geo.read-raster-window.v1',parameters});
  await assert.rejects(resolveRetainedSpatialSource(f.ledger,entry.resolveArgs),undefined,name);
 }
 const overview=await readFile(new URL('../fixtures/geospatial/tiled-cog.tif',import.meta.url));
 const existing=await f.add('existing-overview',{raw:overview,operation:'wls.geo.read-raster-window.v1'});
 await assert.rejects(resolveRetainedSpatialSource(f.ledger,existing.resolveArgs),/SINGLE_IMAGE/);
 const good=await f.add('good-tiff',{raw:original,operation:'wls.geo.read-raster-window.v1'});
 assert.equal((await resolveRetainedSpatialSource(f.ledger,good.resolveArgs)).facts.tileCount,4);
});

test('source, request and transitive dependencies each need historical/current record-specific grants',async t=>{
 const f=await memoryFixture(t);
 const cases=[
  ['source record scope',{sourceRights:{qualification:{recordRefs:['fixture:other']}}}],
  ['request record scope',{requestRights:{qualification:{recordRefs:['fixture:other']}}}],
  ['source purpose',{sourceRights:{qualification:{allowedPurposes:['other']}}}],
  ['request purpose',{requestRights:{qualification:{allowedPurposes:['other']}}}],
  ['source purpose metadata',{sourceMetadata:{purpose:'other'}}],
  ['request purpose metadata',{requestMetadata:{purpose:'other'}}],
  ['source product',{sourceRights:{qualification:{allowedProducts:['materials']}}}],
  ['request product',{requestRights:{qualification:{allowedProducts:['materials']}}}],
  ['source access',{sourceRights:{gates:{access:{state:'blocked'}}}}],
  ['request access',{requestRights:{gates:{access:{state:'blocked'}}}}],
  ['source future terms',{sourceRights:{gate:{reviewedAt:'2026-10-19T02:00:00Z'}}}],
  ['request later rights',{requestRights:{gate:{effectiveFrom:'2026-10-19T02:00:00Z'}}}],
  ['source expired now',{sourceRights:{gate:{expiresAt:'2026-10-20T00:00:00Z'}}}],
  ['request expired now',{requestRights:{gate:{expiresAt:'2026-10-20T00:00:00Z'}}}],
  ['source admission late',{sourceAt:'2026-10-19T02:00:00Z'}],
  ['request admission late',{requestAt:'2026-10-19T02:00:00Z'}],
  ['qualification late',{sourceRights:{at:'2026-10-19T02:00:00Z'}}],
  ['missing binding',{sourceMetadata:{accessBinding:undefined}}],
  ['request source refs',{requestMetadata:{inputRefs:[]}}],
 ];
 for(let i=0;i<cases.length;i++){
  const [name,options]=cases[i],entry=await f.add('rights-'+i,options);
  await assert.rejects(resolveRetainedSpatialSource(f.ledger,entry.resolveArgs),undefined,name);
 }
 await f.doc('fixture:unqualified-leaf','wls:collector-document',{copied:'unqualified source'});
 const copied=await f.add('copied',{sourceMetadata:{inputRefs:['fixture:unqualified-leaf']}});
 await assert.rejects(resolveRetainedSpatialSource(f.ledger,copied.resolveArgs),/UNBOUND_DEPENDENCY/);
 const bound=await f.add('bound-leaf');
 const leaf=await f.ledger.read(bound.sourceRef);
 const copiedPurpose=await f.add('wrong-leaf-purpose',{sourceMetadata:{inputRefs:[bound.sourceRef]}});
 leaf.row.data.candidate.assertion.metadata.purpose='other';
 await assert.rejects(resolveRetainedSpatialSource(f.ledger,copiedPurpose.resolveArgs),/DEPENDENCY_PURPOSE/);
 const cycle=await f.add('cycle',{sourceMetadata:{inputRefs:['fixture:cycle:request']}});
 await assert.rejects(resolveRetainedSpatialSource(f.ledger,cycle.resolveArgs),/CYCLE/);
 const swapped=await f.add('swapped',{request:{sourceRef:bound.sourceRef}});
 await assert.rejects(resolveRetainedSpatialSource(f.ledger,swapped.resolveArgs),/ORDERED_REQUEST_BINDING/);
});

test('rights expiry/revocation after execution retains the terminal record and blocks delivery',{timeout:60000},async t=>{
 const f=await nativeFixture(t),entry=await f.add('revoke-during-retention');
 const changing={...f.ledger,async admit(request){
  const result=await f.ledger.admit(request);
  await f.doc('fixture:revoke','wls:rights-revocation',{qualificationRef:entry.sourceQ});
  return result;
 }};
 await assert.rejects(prepareRetainedSpatialSource(changing,entry.args),/CURRENT_ACCESS_FENCE/);
 const retained=(await f.ledger.list()).filter(r=>r.kind==='wls:ncp-occurrence');
 assert.equal(retained.length,1,'The actual terminal outcome remains retained');
 await assert.rejects(reopenRetainedSpatialSource(f.ledger,{id:retained[0].id,product,purpose}),/CURRENT_ACCESS_FENCE/);
 const before=(await f.ledger.list()).length;
 await assert.rejects(prepareRetainedSpatialSource(f.ledger,entry.args),/CURRENT_ACCESS_FENCE/);
 assert.equal((await f.ledger.list()).length,before,'Revoked preflight cannot start another native occurrence');
 const expiry=await f.add('expire-during-retention');
 const expiring={...f.ledger,async admit(request){
  const result=await f.ledger.admit(request);t.mock.timers.setTime(Date.parse('2027-01-01T00:00:00Z'));return result;
 }};
 await assert.rejects(prepareRetainedSpatialSource(expiring,expiry.args),/CURRENT_ACCESS_FENCE/);
 assert.equal((await f.ledger.list()).filter(r=>r.kind==='wls:ncp-occurrence').length,2);
});

test('native pipeline cancellation is retained; a late abort preserves completed outcome',{timeout:60000},async t=>{
 const f=await nativeFixture(t),entry=await f.add('cancelled'),controller=new AbortController();
 const originalSpawn=childProcess.spawn;
 let launches=0;
 const stub=t.mock.method(childProcess,'spawn',(...args)=>{
  const child=originalSpawn(...args);
  if(++launches===1)queueMicrotask(()=>controller.abort());
  return child;
 });
 syncBuiltinESMExports();
 let cancelled;
 try{
  cancelled=await prepareRetainedSpatialSource(f.ledger,{...entry.args,signal:controller.signal});
 }finally{stub.mock.restore();syncBuiltinESMExports();}
 assert.equal(cancelled.status,'refused');
 assert.equal(cancelled.disposition,'cancelled');
 assert.equal(cancelled.occurrence.result,null);
 assert.equal(cancelled.occurrence.execution.refusal.code,'worker_cancelled');
 await assertWireAndReopen(f,cancelled);
 const late=await f.add('late-abort'),lateController=new AbortController();
 const abortOnRetention={...f.ledger,async admit(request){
  const saved=await f.ledger.admit(request);lateController.abort();return saved;
 }};
 const completed=await prepareRetainedSpatialSource(abortOnRetention,{...late.args,signal:lateController.signal});
 assert.equal(completed.status,'completed');assert.equal(completed.disposition,'completed');
 assert.ok(lateController.signal.aborted);
 await assertWireAndReopen(f,completed);
});

test('consistently rehashed and resealed raster pixels still must match retained source samples',{timeout:60000},async t=>{
 const f=await nativeFixture(t),entry=await f.add('pixel-substitution',{
  raw:makeRetainedGray8Tiff(),operation:'wls.geo.read-raster-window.v1',
 });
 const first=await prepareRetainedSpatialSource(f.ledger,entry.args);
 assert.equal(first.status,'completed');
 const retained=await f.ledger.read(first.id),root=fileURLToPath(new URL('../',import.meta.url));
 // This fixed test helper changes one in-range sample and updates every nested
 // byte digest, structured copy, native identity and native seal. It performs
 // no spatial operation. Ordinary checksum/seal validation alone would accept
 // the resulting internally consistent claim.
 const helper=String.raw`
import hashlib,json,sys,uuid
from wls.runtime import bind_ncp
bind_ncp()
from ciw.operations.runner import seal
value=json.loads(sys.stdin.buffer.read())
execution,result=value['execution'],value['result']
binding=result['data']['nativeOutput']
pixels=binding['nativeResult']['result']['bands'][0]
pixels[0]=(pixels[0]+1)%256
encode=lambda x:json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
sha=lambda raw:'sha256:'+hashlib.sha256(raw).hexdigest()
raw=encode(binding['nativeResult'])
binding['nativeOutputBytesHex']=raw.hex()
binding['nativeOutputDigest']=sha(raw)
result['data']['worker']['output']=binding
raw=encode(binding)
result['data']['worker']['nativeOutputBytesHex']=raw.hex()
result['data']['worker']['nativeOutputDigest']=sha(raw)
execution['execution_id']='execution-'+uuid.uuid4().hex
result['execution_id']=execution['execution_id']
result['result_id']='result-'+uuid.uuid4().hex
execution['result_id']=result['result_id']
seal(execution)
seal(result)
sys.stdout.buffer.write(encode(value))
`;
 const forged=childProcess.spawnSync(root+'.venv/bin/python',['-c',helper],{
  cwd:root,env:{PATH:process.env.PATH,PYTHONPATH:root+'python',PYTHONHASHSEED:'0'},
  input:retained.bytes,maxBuffer:1048576,timeout:10000,
 });
 assert.equal(forged.status,0,forged.stderr?.toString('utf8')??String(forged.error));
 const value=JSON.parse(forged.stdout.toString('utf8')),id='wls:ncp:'+value.execution.execution_id;
 assert.notEqual(id,first.id);
 assert.notEqual(value.result.data.nativeOutput.nativeResult.result.bands[0][0],
  output(first).result.bands[0][0]);
 const metadata={...retained.row.data.candidate.assertion.metadata,
  nativeExecutionId:value.execution.execution_id,nativeResultId:value.result.result_id};
 await f.doc(id,'wls:ncp-occurrence',forged.stdout,metadata,now);
 const count=(await f.ledger.list()).length;
 await assert.rejects(reopenRetainedSpatialSource(f.ledger,{id,product,purpose}),
  /SPATIAL_NATIVE_RASTER_PROFILE_BINDING/);
 assert.equal((await f.ledger.list()).length,count,'Rejected read adds no substitute occurrence');
 await assertWireAndReopen(f,first);
});
