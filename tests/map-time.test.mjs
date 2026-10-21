import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {TimeNavigation,timeWindow,availableTimes} from '../apps/map-workbench/time-navigation.ts';
import {mapTime} from '../contracts/map-workbench/time.ts';
import {savedInvestigation} from '../services/map-browser-bff/saved-investigation.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const cutoff='2026-10-18T17:42:19.123Z';
test('available record times preserve distinct same-hour instants and original precision with bounded unknown coverage',()=>{
 const rows=['2026-10-18T17:00:00.123Z','2026-10-18T17:00:00.124Z','2026-10-18T17:00:00Z','2026-10-18T17:00:00.000Z',null,'2026-10-18T17:00:00.1234Z','2026-10-19T00:00:00Z'].map(availableAt=>({availableAt}));
 const result=availableTimes(rows,cutoff);assert.equal(result.times.length,4);assert.equal(result.unsupported,3);
 assert(result.times.includes(rows[0].availableAt)&&result.times.includes(rows[1].availableAt));
 assert.throws(()=>availableTimes(Array(101).fill(rows[0]),cutoff));
 assert.equal(mapTime(cutoff,true),cutoff);assert.throws(()=>mapTime(cutoff));
 const range=timeWindow(cutoff);assert.equal(range.end.toISOString(),cutoff);assert.equal(range.end-range.start,16*3600000);
 assert.equal(timeWindow('0001-01-01T00:30:00.000Z').steps,0);
});
class Slider{
 listeners=new Map();state={currentDate:new Date(cutoff),isPlaying:false};loop=true;speed=100;start=null;end=null;
 on(type,f){this.listeners.set(type,f);}off(type,f){if(this.listeners.get(type)===f)this.listeners.delete(type);}
 emit(type){this.listeners.get(type)?.();}getState(){return this.state;}
 pause(){this.state.isPlaying=false;}setSpeed(ms){this.speed=ms;}setLoop(v){this.loop=v;}
 setRange(start,end){this.start=start;this.end=end;this.emit('change');}
 goTo(date){this.state.currentDate=date;this.emit('change');}
}
test('navigation coalesces, cancels, preserves the anchored window and bounds playback without feedback events',async()=>{
 let invalidations=0;const slider=new Slider(),requests=[],navigation=new TimeNavigation(slider,t=>requests.push(t),()=>invalidations++);
 navigation.commit(cutoff);assert.deepEqual(requests,[]);const start=slider.start;
 slider.goTo(new Date('2026-10-18T15:42:19.123Z'));slider.goTo(new Date('2026-10-18T16:42:19.123Z'));assert.equal(invalidations,2);assert.equal(navigation.hasPending,true);navigation.flush();assert.equal(navigation.hasPending,false);
 assert.deepEqual(requests,['2026-10-18T16:42:19.123Z']);navigation.commit(requests[0],false);assert.equal(slider.start,start);
 slider.setSpeed(100);slider.setLoop(true);assert.equal(slider.speed,1000);assert.equal(slider.loop,false);
 slider.setSpeed(5000);slider.state.isPlaying=true;slider.emit('play');assert.equal(slider.speed,5000);for(let i=0;i<16;i++)slider.emit('change');assert.equal(slider.state.isPlaying,false);
 navigation.cancel();await new Promise(r=>setTimeout(r,200));assert.equal(requests.length,1);
 navigation.commit('2026-10-18T17:00:00.000Z');slider.goTo(new Date('2026-10-18T16:00:00Z'));navigation.flush();assert.equal(requests.at(-1),'2026-10-18T16:00:00.000Z');
 navigation.dispose();assert.equal(slider.listeners.size,0);slider.goTo(new Date());navigation.flush();assert.equal(requests.length,2);
});
test('current-retained mode keeps the committed cutoff and does not emit a cutoff event',()=>{
 const slider=new Slider(),requests=[],navigation=new TimeNavigation(slider,t=>requests.push(t));
 navigation.commit(cutoff);
 navigation.setMode('current-retained');
 slider.goTo(new Date('2026-10-18T12:00:00.000Z'));
 navigation.flush();
 assert.equal(navigation.mode,'current-retained');
 assert.equal(navigation.hasPending,false);
 assert.deepEqual(requests,[]);
 assert.equal(slider.state.isPlaying,false);
 assert.throws(()=>navigation.setMode('valid-at-system-as-of'));
 navigation.setMode('system-available-as-of');
 slider.goTo(new Date('2026-10-18T16:42:19.123Z'));
 navigation.flush();
 assert.deepEqual(requests,['2026-10-18T16:42:19.123Z']);
});
async function serve(t,reader,root){
 const app=createMapServer(reader,{storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body,signal)=>{const r=await fetch(origin+path,{headers,signal,...(body?{method:'POST',body:JSON.stringify(body)}:{})});return {status:r.status,value:await r.json()};};
 const session=(await send('/api/session',{client:'map-workbench'})).value;headers={origin,'content-type':'application/json','x-wls-session':session.sessionToken};
 t.after(async()=>{if(app.server.listening)await new Promise(r=>app.server.close(r));});return {app,send};
}
test('millisecond projection and comparison cutoffs survive save/restart while legacy profiles remain strict',async t=>{
 const root=await mkdtemp('/tmp/wls-time-saved-');t.after(()=>rm(root,{recursive:true,force:true}));
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8')),first=await serve(t,reader,root);
 for(const suffix of ['&mode=current-retained','&mode=valid-at-system-as-of&effectiveAt=2026-10-18T17:00:00Z','&effectiveAt=2026-10-18T17:00:00Z'])assert.equal((await first.send('/api/projection?product=corridor&cutoff='+cutoff+suffix)).status,400);
 assert.equal((await first.send('/api/projection?product=corridor&cutoff=2026-10-18T17:00:00.1234Z')).status,400);
 const earlier=(await first.send('/api/projection?product=corridor&cutoff=2026-10-18T12:30:00.000Z')).value.projection;
 const current=(await first.send('/api/projection?product=corridor&cutoff='+cutoff)).value;
 const saved=await first.send('/api/saved-view',{projectionId:current.projection.id});assert.equal(saved.status,200);assert.equal(saved.value.schema,'wls.map-saved-view.v4');
 assert.equal(saved.value.state.cutoff,cutoff);assert.equal(saved.value.comparison.cutoff,earlier.cutoff);
 assert.throws(()=>savedInvestigation({...saved.value,schema:'wls.map-saved-view.v3'}));
 const legacy={...saved.value,schema:'wls.map-saved-view.v3',state:{...saved.value.state,cutoff:'2026-10-18T17:00:00Z'},comparison:null};assert.deepEqual(savedInvestigation(legacy),legacy);
 await new Promise(r=>first.app.server.close(r));const second=await serve(t,reader,root);
 const reopened=await second.send('/api/saved-view/restore',{});assert.equal(reopened.status,200);
 assert.equal(reopened.value.projection.id,current.projection.id);assert.equal(reopened.value.projection.cutoff,cutoff);assert.equal(reopened.value.comparisonProjection.id,earlier.id);
});
test('disconnected projection receives cancellation and cannot commit even when a reader completes after abort',async t=>{
 const base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 let release,started,aborted,finished;
 const start=new Promise(r=>started=r),abort=new Promise(r=>aborted=r),finish=new Promise(r=>finished=r),gate=new Promise(r=>release=r);
 const reader={...base,query:async(params,signal)=>{if(params.get('cutoff')===cutoff){signal.addEventListener('abort',aborted,{once:true});started();await gate;const value=base.query(params);finished();return value;}return base.query(params,signal);}};
 const {send}=await serve(t,reader);const before=(await send('/api/projection?product=corridor&cutoff=2026-10-18T12:30:00Z')).value;
 const controller=new AbortController();const pending=send('/api/projection?product=corridor&cutoff='+cutoff,undefined,controller.signal);
 const rejected=assert.rejects(pending,e=>e.name==='AbortError');await start;controller.abort();await rejected;await abort;
 release();await finish;await new Promise(r=>setImmediate(r));
 const after=(await send('/api/state')).value.state;assert.equal(after.projectionId,before.projection.id);assert.equal(after.generation,before.state.generation);
});
