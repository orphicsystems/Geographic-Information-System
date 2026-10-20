import test from 'node:test';
import assert from 'node:assert/strict';
import {createRetainedDomainGraph,domainGraphLimits} from '../services/query-api/domain-graph.mjs';
import {sha} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {createServer} from '../services/query-api/server.mjs';
const at='2026-10-19T00:00:00Z',cutoff='2026-10-19T01:00:00Z',purpose='fixture:domain-graph';
function fixture({sourceBytes=Buffer.from('Original authored graph source.'),empty=false}={}){
 const docs=new Map(),observed=[],projectionRef='fixture:projection',binding={qualificationRef:'fixture:rights',sourceId:'fixture:graph-source'};
 const doc=(id,kind,body,metadata={},time=at)=>{
  const bytes=Buffer.isBuffer(body)?body:Buffer.from(jsonWire(body));
  const row={recordId:id,predicate:kind,data:{candidate:{recordId:id,rightsDecision:'PERMITTED',knownAt:time,
   provenance:{artifactDigest:sha(bytes),capturedAt:time},assertion:{metadata}},ruling:{outcome:'ADMITTED',ruledAt:time,authority:'fixture:reviewer'}}};
  docs.set(id,{bytes,row});return id;
 };
 doc(projectionRef,'wls:recorded-projection',{schema:'wls.recorded-projection.v2',product:'corridor',inputCutoff:at},{product:'corridor',purpose,inputCutoff:at});
 doc('fixture:terms','wls:source-terms',{scope:'Authored unit fixture only.'});
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:'fixture:reviewer',rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 const nodeRefs=['fixture:entity','fixture:facility','fixture:material','fixture:source-node'],relationRefs=['fixture:owner','fixture:capability'],reviewRefs=['fixture:accepted','fixture:rejected'];
 doc(binding.qualificationRef,'wls:rights-qualification',{sourceId:binding.sourceId,recordRefs:['fixture:source',...nodeRefs,...relationRefs],allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
 doc('fixture:source','wls:graph-source',sourceBytes,{accessBinding:binding,inputRefs:[]});
 nodeRefs.forEach((id,i)=>doc(id,'wls:retrieval-node',{schema:'wls.retrieval-domain-node.v1',node_type:['entity','facility','material','source'][i],text:'Declared '+id,effective_from:null,effective_to:null},{accessBinding:binding,inputRefs:['fixture:source']}));
 relationRefs.forEach((id,i)=>doc(id,'wls:retrieval-relation',{schema:'wls.retrieval-domain-relation.v1',source_ref:nodeRefs[0],target_ref:nodeRefs[i+1],relation_type:i?'capability-candidate':'owner',effective_from:null,effective_to:null},{accessBinding:binding,inputRefs:[nodeRefs[0],nodeRefs[i+1],'fixture:source']}));
 reviewRefs.forEach((id,i)=>{
  const evidenceRefs=['fixture:owner'],supersedesRefs=i?['fixture:accepted']:[];
  doc(id,'wls:review-decision',{schema:'wls.review-decision.v1',kind:'relationship',scopeKey:'fixture:ownership',status:i?'rejected':'accepted',reason:'Declared review '+i,
   inputCutoff:at,effectiveFrom:i?'2026-10-19T10:00:00Z':at,effectiveTo:i?null:'2026-10-19T10:00:00Z',
   evidenceRefs,supersedesRefs,value:{subjectId:nodeRefs[0],objectId:nodeRefs[1],relationship:'owner'},authority:'fixture:reviewer',authoredAt:at,physicalTruthAttested:false},
  {decisionKind:'relationship',scopeKey:'fixture:ownership',inputRefs:[...evidenceRefs,...supersedesRefs]});
 });
 const pins=[{product:'corridor',projectionRef,purpose,inputCutoff:at,nodeRefs:empty?[]:nodeRefs,relationRefs:empty?[]:relationRefs,reviewRefs:empty?[]:reviewRefs}];
 let hook=null,readHook=null;
 const ledger={async list(){return [...docs].map(([id,v])=>({id,kind:v.row.predicate,availableAt:v.row.data.candidate.knownAt,admittedAt:v.row.data.ruling.ruledAt}));},
  async read(id){observed.push(id);const v=docs.get(id);if(!v)throw Error('missing');if(readHook)await readHook(id,v);return {row:structuredClone(v.row),bytes:Buffer.from(v.bytes)};}};
 const authorizeProjection=async(s,options,readLedger)=>{if(hook)await hook(s,options,readLedger);return {inputCutoff:at,authorization:{validUntil:Date.now()+60000}};};
 const backend=createRetainedDomainGraph(ledger,{pins,authorizeProjection});
 const args={product:'corridor',projectionRef,cutoff};
 return {backend,args,docs,pins,ledger,authorizeProjection,observed,doc,hook(fn){hook=fn;},readHook(fn){readHook=fn;},mutate(id,fn){const item=docs.get(id),v=JSON.parse(item.bytes);fn(v);item.bytes=Buffer.from(jsonWire(v));item.row.data.candidate.provenance.artifactDigest=sha(item.bytes);},revoke(){doc('fixture:revocation','wls:rights-revocation',{qualificationRef:binding.qualificationRef});}};
}

test('graph preserves exact original typed records and review intervals without active adjudication',async()=>{
 const f=fixture(),g=await f.backend.context(f.args);
 assert.equal(g.nodes.length,4);assert.equal(g.relations.length,2);assert.equal(g.reviewHistory.length,2);
 assert.equal(g.timeMode,'system-available-as-of');assert.equal(g.effectiveAt,null);assert.equal(g.activeAdjudication,'not-evaluated');
 assert.deepEqual(g.reviewHistory.map(r=>r.status),['accepted','rejected']);
 assert.deepEqual(g.relations[0].reviewRefs,['fixture:accepted','fixture:rejected']);assert.equal(g.relations[1].inferenceBasis,'not-recorded');
 assert(g.nodes.every(n=>n.effectiveFrom===null&&n.effectiveTo===null));assert(g.records.some(r=>r.id==='fixture:source'&&r.digest===sha(f.docs.get(r.id).bytes)));
 assert(g.dependencies.some(e=>e.from==='fixture:owner'&&e.to==='fixture:facility'));
 assert.throws(()=>{g.nodes[0].text='forged';},TypeError);assert((await f.backend.authorizeDelivery(g)).validUntil>Date.now());
 await assert.rejects(f.backend.authorizeDelivery(structuredClone(g)),/Original graph response/);
});

test('graph record inspection returns original text or bytes and explicitly refuses oversized content',async()=>{
 for(const [sourceBytes,encoding,complete] of [[Buffer.from('Original text'),'utf-8',true],[Buffer.from([255,0,1]),'hex',true],[Buffer.alloc(domainGraphLimits.detailBytes+1,65),null,false]]){
  const f=fixture({sourceBytes}),d=await f.backend.context({...f.args,ref:'fixture:source'});
  assert.equal(d.content.encoding,encoding);assert.equal(d.content.complete,complete);assert.equal(d.record.digest,sha(sourceBytes));assert.equal(d.content.byteLength,sourceBytes.length);
  if(complete)assert.equal(d.content.value,sourceBytes.toString(encoding==='hex'?'hex':'utf8'));else assert.equal(d.content.value,null);
  await assert.rejects(f.backend.context({...f.args,ref:'fixture:unconfigured'}),/outside the original graph closure/);
 }
});

test('owner graph pins are immutable and cannot widen public request authority',async()=>{
 const f=fixture();f.pins[0].nodeRefs.push('fixture:unconfigured');
 assert.equal((await f.backend.context(f.args)).nodes.length,4);
 for(const extra of [{purpose},{nodeRefs:['fixture:entity']},{execute:'graph.run'},{effectiveAt:at},{url:'https://example.invalid'}])await assert.rejects(f.backend.context({...f.args,...extra}));
 for(const args of [{...f.args,product:'materials'},{...f.args,projectionRef:'fixture:other'},{...f.args,cutoff:'2026-10-18T00:00:00Z'}])await assert.rejects(f.backend.context(args));
});

for(const mutate of [
 f=>f.mutate('fixture:owner',v=>v.source_ref='fixture:absent'),
 f=>f.docs.get('fixture:owner').row.data.candidate.assertion.metadata.inputRefs=['fixture:source'],
 f=>f.mutate('fixture:owner',v=>v.effective_to=at),
 f=>f.mutate('fixture:owner',v=>v.relation_type='fixture:same-looking-owner'),
 f=>f.mutate('fixture:accepted',v=>v.value.subjectId='fixture:material'),
 f=>f.mutate('fixture:accepted',v=>v.physicalTruthAttested=true),
 f=>f.mutate('fixture:rejected',v=>v.scopeKey='fixture:different'),
 f=>f.docs.get('fixture:entity').row.data.candidate.knownAt='2026-10-19T02:00:00Z',
 f=>f.docs.get('fixture:source').bytes[0]^=1,
 f=>f.docs.get('fixture:source').row.data.candidate.assertion.metadata.inputRefs=['fixture:entity'],
])test('malformed or substituted graph semantics refuse: '+mutate.toString(),async()=>{
 const f=fixture();mutate(f);await assert.rejects(f.backend.context(f.args));
});

for(const mutation of [
 f=>delete f.docs.get('fixture:entity').row.data.candidate.assertion.metadata.accessBinding,
 f=>f.mutate('fixture:rights',q=>q.recordRefs=q.recordRefs.filter(id=>id!=='fixture:entity')),
 f=>f.mutate('fixture:rights',q=>q.allowedPurposes=['fixture:other']),
 f=>f.mutate('fixture:rights',q=>q.gates.access.state='denied'),
 f=>f.mutate('fixture:rights',q=>q.gates['internal-display'].expiresAt='2026-10-19T00:30:00Z'),
 f=>f.revoke(),
])test('independent graph record permission is required: '+mutation.toString(),async()=>{
 const f=fixture();mutation(f);await assert.rejects(f.backend.context(f.args),e=>e.code==='rights-blocked');
});

test('original graph guard detects later metadata changes and independent revocation',async()=>{
 const f=fixture(),g=await f.backend.context(f.args);f.docs.get('fixture:entity').row.data.candidate.assertion.metadata.note='changed';
 await assert.rejects(f.backend.authorizeDelivery(g),/Original graph evidence changed/);
 const second=fixture(),current=await second.backend.context(second.args);second.revoke();
 await assert.rejects(second.backend.authorizeDelivery(current),e=>e.code==='rights-blocked');
});

test('empty graph still checks original projection bytes and current permission',async()=>{
 const f=fixture({empty:true});assert.deepEqual((await f.backend.context(f.args)).nodes,[]);
 f.docs.get('fixture:projection').bytes[0]^=1;await assert.rejects(f.backend.context(f.args));
 const denied=fixture({empty:true});denied.hook(()=>{throw Object.assign(Error('blocked'),{code:'rights-blocked'});});await assert.rejects(denied.backend.context(denied.args));
});

test('graph cancellation and two-request capacity remain bounded across awaited reads',async()=>{
 const f=fixture();let release,arrive,entered=0;const gate=new Promise(r=>release=r),both=new Promise(r=>arrive=r);
 f.hook(async()=>{if(++entered===2)arrive();await gate;});const abort=new AbortController();
 const first=f.backend.context(f.args,{signal:abort.signal}),second=f.backend.context(f.args);await both;
 await assert.rejects(f.backend.context(f.args),e=>e.code==='limit-exceeded');abort.abort();release();await assert.rejects(first);await second;
 f.hook(null);assert.equal((await f.backend.context(f.args)).nodes.length,4);
 await assert.rejects(f.backend.context(f.args,{deadline:0}));await assert.rejects(f.backend.context(f.args,{signal:AbortSignal.abort()}));
});

test('graph budgets bound calls, unique records, individual bytes, metadata, inventory and dependency depth',async()=>{
 for(const [label,prepare]of [
  ['calls',f=>{f.ledger.list=async()=>[];f.hook(async(_s,_o,l)=>{for(let i=0;i<8193;i++)await l.list();});}],
  ['records',f=>{for(let i=0;i<513;i++)f.doc('fixture:extra:'+i,'wls:graph-source',Buffer.from('x'));
   f.hook(async(_s,_o,l)=>{for(let i=0;i<513;i++)await l.read('fixture:extra:'+i);});}],
  ['record bytes',f=>f.doc('fixture:source','wls:graph-source',Buffer.alloc(1048577))],
  ['input bytes',f=>{f.doc('fixture:large','wls:graph-source',Buffer.alloc(1048576,65));
   f.hook(async(_s,_o,l)=>{for(let i=0;i<17;i++)await l.read('fixture:large');});}],
  ['metadata',f=>{f.docs.get('fixture:entity').row.data.candidate.assertion.metadata.note='x'.repeat(131073);}],
  ['inventory',f=>{f.ledger.list=async()=>Array.from({length:10001},(_,i)=>({id:String(i),kind:'fixture:row'}));}],
  ['depth',f=>{const binding={qualificationRef:'fixture:rights',sourceId:'fixture:graph-source'};
   for(let i=0;i<34;i++)f.doc('fixture:depth:'+i,'wls:graph-source',Buffer.from('x'),{accessBinding:binding,inputRefs:i<33?['fixture:depth:'+(i+1)]:[]});
   f.docs.get('fixture:entity').row.data.candidate.assertion.metadata.inputRefs=['fixture:depth:0'];}],
 ]){
  const f=fixture();prepare(f);await assert.rejects(f.backend.context(f.args),undefined,label);
 }
});
test('unqualified internal-looking dependencies and malformed original review predecessors cannot bypass access',async()=>{
 for(const kind of ['wls:ncp-occurrence','wls:recorded-projection','wls:review-decision']){
  const f=fixture();f.doc('fixture:pretend-internal',kind,Buffer.from('unqualified private text'),{});
  f.docs.get('fixture:entity').row.data.candidate.assertion.metadata.inputRefs=['fixture:pretend-internal'];
  await assert.rejects(f.backend.context(f.args));
 }
});
test('graph delivery intersects original projection permission and current independent source expiry',async t=>{
 const f=fixture(),now=Date.now(),until=now+20000;
 f.mutate('fixture:rights',q=>{q.gates.access.expiresAt=new Date(until).toISOString();});
 const g=await f.backend.context(f.args);
 assert.equal((await f.backend.authorizeDelivery(g)).validUntil,until);
 t.mock.method(Date,'now',()=>until);
 await assert.rejects(f.backend.authorizeDelivery(g),e=>e.code==='rights-blocked');
});
for(const expire of [false,true])test('graph HTTP final serialization remains inside its original deadline: '+expire,async t=>{
 let clock=100,deadline,armed=false;t.mock.method(performance,'now',()=>clock);
 const value=new Proxy({fixture:'HTTP deadline boundary',originalContent:'private-source'},{
  ownKeys(target){if(armed&&expire)clock=deadline;return Reflect.ownKeys(target);}});
 const reader={async domainContext(_args,options){deadline=options.deadline;assert.equal(deadline,8100);clock+=500;return value;},
  async authorizeDelivery(received,options){assert.equal(received,value);assert.equal(options.deadline,deadline);armed=true;return {validUntil:Number.MAX_SAFE_INTEGER};}};
 const server=createServer(reader);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/v2/domain-context?product=materials');
  assert.equal(r.status,expire?400:200);assert.equal(Object.hasOwn(await r.json(),'originalContent'),!expire);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
