import test from 'node:test';
import assert from 'node:assert/strict';
import {sha} from '../adapters/persistent-ledger.mjs';
import {createRetainedScientificResults} from '../services/query-api/scientific-results.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {parseRecordedReaderBindings} from '../services/query-api/reader-bindings.mjs';

const at='2026-10-19T00:00:00Z',projectionRef='fixture:bounded-scientific-view';

for(const expire of [false,true])test('scientific HTTP shares one deadline through final serialization: '+expire,async t=>{
 let clock=100,deadline,armed=false;
 t.mock.method(performance,'now',()=>clock);
 const value=new Proxy({scope:'authored HTTP boundary fixture',privateValue:'retained-numerical-input'},{
  ownKeys(target){if(armed&&expire)clock=deadline;return Reflect.ownKeys(target);},
 });
 const reader={
  async scientificContext(_args,options){
   deadline=options.deadline;assert.equal(deadline,8100);assert.ok(options.signal instanceof AbortSignal);
   clock+=500;return value;
  },
  async authorizeDelivery(received,options){
   assert.equal(received,value);assert.equal(options.deadline,deadline);armed=true;
   return {validUntil:Number.MAX_SAFE_INTEGER};
  },
 };
 const server=createServer(reader);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v2/scientific-context?product=corridor');
  assert.equal(response.status,expire?400:200);const body=await response.json();
  assert.equal(Object.hasOwn(body,'privateValue'),!expire);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
const pin=()=>({product:'materials',projectionRef,purpose:'fixture:read',inputCutoff:at,occurrenceRefs:[]});
const args=()=>({product:'materials',projectionRef,cutoff:new Date().toISOString()});
function fixture(){
 const bytes=Buffer.from(jsonWire({schema:'wls.recorded-projection.v2',product:'materials',inputCutoff:at}));
 const item={bytes,row:{recordId:projectionRef,predicate:'wls:recorded-projection',data:{
  candidate:{recordId:projectionRef,knownAt:at,rightsDecision:'PERMITTED',
   provenance:{artifactDigest:sha(bytes),capturedAt:at},
   assertion:{metadata:{product:'materials',purpose:'fixture:read',inputCutoff:at}}},
  ruling:{outcome:'ADMITTED',ruledAt:at},
 }}};
 let reads=0;
 return {item,get reads(){return reads;},ledger:{
  async read(id){reads++;assert.equal(id,projectionRef);return item;},
  async list(){reads++;return [];},
 }};
}
const grant=()=>({inputCutoff:at,authorization:{validUntil:Date.now()+60000}});

test('local reader bindings version scientific pins explicitly and retain closed legacy profiles',()=>{
 const base={projectionRefs:{materials:projectionRef},purpose:'fixture:read'};
 const parse=value=>parseRecordedReaderBindings(Buffer.from(jsonWire(value)));
 const legacy=parse(base.projectionRefs);
 assert.equal(legacy.projectionRefs.materials,projectionRef);
 assert.deepEqual(Object.keys(legacy),['projectionRefs']);
 for(const [version,extra] of [[1,{}],[2,{domainRefs:[]}],[3,{domainRefs:[],spatialAssetPins:[]}],
  [4,{domainRefs:[],spatialAssetPins:[],scientificPins:[pin()]}]]){
  const manifest={schema:`wls.recorded-reader-bindings.v${version}`,...base,...extra},parsed=parse(manifest);
  assert.equal(parsed.purpose,base.purpose);assert.equal(parsed.projectionRefs.materials,projectionRef);
  assert.equal(parsed.scientificPins?.length,version===4?1:undefined);
  assert.throws(()=>parse({...manifest,authority:'execution-author'}),/fields/);
  if(version<4)assert.throws(()=>parse({...manifest,scientificPins:[pin()]}),/fields/);
 }
 assert.throws(()=>parse({schema:'wls.recorded-reader-bindings.v5',...base}),/fields/);
 assert.throws(()=>parseRecordedReaderBindings(Buffer.alloc(131073)),/limit/);
 assert.throws(()=>parseRecordedReaderBindings(Buffer.from([0xff])));
});

test('scientific pin and request budgets fail before retained reads',async()=>{
 const f=fixture(),make=pins=>createRetainedScientificResults(f.ledger,{pins,authorizeProjection:grant});
 const occurrence='wls:ncp:execution-'+'a'.repeat(32);
 for(const pins of [[{...pin(),command:'execute'}],[pin(),pin()],
  [{...pin(),occurrenceRefs:[occurrence,occurrence]}],
  [{...pin(),occurrenceRefs:Array.from({length:9},(_,i)=>'wls:ncp:execution-'+i.toString(16).padStart(32,'0'))}],
  [{...pin(),purpose:'fixture:\0read'}],[{...pin(),product:'other'}]]){
  assert.throws(()=>make(pins));
 }
 const reader=make([pin()]);
 for(const input of [{...args(),ref:occurrence},{...args(),execute:'yes'},
  {...args(),purpose:'fixture:read'},{...args(),projectionRef:'fixture:unpinned'}]){
  await assert.rejects(reader.context(input));
 }
 for(const options of [{authority:'owner'},{signal:{}},{deadline:Infinity},{deadline:-1},
  {signal:AbortSignal.abort()},{deadline:0}]){
  await assert.rejects(reader.context(args(),options));
 }
 assert.equal(f.reads,0);
});

test('scientific capacity stays bounded across awaited cancellation and releases afterward',async()=>{
 const f=fixture(),abort=new AbortController();let release,entered,waiting=0,hold=true;
 const held=new Promise(resolve=>{release=resolve;}),both=new Promise(resolve=>{entered=resolve;});
 const reader=createRetainedScientificResults(f.ledger,{pins:[pin()],authorizeProjection:async()=>{
  if(hold){if(++waiting===2)entered();await held;}return grant();
 }});
 const first=reader.context(args(),{signal:abort.signal}),second=reader.context(args(),{signal:abort.signal});
 const outcomes=Promise.allSettled([first,second]);await both;
 await assert.rejects(reader.context(args()),/capacity/);
 abort.abort();hold=false;release();
 const results=await outcomes;
 assert.ok(results.every(r=>r.status==='rejected'&&/cancelled/.test(r.reason.message)));
 const value=await reader.context(args());
 assert.deepEqual(value.entries,[]);await reader.authorizeDelivery(value);
 await assert.rejects(reader.authorizeDelivery(structuredClone(value)),/Original/);
});

test('empty scientific association still requires original projection bytes and current permission',async()=>{
 const f=fixture();let until=Date.now()+60000;
 const reader=createRetainedScientificResults(f.ledger,{pins:[pin()],
  authorizeProjection:()=>({inputCutoff:at,authorization:{validUntil:until}})});
 const value=await reader.context(args());
 until=0;await assert.rejects(reader.authorizeDelivery(value),/expired|unavailable/);
 until=Date.now()+60000;
 f.item.row.data.candidate.assertion.metadata.purpose='another-purpose';
 await assert.rejects(reader.authorizeDelivery(value),/scope binding/);
 f.item.row.data.candidate.assertion.metadata.purpose='fixture:read';
 f.item.bytes[0]=0;
 await assert.rejects(reader.authorizeDelivery(value),/Original admitted/);
});
