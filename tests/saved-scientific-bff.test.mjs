import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {jsonWire} from '../contracts/json-wire.ts';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {savedInvestigation} from '../services/map-browser-bff/saved-investigation.mjs';
import {pinScientific} from '../contracts/map-workbench/saved-scientific.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/scientific-display-corpus.json',import.meta.url),'utf8'));
const {scope}=corpus;
async function fixture(t,options={}){
 const root=options.root??await mkdtemp('/tmp/wls-saved-science-');
 if(!options.root)t.after(()=>rm(root,{recursive:true,force:true}));
 let revoked=false,changed=false,empty=false,hold=null,hook=null;const delivered=new WeakSet(),reads=[];
 const projection={id:'projection:saved-science',releaseRef:'release:saved-science',admissionRef:scope.projectionRef,
  dataMode:'recorded',cutoff:scope.cutoff,inputCutoff:scope.inputCutoff,rows:[]};
 const reader={hasScientificPins:true,query:async params=>({...projection,cutoff:params.get('cutoff')}),
  currentPolicyEpoch:async()=>revoked?'policy:2':'policy:1',
  authorizeDelivery:async(value,opts)=>{
   if(hook)await hook(value,opts);
   if(delivered.has(value)&&revoked)throw Object.assign(Error('revoked'),{code:'rights-blocked'});
   return Object.freeze({validUntil:Date.now()+60000});
  },
  scientificContext:async(args,opts)=>{
   reads.push({args,opts});if(hold){const gate=hold;hold=null;gate.arrive();await gate.wait;}
   const value=structuredClone(args.ref?corpus.details.find(d=>d.entry.occurrenceRef===args.ref):corpus.history);
   if(!value)throw Error('scientific-unavailable');
   if(changed)value.purpose='changed:purpose';if(empty&&!args.ref)value.entries=[];
   delivered.add(value);return value;
  }};
 const app=createMapServer(reader,{storageRoot:root,initialCutoff:scope.cutoff,enableNarratives:true,...(options.clock?{clock:options.clock}:{})});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>app.server.close(r)));
 const origin='http://127.0.0.1:'+app.server.address().port;
 let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body)=>{const r=await fetch(origin+path,{headers,...(body!==undefined?{method:'POST',body:jsonWire(body)}:{})});return {status:r.status,value:await r.json()};};
 const session=await send('/api/session',{client:'map-workbench'});headers={origin,'content-type':'application/json','x-wls-session':session.value.sessionToken};
 const load=()=>send('/api/projection?'+new URLSearchParams({product:scope.product,cutoff:scope.cutoff}));
 const select=async(index=0)=>{assert.equal((await send('/api/scientific-results')).status,200);assert.equal((await send('/api/scientific-result?ref='+corpus.details[index].entry.occurrenceRef)).status,200);};
 const save=(ref=corpus.details[0].entry.occurrenceRef)=>send('/api/saved-view',{projectionId:projection.id,narrative:{title:'Pinned scientific selection',note:'Private receipt note'},readRequestId:null,scientificRef:ref});
 return {root,send,load,select,save,reads,projection,deny(){revoked=true;},change(){changed=true;},empty(){empty=true;},hook(fn){hook=fn;},hold(){let arrive,release;const arrived=new Promise(r=>arrive=r),wait=new Promise(r=>release=r);hold={arrive,wait};return {arrived,release};}};
}

test('saved scientific v5 is inert, exact and closed while v2-v4 remain readable',async t=>{
 const f=await fixture(t);await f.load();await f.select();const saved=await f.save();assert.equal(saved.status,200);
 assert.equal(saved.value.schema,'wls.map-saved-view.v5');assert.deepEqual(saved.value.scientific,pinScientific(corpus.history,corpus.details[0],scope));
 for(const schema of ['wls.map-saved-view.v2','wls.map-saved-view.v3','wls.map-saved-view.v4']){
  const old={...saved.value,schema};delete old.scientific;if(schema.endsWith('v2')){delete old.layerPresentation;delete old.comparison;old.state={...old.state,cutoff:'2026-10-20T17:25:34Z'};}
  if(schema.endsWith('v3'))old.state={...old.state,cutoff:'2026-10-20T17:25:34Z'};
  assert.doesNotThrow(()=>savedInvestigation(old));assert.throws(()=>savedInvestigation({...old,scientific:null}));
 }
 const forged=structuredClone(saved.value);forged.scientific.permission={allowed:true};assert.throws(()=>savedInvestigation(forged));
 assert(f.reads.every(r=>r.opts.signal instanceof AbortSignal&&Number.isFinite(r.opts.deadline)));
});

test('save requires a delivered selected receipt; null explicitly saves no scientific selection',async t=>{
 const f=await fixture(t);await f.load();assert.equal((await f.save()).status,400);
 await f.select();assert.equal((await f.save(corpus.details[1].entry.occurrenceRef)).status,400);
 assert.equal((await f.save(null)).value.scientific,null);
 await f.select();await f.send('/api/scientific-results');assert.equal((await f.save()).status,400);
});

