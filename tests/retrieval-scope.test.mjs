/** Isolate read authorization with immutable in-memory native-read fixtures.
 * Persistent SQL admission, native seals and actual Rust execution have separate
 * end-to-end coverage in persistent-pipeline.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall} from '../services/pipeline/runtime.mjs';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
const at='2026-10-19T01:08:00Z';
async function fixture({empty=false,legacy=false,restrictedRegistry=false,unboundArgumentSource=false}={}){
 const entries=new Map(),raw=empty?Buffer.from('{"type":"FeatureCollection","features":[]}'):await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url));
 const capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:'2026-10-19T01:07:33.676Z',artifactDigest:sha(raw)};
 const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
 function doc(id,kind,value,metadata={}){
  const bytes=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));
  entries.set(id,{bytes,row:{recordId:id,predicate:kind,data:{candidate:{recordId:id,knownAt:at,provenance:{artifactDigest:sha(bytes)},assertion:{predicate:kind,metadata}},ruling:{ruledAt:at}}}});
 }
 const expiry=Date.now()+3600000,gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:'fixture:reader-test',rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:new Date(expiry).toISOString()};
 doc('fixture:terms','wls:source-terms','Author-owned reader fixture only');doc('fixture:raw','wls:collector-document',raw,{capture});
 doc('fixture:rights','wls:rights-qualification',{sourceId:'eccc-water',allowedProducts:['corridor'],...(legacy?{}:{allowedPurposes:['authorized']}),gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))});
 doc('fixture:rows','wls:normalized-source-rows',normalized,{rawRecordRef:'fixture:raw',qualificationRecordRef:'fixture:rights',sourceId:'eccc-water'});
 doc('fixture:run','wls:ncp-occurrence',{});
 doc('fixture:projection','wls:recorded-projection',{schema:'wls.recorded-projection.v2',product:'corridor',inputCutoff:at,inputRefs:['fixture:rows'],occurrenceRef:'fixture:run',sourceRowIds:normalized.rows.map(r=>r.id),coverage:{state:'partial'}},{inputRefs:['fixture:rows','fixture:run']});
 doc('fixture:ontology','wls:retrieval-ontology',{schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]},restrictedRegistry?{accessBinding:{qualificationRef:'fixture:registry-rights',sourceId:'fixture:registry-source'}}:{});
 doc('fixture:roles','wls:dependency-role-registry',{schema:'wls.dependency-role-registry.v1',revision:'fixture:1',roles:Object.fromEntries(['derived-from','extracted-from','execution-input','model-input'].map(k=>[k,{world_valid_required:false}]))});
 if(restrictedRegistry)doc('fixture:registry-rights','wls:rights-qualification',{sourceId:'fixture:registry-source',recordRefs:['fixture:ontology'],allowedProducts:['corridor'],allowedPurposes:['other-purpose'],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
 if(unboundArgumentSource){
  doc('fixture:unqualified-copy','wls:collector-document',raw,{capture,...(unboundArgumentSource==='wrong-source'?{accessBinding:{qualificationRef:'fixture:argument-rights',sourceId:'fixture:authored-argument'}}:{})});
  doc('fixture:argument-rights','wls:rights-qualification',{sourceId:'fixture:authored-argument',recordRefs:['fixture:argument','fixture:unqualified-copy'],allowedProducts:['corridor'],allowedPurposes:['authorized'],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
  doc('fixture:argument','wls:retrieval-arguments',{schema:'wls.retrieval-plan-arguments.v1',kind:'Lexical',parameters:{text:'water'}},{inputRefs:['fixture:unqualified-copy'],accessBinding:{qualificationRef:'fixture:argument-rights',sourceId:'fixture:authored-argument'}});
 }
 const ledger={read:async id=>{if(!entries.has(id))throw Error('fixture-missing');return entries.get(id);},list:async()=>[...entries].map(([id,v])=>({id,kind:v.row.predicate,admittedAt:at}))};
 let calls=0;const kernel={semanticAdapterVersion:'fixture:kernel',codeDigest:'fixture:kernel',execute:async()=>{calls++;return {rerank_candidates:[],generation_candidates:[]};}};
 const base=recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'}}),reader=attachRetrieval(base,{kernel,principalRef:'fixture:reader',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'});
 const request=purpose=>JSON.stringify({schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'fixture:request:'+purpose,intent:{type:'text',text:'water'},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:at},requested_scope:{product:'corridor',purpose,action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'});
 return {ledger,reader,request,expiry,calls:()=>calls};
}
test('source purpose alone gates ranking; a reader without a fixed purpose cannot widen it',async()=>{
 const f=await fixture(),denied=await f.reader.retrieval(f.request('forbidden'));
 assert.equal(denied.operation_status,'refused');assert.deepEqual(denied.outputs,[]);assert.equal(f.calls(),0);
 const allowed=await f.reader.retrieval(f.request('authorized'));assert.equal(allowed.operation_status,'partial');assert.equal(f.calls(),1);
 await assert.rejects(f.reader.query(new URLSearchParams({product:'corridor',cutoff:at})),/access permission/i);
});
test('legacy product-only profiles retain old reads and refuse an asserted D1 purpose',async()=>{
 const f=await fixture({legacy:true}),page=await f.reader.query(new URLSearchParams({product:'corridor',cutoff:at}));assert.equal(page.rows.length,3);
 const denied=await f.reader.retrieval(f.request('authorized'));assert.equal(denied.operation_status,'refused');assert.equal(f.calls(),0);
});
test('a restricted ontology dependency cannot enter lexical features or ranking',async()=>{
 const f=await fixture({restrictedRegistry:true}),denied=await f.reader.retrieval(f.request('authorized'));
 assert.equal(denied.operation_status,'refused');assert.equal(f.calls(),0);assert.deepEqual(denied.outputs,[]);
});
test('empty source projections retain a current expiry fence on cached deliveries',async()=>{
 const f=await fixture({empty:true}),reader=recordedReader(f.ledger,{projectionRefs:{corridor:'fixture:projection'},purpose:'authorized'});
 const page=await reader.query(new URLSearchParams({product:'corridor',cutoff:at}));assert.equal(page.rows.length,0);
 const clock=Date.now;try{Date.now=()=>f.expiry+1;await assert.rejects(reader.authorizeDelivery(page),/Current access/);}finally{Date.now=clock;}
});
for(const mode of [true,'wrong-source'])test('an authorized argument cannot launder a copied source: '+mode,async()=>{
 const f=await fixture({unboundArgumentSource:mode}),r=JSON.parse(f.request('authorized'));r.intent={type:'typed_plan',ast_profile_ref:'wls:retrieval-read-ast.v1',nodes:[{node_id:'text',kind:'Lexical',input_refs:[],arguments_ref:'fixture:argument'}]};
 const denied=await f.reader.retrieval(JSON.stringify(r));assert.equal(f.calls(),0,'Unauthorized source closure must refuse before ranking');assert.equal(denied.operation_status,'refused');assert.deepEqual(denied.outputs,[]);
});
