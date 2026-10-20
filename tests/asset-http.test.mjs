/**
 * Real HTTP checks belong in the retained-spatial integration proposal. These
 * controlled response events prove ownership independently of kernel buffering.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,getEventListeners} from 'node:events';
import {performance} from 'node:perf_hooks';
import {sendAssetResponse} from '../services/map-browser-bff/asset-http.mjs';
import {jsonWire} from '../contracts/json-wire.ts';

const NOW=Date.parse('2026-10-20T12:00:00Z');
const failed=code=>error=>error?.code===code;
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const timedContexts=new WeakSet();

class ControlledResponse extends EventEmitter{
 constructor(){
  super();this.headersSent=false;this.writableEnded=false;
  this.writableFinished=false;this.destroyed=false;this.calls=[];
 }
 writeHead(status,headers){
  this.calls.push(['writeHead',status,headers]);this.beforeWrite?.();
  this.headersSent=true;this.status=status;this.headers={...headers};return this;
 }
 end(bytes){
  this.calls.push(['end',bytes]);this.body=Buffer.from(bytes);
  this.writableEnded=true;this.onEnd?.();return this;
 }
 finish(){this.writableFinished=true;this.emit('finish');}
 close(){this.destroyed=true;this.emit('close');}
 destroy(){this.destroyed=true;this.calls.push(['destroy']);this.emit('close');return this;}
}

function setup(t){
 if(!timedContexts.has(t)){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:NOW});timedContexts.add(t);
 }
 const res=new ControlledResponse(),controller=new AbortController();
 const context={res,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'},check(){}};
 const options={signal:controller.signal,deadline:performance.now()+10000,validUntil:NOW+1000};
 const bytes={kind:'bytes',status:206,headers:{'Content-Type':'image/tiff','Content-Range':'bytes 2-5/8'},body:Buffer.from([2,3,4,5])};
 const descriptor={kind:'descriptor',status:200,headers:{'Content-Type':'application/json'},body:{schema:'fixture:handle',signed:-0}};
 t.after(()=>{if(!res.destroyed&&!res.writableFinished)res.destroy();});
 return {res,controller,context,options,bytes,descriptor};
}

function noListeners(f){
 for(const event of ['finish','close','error'])assert.equal(f.res.listenerCount(event),0,event);
 assert.equal(getEventListeners(f.controller.signal,'abort').length,0,'abort listener released');
}

test('sender synchronously commits exact bytes but owns completion through finish',{timeout:10000},async t=>{
 const f=setup(t);let checks=0,settled=false;
 f.context.check=()=>{checks++;assert.equal(f.res.headersSent,false);};
 f.res.beforeWrite=()=>{
  for(const event of ['finish','close','error'])assert.equal(f.res.listenerCount(event),1);
  assert.equal(getEventListeners(f.controller.signal,'abort').length,1);
 };
 const returned=sendAssetResponse(f.context,f.bytes,f.options);
 assert.deepEqual(Object.keys(returned),['finished']);
 assert(returned.finished instanceof Promise);
 assert.equal(f.res.headersSent,true,'Commit occurs before the sender returns');
 assert.equal(checks,2);assert.deepEqual(f.res.body,f.bytes.body);
 assert.equal(f.res.headers['Content-Length'],'4');assert.equal(f.res.headers['Content-Range'],'bytes 2-5/8');
 assert.equal(f.res.headers['Cache-Control'],'no-store');
 returned.finished.then(()=>{settled=true;});
 await turn();assert.equal(settled,false,'end() alone does not release transport capacity');
 f.res.finish();await returned.finished;assert.equal(settled,true);noListeners(f);
 // A later close after successful finish does not change the resolved result.
 f.res.close();await returned.finished;
});

test('listeners precede end even when the response finishes synchronously',{timeout:10000},async t=>{
 const f=setup(t);f.res.onEnd=()=>f.res.finish();
 const {finished}=sendAssetResponse(f.context,f.descriptor,f.options);
 assert.deepEqual(f.res.body,Buffer.from(jsonWire(f.descriptor.body)));
 assert.match(f.res.body.toString(),/"signed":-0(?:\.0)?/);
 await finished;noListeners(f);
});

test('early close rejects held response; close after native writableFinished succeeds',{timeout:10000},async t=>{
 for(const complete of [false,true]){
  const f=setup(t),{finished}=sendAssetResponse(f.context,f.bytes,f.options);
  const expected=complete?finished:assert.rejects(finished,failed('asset-response-closed'));
  f.res.writableFinished=complete;f.res.close();await expected;noListeners(f);
 }
});

test('socket failure and owner cancellation reject and release all listeners',{timeout:10000},async t=>{
 for(const mode of ['error','abort']){
  const f=setup(t),{finished}=sendAssetResponse(f.context,f.bytes,f.options);
  const rejected=assert.rejects(finished,failed(mode==='abort'?'asset-read-cancelled':'asset-response-unavailable'));
  if(mode==='abort')f.controller.abort();else f.res.emit('error',Error('private socket detail'));
  await rejected;noListeners(f);
  if(mode==='abort')assert.equal(f.res.destroyed,true,'Cancellation tears down queued bytes');
 }
});

test('late host failure before write is rejected without committing bytes',{timeout:10000},async t=>{
 const f=setup(t);let checks=0;
 f.context.check=()=>{if(++checks===2)throw Object.assign(Error('fixture-view-changed'),{code:'fixture-view-changed'});};
 const {finished}=sendAssetResponse(f.context,f.bytes,f.options);
 await assert.rejects(finished,failed('fixture-view-changed'));
 assert.deepEqual(f.res.calls,[]);noListeners(f);
});

test('source expiry reached during either synchronous host check prevents commit',{timeout:10000},async t=>{
 for(const checkNumber of [1,2]){
  const f=setup(t);let count=0;
  f.context.check=()=>{if(++count===checkNumber)t.mock.timers.setTime(f.options.validUntil);};
  if(checkNumber===1)assert.throws(()=>sendAssetResponse(f.context,f.bytes,f.options),failed('rights-blocked'));
  else await assert.rejects(sendAssetResponse(f.context,f.bytes,f.options).finished,failed('rights-blocked'));
  assert.deepEqual(f.res.calls,[]);noListeners(f);
  t.mock.timers.setTime(NOW);
 }
});

test('serialization precedes the last actual wall-clock check',{timeout:10000},async t=>{
 const f=setup(t);let encoded=false;
 // jsonWire uses own descriptor inspection and rejects accessor-bearing values.
 // Intercept that public JS operation to simulate time consumed by serialization
 // without a timing sleep or replacing the module under test.
 const original=Object.getOwnPropertyDescriptors;
 t.mock.method(Object,'getOwnPropertyDescriptors',value=>{
  const result=original(value);
  if(value===f.descriptor.body){encoded=true;t.mock.timers.setTime(f.options.validUntil);}
  return result;
 });
 assert.throws(()=>sendAssetResponse(f.context,f.descriptor,f.options),failed('rights-blocked'));
 assert.equal(encoded,true,'Clock advanced while producing the actual descriptor body');
 assert.deepEqual(f.res.calls,[]);noListeners(f);
});

test('already unavailable response, signal, deadline or rights never writes',{timeout:10000},async t=>{
 for(const mode of ['aborted','destroyed','headers','ended','deadline','rights']){
  const f=setup(t);
  if(mode==='aborted')f.controller.abort();
  if(mode==='destroyed')f.res.destroyed=true;
  if(mode==='headers')f.res.headersSent=true;
  if(mode==='ended')f.res.writableEnded=true;
  if(mode==='deadline')f.options.deadline=performance.now()-1;
  if(mode==='rights')f.options.validUntil=NOW;
  const expected=mode==='deadline'?'asset-read-time-budget':mode==='rights'?'rights-blocked':'asset-response-unavailable';
  assert.throws(()=>sendAssetResponse(f.context,f.bytes,f.options),failed(expected));
  assert.deepEqual(f.res.calls,[]);noListeners(f);
 }
});

test('pre-header and post-header write exceptions settle ownership without another write',{timeout:10000},async t=>{
 for(const committed of [false,true]){
  const f=setup(t),failure=Error('fixture-write-failed');
  if(committed)f.res.end=function(){throw failure;};
  else f.res.writeHead=function(){throw failure;};
  const {finished}=sendAssetResponse(f.context,f.bytes,f.options);
  await assert.rejects(finished,error=>error===failure);
  assert.equal(f.res.destroyed,committed);noListeners(f);
 }
});

test('unfinished responses close at the earlier source/session horizon or monotonic deadline',{timeout:10000},async t=>{
 let monotonic=100;
 t.mock.method(performance,'now',()=>monotonic);
 for(const earlier of ['rights','deadline']){
  const f=setup(t);t.mock.timers.setTime(NOW);monotonic=100;
  f.options.validUntil=NOW+(earlier==='rights'?25:1000);
  f.options.deadline=100+(earlier==='deadline'?25:1000);
  const {finished}=sendAssetResponse(f.context,f.bytes,f.options);
  const rejected=assert.rejects(finished,failed('asset-response-expired'));
  // end() leaves the response queued. The owner closes it at exactly the first
  // boundary even though no socket finish/close event arrives on its own.
  monotonic+=24;t.mock.timers.tick(24);
  assert.equal(f.res.destroyed,false);assert.equal(f.res.writableFinished,false);
  monotonic+=1;t.mock.timers.tick(1);
  await rejected;assert.equal(f.res.destroyed,true);noListeners(f);
 }
});

test('completion and early close clear expiry timers instead of destroying later responses',{timeout:10000},async t=>{
 for(const event of ['finish','close']){
  const f=setup(t);t.mock.timers.setTime(NOW);
  const {finished}=sendAssetResponse(f.context,f.bytes,f.options);
  const result=event==='finish'?finished:assert.rejects(finished,failed('asset-response-closed'));
  if(event==='finish')f.res.finish();else f.res.close();
  await result;
  const destroys=f.res.calls.filter(([name])=>name==='destroy').length;
  t.mock.timers.tick(20000);
  assert.equal(f.res.calls.filter(([name])=>name==='destroy').length,destroys);
  noListeners(f);
 }
});