test('fresh session restores exact original receipt and narrative; no replacement after changed or missing receipt',async t=>{
 const f=await fixture(t);await f.load();await f.select();assert.equal((await f.save()).status,200);
 const narrative=await f.send('/api/narrative',{action:'append',parentRef:null,title:'Scientific steps'});assert.equal(narrative.status,200);
 const fresh=await fixture(t,{root:f.root});
 const reopened=await fresh.send('/api/saved-view/restore',{});assert.equal(reopened.status,200);assert.equal(reopened.value.saved.scientific.entry.occurrenceRef,corpus.details[0].entry.occurrenceRef);
 assert.equal((await fresh.send('/api/narrative/restore',{ref:narrative.value.ref,index:0})).status,200);
 const prior=(await fresh.send('/api/state')).value.state;
 fresh.change();assert.equal((await fresh.send('/api/saved-view/restore',{})).status,400);assert.deepEqual((await fresh.send('/api/state')).value.state,prior);
 const missing=await fixture(t,{root:f.root});missing.empty();assert.equal((await missing.send('/api/saved-view/restore',{})).status,400);
 const bytes=await readFile(f.root+'/saved-view.json','utf8');assert(!bytes.includes('parameters'));assert(!bytes.includes('output'));assert(!bytes.includes('validUntil'));
});

test('scientific source loss independently refuses saved views and hides narrative notes',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();
 assert.equal((await f.send('/api/narrative',{action:'append',parentRef:null,title:'Scientific steps'})).status,200);
 f.deny();assert.equal((await f.send('/api/saved-view/restore',{})).status,403);
 const narrative=await f.send('/api/narrative');assert.equal(narrative.status,200);assert.equal(narrative.value.steps[0].status,'unavailable');assert(!jsonWire(narrative).includes('Private receipt note'));
 assert.equal((await f.load()).status,200);
});

test('a late restore cannot overwrite a newer view generation',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();const held=f.hold();
 const restoring=f.send('/api/saved-view/restore',{});await held.arrived;await f.load();const current=(await f.send('/api/state')).value.state;held.release();
 assert.equal((await restoring).status,400);assert.deepEqual((await f.send('/api/state')).value.state,current);
});

test('a changed selection during save leaves the previous saved file intact',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save(null);const before=await readFile(f.root+'/saved-view.json');
 const held=f.hold(),saving=f.save();await held.arrived;await f.send('/api/scientific-result?ref='+corpus.details[1].entry.occurrenceRef);held.release();
 assert.equal((await saving).status,400);assert.deepEqual(await readFile(f.root+'/saved-view.json'),before);
});

test('current permission is checked again after detail/history preflight',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save();let checks=0;
 // Match the actual closed history schema rather than relying on display labels.
 f.hook(value=>{if(value.schema===corpus.history.schema&&++checks===2)f.deny();});
 assert.equal((await f.send('/api/saved-view/restore',{})).status,403);
});


test('saved restore shares its deadline through the final authorization and never commits on expiry',async t=>{
 let now=100;t.mock.method(performance,'now',()=>now);
 const f=await fixture(t);await f.load();await f.select();await f.save();const before=(await f.send('/api/state')).value.state;
 let checks=0,deadline;f.hook((value,opts)=>{
  if(value.schema===corpus.history.schema){deadline??=opts.deadline;assert.equal(opts.deadline,deadline);if(++checks===2)now=deadline;}
 });
 assert.equal((await f.send('/api/saved-view/restore',{})).status,400);
 f.hook(null);assert.deepEqual((await f.send('/api/state')).value.state,before);
});

test('a session expiring during preflight cannot restore or expose saved metadata',async t=>{
 let now=Date.now();const f=await fixture(t,{clock:()=>now});await f.load();await f.select();await f.save();
 f.hook(value=>{if(value.schema===corpus.history.schema)now+=900001;});
 const restored=await f.send('/api/saved-view/restore',{});assert.equal(restored.status,400);
 assert(!jsonWire(restored).includes('Private receipt note'));assert(!jsonWire(restored).includes('occurrenceRef'));
});

test('scientific revocation at the file commit guard preserves the previous saved bytes',async t=>{
 const f=await fixture(t);await f.load();await f.select();await f.save(null);
 const original=await readFile(f.root+'/saved-view.json');let checks=0;
 f.hook(value=>{if(value.schema===corpus.history.schema&&++checks===3)f.deny();});
 assert.equal((await f.save()).status,403);assert.equal(checks,3);
 assert.deepEqual(await readFile(f.root+'/saved-view.json'),original);
});

test('an older state poll refuses as stale when a newly authorized history replaces its guard',async t=>{
 const f=await fixture(t);await f.load();await f.select();let arrive,release,used=false;
 const arrived=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);
 f.hook(async value=>{if(!used&&value.schema===corpus.history.schema){used=true;arrive();await gate;}});
 const polling=f.send('/api/state');await arrived;
 assert.equal((await f.send('/api/scientific-results')).status,200);release();
 const obsolete=await polling;assert.equal(obsolete.status,400);assert.equal(obsolete.value.code,'stale-retained-view');
 f.hook(null);assert.equal((await f.send('/api/scientific-result?ref='+corpus.details[0].entry.occurrenceRef)).status,200);
});
