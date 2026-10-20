import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {jsonWire} from '../contracts/json-wire.ts';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {savedInvestigation} from '../services/map-browser-bff/saved-investigation.mjs';
import {pinGraph} from '../contracts/map-workbench/saved-graph.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
const {scope}=corpus,reference=corpus.detail.record.id;
async function fixture(t,options={}){
 const root=options.root??await mkdtemp('/tmp/wls-saved-graph-');
 if(!options.root)t.after(()=>rm(root,{recursive:true,force:true}));
 let revoked=false,changed=false,empty=false,hold=null,hook=null;const delivered=new WeakSet(),reads=[];
 const projection={id:'projection:saved-graph',releaseRef:'release:saved-graph',admissionRef:scope.projectionRef,
  dataMode:'recorded',cutoff:scope.cutoff,inputCutoff:scope.inputCutoff,rows:[]};
 const reader={hasDomainGraphPins:true,query:async params=>({...projection,cutoff:params.get('cutoff')}),
  currentPolicyEpoch:async()=>revoked?'policy:2':'policy:1',
  authorizeDelivery:async(value,opts)=>{
   if(hook)await hook(value,opts);
   if(delivered.has(value)&&revoked)throw Object.assign(Error('revoked'),{code:'rights-blocked'});
   return Object.freeze({validUntil:Date.now()+60000});
  },
  domainContext:async(args,opts)=>{
   reads.push({args,opts});if(hold){const gate=hold;hold=null;gate.arrive();await gate.wait;}
   if(args.ref&&args.ref!==reference)throw Error('graph-unavailable');
   const value=structuredClone(args.ref?corpus.detail:corpus.graph);
   if(changed&&!args.ref)value.limitations[0]='Changed original graph disclosure.';
   if(empty&&!args.ref)for(const key of ['nodes','relations','reviewHistory','records','dependencies'])value[key]=[];
   delivered.add(value);return value;
  }};
 const app=createMapServer(reader,{storageRoot:root,initialCutoff:scope.cutoff,enableNarratives:true,...(options.clock?{clock:options.clock}:{})});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.server.close(r)));
 const origin='http://127.0.0.1:'+app.server.address().port;
 let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body)=>{const r=await fetch(origin+path,{headers,...(body!==undefined?{method:'POST',body:jsonWire(body)}:{})});return {status:r.status,value:await r.json()};};
 const session=await send('/api/session',{client:'map-workbench'});headers={origin,'content-type':'application/json','x-wls-session':session.value.sessionToken};
 const load=()=>send('/api/projection?'+new URLSearchParams({product:scope.product,cutoff:scope.cutoff}));
 const select=async()=>{assert.equal((await send('/api/domain-graph')).status,200);assert.equal((await send('/api/domain-record?ref='+encodeURIComponent(reference))).status,200);};
 const save=(ref=reference,...review)=>send('/api/saved-view',{projectionId:projection.id,narrative:{title:'Pinned graph selection',note:'Private graph note'},readRequestId:null,scientificRef:null,graphRef:ref,...(review.length?{graphReviewAt:review[0]}:{})});
 return {root,send,load,select,save,reads,projection,deny(){revoked=true;},change(){changed=true;},empty(){empty=true;},hook(fn){hook=fn;},
  hold(){let arrive,release;const arrived=new Promise(r=>arrive=r),wait=new Promise(r=>release=r);hold={arrive,wait};t.after(release);return {arrived,release};}};
}
test('saved graph v6 keeps only original fingerprints and closes legacy profiles',async t=>{
 const f=await fixture(t);await f.load();await f.select();const result=await f.save();assert.equal(result.status,200);
 assert.equal(result.value.schema,'wls.map-saved-view.v6');
 assert.deepEqual(result.value.graph,await pinGraph(corpus.graph,corpus.detail,scope));
 const legacy={...result.value,schema:'wls.map-saved-view.v5'};delete legacy.graph;
 assert.doesNotThrow(()=>savedInvestigation(legacy));assert.throws(()=>savedInvestigation({...legacy,graph:null}));
 assert.throws(()=>savedInvestigation({...result.value,graph:{...result.value.graph,permission:'granted'}}));
 assert(f.reads.every(r=>r.opts.signal instanceof AbortSignal&&Number.isFinite(r.opts.deadline)));
 const bytes=await readFile(f.root+'/saved-view.json','utf8');
 assert(!bytes.includes(corpus.detail.content.value));assert(!bytes.includes('validUntil'));assert(!bytes.includes('dependencies'));
});
test('save requires a delivered original graph selection and refuses pending selection',async t=>{
 const f=await fixture(t);await f.load();assert.equal((await f.save()).status,400);
 await f.select();assert.equal((await f.save('outside:record')).status,400);
 assert.equal((await f.save(null)).value.graph,null);
 const held=f.hold(),pending=f.send('/api/domain-record?ref='+encodeURIComponent(reference));await held.arrived;
 assert.equal((await f.save()).status,400);held.release();assert.equal((await pending).status,200);
 await f.send('/api/domain-graph');assert.equal((await f.save()).status,400);
});
test('fresh sessions reopen exact graph selections and narratives without substituting changed graphs',async t=>{
 const f=await fixture(t);await f.load();await f.select();assert.equal((await f.save()).status,200);
 const narrative=await f.send('/api/narrative',{action:'append',parentRef:null,title:'Graph steps'});assert.equal(narrative.status,200);
 const fresh=await fixture(t,{root:f.root});const reopened=await fresh.send('/api/saved-view/restore',{});
 assert.equal(reopened.status,200);assert.equal(reopened.value.saved.graph.recordRef,reference);
 assert.equal((await fresh.save()).status,200);
 assert.equal((await fresh.send('/api/narrative/restore',{ref:narrative.value.ref,index:0})).status,200);
 const prior=(await fresh.send('/api/state')).value.state;fresh.change();
 assert.equal((await fresh.send('/api/saved-view/restore',{})).status,400);
 assert.deepEqual((await fresh.send('/api/state')).value.state,prior);
 const missing=await fixture(t,{root:f.root});missing.empty();assert.equal((await missing.send('/api/saved-view/restore',{})).status,400);
});
test('independent graph source loss refuses reopening and hides private narrative notes',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();
 await f.send('/api/narrative',{action:'append',parentRef:null,title:'Graph steps'});f.deny();
 assert.equal((await f.send('/api/saved-view/restore',{})).status,403);
 const narrative=await f.send('/api/narrative');assert.equal(narrative.status,200);
 assert.equal(narrative.value.steps[0].status,'unavailable');assert(!jsonWire(narrative).includes('Private graph note'));
 assert.equal((await f.load()).status,200);
});
test('narrative mutation reopens immutable graph once and reauthorizes every file guard',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();const start=f.reads.length;
 const first=await f.send('/api/narrative',{action:'append',parentRef:null,title:'Original graph steps'});
 assert.equal(first.status,200);
 // One full graph/detail/graph preflight in the serialized write, then one
 // independent preflight for the delivered narrative. File guards authorize
 // the original complete dependency set rather than decoding it repeatedly.
 assert.equal(f.reads.length-start,6);
 const before=await readFile(f.root+'/narratives/head.json');let graphChecks=0;
 f.hook(value=>{if(value.schema===corpus.graph.schema&&++graphChecks===6)f.deny();});
 const denied=await f.send('/api/narrative',{action:'append',parentRef:first.value.ref,title:'Refused replacement'});
 assert.equal(denied.status,403);assert.equal(graphChecks,6);
 assert.deepEqual(await readFile(f.root+'/narratives/head.json'),before);
});
test('a late graph restore cannot overwrite newer host navigation',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();const held=f.hold();
 const pending=f.send('/api/saved-view/restore',{});await held.arrived;await f.load();
 const prior=(await f.send('/api/state')).value.state;held.release();
 assert.equal((await pending).status,400);assert.deepEqual((await f.send('/api/state')).value.state,prior);
});
test('a changed graph selection during save preserves the previous saved file',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save(null);const before=await readFile(f.root+'/saved-view.json');
 const held=f.hold(),pending=f.save();await held.arrived;await f.send('/api/domain-graph');held.release();
 assert.equal((await pending).status,400);assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
});
test('current full graph permission is rechecked after narrow preflight reads',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();let checks=0;
 f.hook(value=>{if(value.schema===corpus.graph.schema&&++checks===3)f.deny();});
 assert.equal((await f.send('/api/saved-view/restore',{})).status,403);assert.equal(checks,3);
});
test('graph restore keeps one deadline through final authorization without a visible commit',async t=>{
 let now=100;t.mock.method(performance,'now',()=>now);
 const f=await fixture(t);await f.load();await f.select();await f.save();const before=(await f.send('/api/state')).value.state;
 let checks=0,deadline;f.hook((value,opts)=>{
  if(value.schema===corpus.graph.schema){deadline??=opts.deadline;assert.equal(opts.deadline,deadline);if(++checks===3)now=deadline;}
 });
 assert.equal((await f.send('/api/saved-view/restore',{})).status,400);
 f.hook(null);assert.deepEqual((await f.send('/api/state')).value.state,before);
});
test('session expiry during graph preflight exposes no saved metadata',async t=>{
 let now=Date.now();const f=await fixture(t,{clock:()=>now});await f.load();await f.select();await f.save();
 f.hook(value=>{if(value.schema===corpus.graph.schema)now+=900001;});
 const response=await f.send('/api/saved-view/restore',{});assert.equal(response.status,400);
 assert(!jsonWire(response).includes('Private graph note'));assert(!jsonWire(response).includes(reference));
});
test('graph revocation at the file commit guard preserves previous saved bytes',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save(null);const before=await readFile(f.root+'/saved-view.json');let checks=0;
 f.hook(value=>{if(value.schema===corpus.graph.schema&&++checks===4)f.deny();});
 assert.equal((await f.save()).status,403);assert.equal(checks,4);
 assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
});
test('an older state poll cannot apply the replaced full graph guard',async t=>{
 const f=await fixture(t);await f.load();await f.select();let arrive,release,used=false;
 const arrived=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);t.after(release);
 f.hook(async value=>{if(!used&&value.schema===corpus.graph.schema){used=true;arrive();await gate;}});
 const pending=f.send('/api/state');await arrived;await f.send('/api/domain-graph');release();
 const response=await pending;assert.equal(response.status,400);assert.equal(response.value.code,'stale-retained-view');
 f.hook(null);assert.equal((await f.send('/api/domain-record?ref='+encodeURIComponent(reference))).status,200);
});
test('review time is additive exact view intent across fresh sessions and narrative steps',async t=>{
 const f=await fixture(t);await f.load();await f.select();
 const at='2026-10-19T08:00:00.125-04:00',original=await pinGraph(corpus.graph,corpus.detail,scope);
 const result=await f.save(reference,at);assert.equal(result.status,200);
 assert.equal(result.value.schema,'wls.map-saved-view.v7');
 assert.deepEqual(result.value.graph,{...original,schema:'wls.saved-graph-selection.v2',review:{schema:'wls.original-review-time.v1',effectiveAt:at}});
 const bytes=await readFile(f.root+'/saved-view.json');
 assert(!bytes.includes(Buffer.from(corpus.detail.content.value)));
 const narrative=await f.send('/api/narrative',{action:'append',parentRef:null,title:'Review time steps'});assert.equal(narrative.status,200);
 const fresh=await fixture(t,{root:f.root});const restored=await fresh.send('/api/saved-view/restore',{});assert.equal(restored.status,200);
 assert.deepEqual(restored.value.saved.graph,result.value.graph);
 // A legacy caller that does not provide a new time preserves restored intent.
 assert.deepEqual((await fresh.save()).value.graph,result.value.graph);
 assert.deepEqual((await fresh.save(reference,null)).value.graph,original);
 assert.equal(JSON.parse(await readFile(f.root+'/saved-view.json')).schema,'wls.map-saved-view.v6');
 const step=await fresh.send('/api/narrative/restore',{ref:narrative.value.ref,index:0});assert.equal(step.status,200);
 assert.deepEqual(step.value.saved.graph,result.value.graph);
 assert.deepEqual((await fresh.save()).value.graph,result.value.graph);
 assert.deepEqual(await readFile(f.root+'/saved-view.json'),bytes);
});
test('new review profiles remain closed and require a delivered selected original record',async t=>{
 const f=await fixture(t);await f.load();
 const at='2026-10-19T12:00:00Z';
 assert.equal((await f.save(reference,at)).status,400);
 assert.equal((await f.save(null,at)).status,400);
 await f.select();const result=await f.save(reference,at);assert.equal(result.status,200);
 const before=await readFile(f.root+'/saved-view.json');
 for(const bad of ['',null,{},42,'2026-10-19T12:00:00.0001Z','2026-10-19']){
  if(bad===null)continue; // Explicit null is the supported clear operation.
  assert.equal((await f.save(reference,bad)).status,400);
  assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
 }
 const v=result.value;
 for(const bad of [{...v,schema:'wls.map-saved-view.v6'},{...v,graph:null},
  {...v,graph:{...v.graph,schema:'wls.saved-graph-selection.v1'}},
  {...v,graph:{...v.graph,review:null}},{...v,graph:{...v.graph,review:{...v.graph.review,authority:'invented'}}}]){
  assert.throws(()=>savedInvestigation(bad));
 }
 const held=f.hold(),pending=f.send('/api/domain-record?ref='+encodeURIComponent(reference));await held.arrived;
 assert.equal((await f.save(reference,at)).status,400);assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
 held.release();assert.equal((await pending).status,200);
});
test('review-time saves retain full graph revocation guards and prior file bytes',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save(reference,null);
 const before=await readFile(f.root+'/saved-view.json');let checks=0;
 f.hook(value=>{if(value.schema===corpus.graph.schema&&++checks===4)f.deny();});
 assert.equal((await f.save(reference,'2026-10-19T12:00:00Z')).status,403);
 assert.equal(checks,4);assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
 assert.equal((await f.load()).status,200);
});
