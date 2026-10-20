import test from 'node:test';
import assert from 'node:assert/strict';
import {createRetainedProductAnalysis} from '../services/query-api/product-analysis.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {sha} from '../adapters/persistent-ledger.mjs';
const at='2026-10-19T00:00:00Z',projectionRef='fixture:bounded-analysis',purpose='fixture:read';
const args={product:'materials',projectionRef,cutoff:at};
function fixture(){
 const document={schema:'wls.recorded-projection.v2',product:'materials',inputCutoff:at};
 const bytes=Buffer.from(JSON.stringify(document));
 const item={bytes,row:{recordId:projectionRef,predicate:'wls:recorded-projection',data:{
  candidate:{recordId:projectionRef,knownAt:at,rightsDecision:'PERMITTED',provenance:{artifactDigest:sha(bytes)},
   assertion:{metadata:{product:'materials',purpose,inputCutoff:at}}},
  ruling:{outcome:'ADMITTED',ruledAt:at},
 }}};
 let calls=0;
 const ledger={read:async()=>{calls++;return item;},list:async()=>{calls++;return [];}};
 const loaded=()=>({document,rows:[],authorization:{validUntil:Date.now()+60000}});
 const make=(loadProjection=loaded)=>createRetainedProductAnalysis(ledger,{projectionRefs:{materials:projectionRef},purpose,loadProjection});
 return {item,document,loaded,ledger,make,get calls(){return calls;}};
}
test('analysis closed scopes and host budgets refuse before retained access',async()=>{
 const f=fixture(),r=f.make();
 for(const a of [{...args,ref:'other'},{...args,purpose},{...args,product:{}},{...args,projectionRef:'other'},
  {...args,cutoff:'2026-02-30T00:00:00Z'},{...args,product:'corridor'},{...args,execute:'yes'}])
  await assert.rejects(r.context(a));
 for(const o of [{deadline:Infinity},{deadline:-1},{deadline:0},{signal:{}},{signal:AbortSignal.abort()},{authority:'owner'}])
  await assert.rejects(r.context(args,o));
 assert.equal(f.calls,0);
});
test('analysis cancellation retains two bounded slots until outstanding reads return',async()=>{
 const f=fixture(),abort=new AbortController();let release,entered,n=0;
 const held=new Promise(r=>release=r),both=new Promise(r=>entered=r);
 const reader=f.make(async()=>{if(++n===2)entered();await held;return f.loaded();});
 const pending=Promise.allSettled([reader.context(args,{signal:abort.signal}),reader.context(args,{signal:abort.signal})]);
 await both;await assert.rejects(reader.context(args),/capacity/);
 abort.abort();await assert.rejects(reader.context(args),/capacity/);
 release();const results=await pending;assert(results.every(r=>r.status==='rejected'&&/cancelled/.test(r.reason.message)));
 await assert.rejects(reader.context(args,{deadline:0}),/budget/);
});
for(const mutation of ['bytes','metadata','availability','digest','count','inventory','input-count'])
 test('analysis refuses invalid or oversized original dependencies: '+mutation,async()=>{
  const f=fixture();
  const reader=f.make(async(_scope,_options,ledger)=>{
   if(mutation==='bytes')f.item.bytes=Buffer.alloc(1048577);
   if(mutation==='metadata')f.item.row.extra='x'.repeat(131073);
   if(mutation==='availability')f.item.row.data.candidate.knownAt='2026-10-20T00:00:00Z';
   if(mutation==='digest')f.item.bytes[0]=0;
   if(mutation==='count')for(let i=0;i<2049;i++)await ledger.list();
   if(mutation==='inventory'){f.ledger.list=async()=>Array.from({length:10001},()=>({}));await ledger.list();}
   return {...f.loaded(),...(mutation==='input-count'?{rows:Array(2049).fill({})}:{})};
  });
  await assert.rejects(reader.context(args),/Original|budget|count|unavailable|binding|inventory/);
 });
for(const expire of [false,true])test('analysis HTTP final serialization shares its read deadline: '+expire,async t=>{
 let clock=100,deadline,armed=false;t.mock.method(performance,'now',()=>clock);
 const value=new Proxy({private:'authored boundary fixture'},{ownKeys(target){
  if(armed&&expire)clock=deadline;return Reflect.ownKeys(target);
 }});
 const reader={analysisContext:async(_args,options)=>{
  deadline=options.deadline;assert.equal(deadline,8100);assert(options.signal instanceof AbortSignal);return value;
 },authorizeDelivery:async(v,options)=>{
  assert.equal(v,value);assert.equal(options.deadline,deadline);armed=true;return{validUntil:Number.MAX_SAFE_INTEGER};
 }};
 const server=createServer(reader);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v2/analysis-context?product=materials');
  assert.equal(response.status,expire?400:200);assert.equal(Object.hasOwn(await response.json(),'private'),!expire);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
