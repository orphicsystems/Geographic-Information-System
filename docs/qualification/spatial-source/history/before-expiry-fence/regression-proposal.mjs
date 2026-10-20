/** Deterministic delivery-fence races; immutable fixture rows, no native execution. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkServing,policyEpoch} from '/workspace/World-Logistics-System/services/pipeline/access.mjs';

const START=Date.parse('2026-10-20T12:00:00.000Z');
const PAST='2026-10-19T00:00:00.000Z';
const SOON=START+500,LATER=START+60000;
const product='corridor',purpose='fixture-access-expiry';
const iso=millis=>new Date(millis).toISOString();
const row=(ref,source)=>({
 qualificationRef:ref,sourceId:source,requiredActions:['access'],requiredPurposes:[purpose],
});

function grant(source,expiresAt,{accessExpiresAt=expiresAt}={}){
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:'fixture:author',
  rightsVersion:'fixture:1',reviewedAt:PAST,effectiveFrom:PAST,expiresAt:iso(expiresAt)};
 return {
  sourceId:source,allowedProducts:[product],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[
   action,{...gate,expiresAt:iso(action==='access'?accessExpiresAt:expiresAt)},
  ])),
 };
}

async function fixture(t,{grants=[],revocations=[]}={}){
 t.mock.timers.enable({apis:['Date'],now:START});
 const documents=new Map(),inventory=[];
 function add(id,kind,body,admittedAt=PAST){
  documents.set(id,{bytes:Buffer.from(JSON.stringify(body)),row:Object.freeze({predicate:kind})});
  inventory.push(Object.freeze({id,kind,availableAt:admittedAt,admittedAt}));
 }
 add('fixture:terms','wls:source-terms',{scope:'Authored immutable access-race fixture only.'});
 for(const [id,body] of grants)add(id,'wls:rights-qualification',body);
 for(const [id,qualificationRef,admittedAt] of revocations)
  add(id,'wls:rights-revocation',{qualificationRef},iso(admittedAt));
 Object.freeze(inventory);
 let armed=false,lists=0,reads=[];
 let onList=()=>{},onRead=()=>{};
 const ledger=Object.freeze({
  async list(){
   if(armed){lists++;await onList(lists);}
   // Membership, identifiers and policy clocks never change across the race.
   return inventory.map(item=>({...item}));
  },
  async read(id){
   if(armed){reads.push(id);await onRead(id,reads.length);}
   const value=documents.get(id);
   if(!value)throw Error('FIXTURE_MISSING:'+id);
   return {row:value.row,bytes:Buffer.from(value.bytes)};
  },
 });
 const epoch=await policyEpoch(ledger);
 return {
  ledger,epoch,
  arm(hooks={}){
   onList=hooks.onList??(()=>{});onRead=hooks.onRead??(()=>{});
   lists=0;reads=[];armed=true;
  },
  async outcome(rows){
   const outcome=await checkServing(ledger,epoch,rows,product).then(
    value=>({value}),error=>({error}),
   );
   armed=false;
   const unchanged=(await policyEpoch(ledger))===epoch;
   t.diagnostic(JSON.stringify({lists,reads,now:Date.now(),epochUnchanged:unchanged,
    returned:outcome.error?.message??outcome.value??'undefined'}));
   assert.equal(unchanged,true,'Clock changes must leave this immutable policy epoch unchanged');
   return outcome;
  },
 };
}

test('an earlier qualification cannot expire while a later qualification is being read',async t=>{
 const f=await fixture(t,{grants:[
  ['fixture:q-a',grant('fixture:a',SOON)],
  ['fixture:q-b',grant('fixture:b',LATER)],
 ]});
 f.arm({onRead(id){if(id==='fixture:q-b')t.mock.timers.setTime(SOON);}});
 const outcome=await f.outcome([row('fixture:q-a','fixture:a'),row('fixture:q-b','fixture:b')]);
 assert.equal(Date.now(),SOON);
 assert.equal(outcome.error?.message,'CURRENT_ACCESS_FENCE');
});

test('required access permission is included in the final delivery expiry bound',async t=>{
 const f=await fixture(t,{grants:[
  ['fixture:q-a',grant('fixture:a',LATER,{accessExpiresAt:SOON})],
  ['fixture:q-b',grant('fixture:b',LATER)],
 ]});
 f.arm({onRead(id){if(id==='fixture:q-b')t.mock.timers.setTime(SOON);}});
 const outcome=await f.outcome([row('fixture:q-a','fixture:a'),row('fixture:q-b','fixture:b')]);
 assert.equal(Date.now(),SOON);
 assert.equal(outcome.error?.message,'CURRENT_ACCESS_FENCE');
});

test('a grant expiring during the final awaited policy epoch scan refuses delivery',async t=>{
 const f=await fixture(t,{grants:[['fixture:q-a',grant('fixture:a',SOON)]]});
 // Current implementation: initial epoch, revocation inventory, final epoch.
 // Advance on the third and every subsequent scan, so adding another awaited
 // scan cannot accidentally make this regression stop exercising the boundary.
 f.arm({onList(count){if(count>=3)t.mock.timers.setTime(SOON);}});
 const outcome=await f.outcome([row('fixture:q-a','fixture:a')]);
 assert.equal(Date.now(),SOON);
 assert.equal(outcome.error?.message,'CURRENT_ACCESS_FENCE');
});

test('an already retained scheduled revocation becoming active during final scan refuses delivery',async t=>{
 const f=await fixture(t,{
  grants:[['fixture:q-a',grant('fixture:a',LATER)]],
  // Native admission has a one-second clock tolerance. The row can therefore
  // already exist just before its admission clock becomes current.
  revocations:[['fixture:scheduled-revocation','fixture:q-a',SOON]],
 });
 f.arm({onList(count){if(count>=3)t.mock.timers.setTime(SOON);}});
 const outcome=await f.outcome([row('fixture:q-a','fixture:a')]);
 assert.equal(Date.now(),SOON);
 assert.equal(outcome.error?.message,'CURRENT_ACCESS_FENCE');
});

test('already effective revocations remain blocked',async t=>{
 const f=await fixture(t,{
  grants:[['fixture:q-a',grant('fixture:a',LATER)]],
  revocations:[['fixture:active-revocation','fixture:q-a',START]],
 });
 f.arm();
 assert.equal((await f.outcome([row('fixture:q-a','fixture:a')])).error?.message,'CURRENT_ACCESS_FENCE');
});

test('grant expiry is exclusive at the exact current instant',async t=>{
 const f=await fixture(t,{grants:[['fixture:q-a',grant('fixture:a',START)]]});
 f.arm();
 assert.equal((await f.outcome([row('fixture:q-a','fixture:a')])).error?.message,'CURRENT_ACCESS_FENCE');
});

test('healthy fence returns the earliest relevant permission expiry as epoch milliseconds',async t=>{
 const f=await fixture(t,{grants:[
  ['fixture:q-a',grant('fixture:a',LATER,{accessExpiresAt:SOON})],
  ['fixture:q-b',grant('fixture:b',LATER+60000)],
 ]});
 f.arm();
 const outcome=await f.outcome([row('fixture:q-a','fixture:a'),row('fixture:q-b','fixture:b')]);
 assert.equal(outcome.error,undefined);
 assert.deepEqual(outcome.value,{validUntil:SOON});
 assert.ok(outcome.value.validUntil>Date.now());
});

test('healthy fence horizon stops at a relevant retained scheduled revocation',async t=>{
 const f=await fixture(t,{
  grants:[['fixture:q-a',grant('fixture:a',LATER)]],
  revocations:[['fixture:scheduled-revocation','fixture:q-a',SOON]],
 });
 f.arm();
 const outcome=await f.outcome([row('fixture:q-a','fixture:a')]);
 assert.equal(outcome.error,undefined);
 assert.deepEqual(outcome.value,{validUntil:SOON});
 assert.ok(outcome.value.validUntil>Date.now());
});

test('unrelated grant expiries and scheduled revocations do not shorten the serving horizon',async t=>{
 const f=await fixture(t,{
  grants:[
   ['fixture:q-a',grant('fixture:a',LATER)],
   ['fixture:q-unrelated',grant('fixture:unrelated',START+100)],
  ],
  revocations:[['fixture:unrelated-revocation','fixture:q-unrelated',SOON]],
 });
 f.arm();
 const outcome=await f.outcome([row('fixture:q-a','fixture:a')]);
 assert.equal(outcome.error,undefined);
 assert.deepEqual(outcome.value,{validUntil:LATER});
});

test('empty dependency sets return the explicit finite no-expiry sentinel',async t=>{
 const f=await fixture(t,{
  grants:[['fixture:q-unrelated',grant('fixture:unrelated',START)]],
  revocations:[['fixture:active-unrelated-revocation','fixture:q-unrelated',START]],
 });
 f.arm();
 const outcome=await f.outcome([]);
 assert.equal(outcome.error,undefined);
 assert.deepEqual(outcome.value,{validUntil:Number.MAX_SAFE_INTEGER});
});
