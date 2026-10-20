import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {jsonWire} from '../contracts/json-wire.ts';
import {reduce} from '../contracts/map-workbench/state.ts';
import {defaultLayerPresentation,presentationOf,layerPresentation} from '../contracts/map-workbench/layer-presentation.ts';
import {layerRegistry,authorizePair} from '../services/map-browser-bff/layers.mjs';
import {savedInvestigation} from '../services/map-browser-bff/saved-investigation.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const cutoff='2026-10-18T17:00:00Z';
async function server(t,reader,root){
 const app=createMapServer(reader,{storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;let headers={origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap};
 const send=async(path,body)=>{const r=await fetch(origin+path,{headers,...(body?{method:'POST',body:jsonWire(body)}:{})});return {status:r.status,value:await r.json()};};
 const session=(await send('/api/session',{client:'map-workbench'})).value;headers={origin,'content-type':'application/json','x-wls-session':session.sessionToken};
 t.after(async()=>{if(app.server.listening)await new Promise(r=>app.server.close(r));});return {app,send,session};
}
function intent(state,layers,requestId='fixture:layer-intent'){
 return {schema:'wls.map-layer-event.v1',requestId,session:state.session,generation:state.generation+1,
  capability:'view',origin:'web',action:'layer-presentation',payload:{projectionId:state.projectionId,layers}};
}
test('presentation changes preserve immutable host provenance and reject stale scopes or injected authority',()=>{
 const projection={id:'fixture:projection',dataMode:'synthetic-main',rows:[{assertion:{support:[{artifactDigest:'sha256:'+'1'.repeat(64)}]}}]};
 const layers=layerRegistry(projection,null),state={schema:'wls.map-view.v1',session:'fixture:session',generation:0,projectionId:projection.id,seen:[],layers};
 const requested=defaultLayerPresentation();requested[0].visible=false;requested[0].opacity=.4;requested[0].order=1;requested[1].order=0;
 const e=intent(state,requested),next=reduce(state,e,[]);
 assert.deepEqual(presentationOf(next.layers),requested);assert.deepEqual(next.layers[0].sourceRefs,layers[0].sourceRefs);assert.equal(next.layers[0].rightsRef,null);
 assert.equal(next.layers[0].revision,projection.id);assert.equal(next.layers[1].sourceMode,'not-activated');assert.deepEqual(reduce(next,e,[]),next);
 assert.throws(()=>reduce(state,{...e,payload:{...e.payload,projectionId:'other'}},[]),/projection/);
 assert.throws(()=>reduce(state,{...e,payload:{...e.payload,layers:[{...requested[0],sourceRefs:['forged']},requested[1]]}},[]));
 assert.throws(()=>layerPresentation([{...requested[0],order:0},{...requested[1],order:0}]));
 assert.throws(()=>reduce({...state,layers:[]},e,[]),/registry/);
 assert.equal(layers[0].visible,true);
});
test('saved layer presentation and exact comparison survive restart without substituting a later loaded view',async t=>{
 const root=await mkdtemp('/tmp/wls-layer-saved-');t.after(()=>rm(root,{recursive:true,force:true}));
 const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
 const first=await server(t,reader,root);
 const earlier=(await first.send('/api/projection?product=corridor&cutoff=2026-10-18T12:30:00Z')).value.projection;
 const loaded=await first.send('/api/projection?product=corridor&cutoff='+cutoff);assert.equal(loaded.status,200);
 assert.equal(loaded.value.comparisonProjection.id,earlier.id);
 const desired=defaultLayerPresentation();desired[0].visible=false;desired[0].opacity=.37;desired[0].order=1;desired[1].order=0;
 assert.equal((await first.send('/api/event',intent(loaded.value.state,desired))).status,200);
 const saved=await first.send('/api/saved-view',{projectionId:loaded.value.projection.id});assert.equal(saved.status,200);assert.equal(saved.value.schema,'wls.map-saved-view.v4');
 assert.equal(saved.value.comparison.projectionId,earlier.id);assert.deepEqual(saved.value.layerPresentation,desired);
 await new Promise(r=>first.app.server.close(r));
 const second=await server(t,reader,root);
 await second.send('/api/projection?product=materials&cutoff='+cutoff);
 const restored=await second.send('/api/saved-view/restore',{});assert.equal(restored.status,200);
 assert.equal(restored.value.comparisonProjection.id,earlier.id);assert.equal(restored.value.projection.id,loaded.value.projection.id);
 assert.deepEqual(presentationOf(restored.value.state.layers),desired);
 assert.notEqual(restored.value.state.session,loaded.value.state.session);
 const cross=await second.send('/api/projection?product=procurement&cutoff='+cutoff);assert.equal(cross.value.comparisonProjection,null);
 assert.equal(cross.value.state.layers.find(r=>r.id==='previous').sourceMode,'not-activated');
});
test('comparison policy revocation removes both layers and refuses saved historical scope',async t=>{
 const root=await mkdtemp('/tmp/wls-layer-rights-');t.after(()=>rm(root,{recursive:true,force:true}));
 const base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));let denied=null;
 const reader={...base,authorizeDelivery:async p=>{if(p.id===denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});}};
 const {send}=await server(t,reader,root);
 const earlier=(await send('/api/projection?product=corridor&cutoff=2026-10-18T12:30:00Z')).value.projection;
 const current=(await send('/api/projection?product=corridor&cutoff='+cutoff)).value;
 assert.equal((await send('/api/saved-view',{projectionId:current.projection.id})).status,200);
 denied=earlier.id;assert.equal((await send('/api/state')).status,403);
 const cleared=await send('/api/state');assert.equal(cleared.status,200);assert.deepEqual(cleared.value.state.layers,[]);
 assert.equal((await send('/api/saved-view/restore',{})).status,403);
});
test('recorded pair requires a stable policy epoch and saved comparison metadata cannot cross scope',async()=>{
 const p={id:'recorded:current',dataMode:'recorded'},c={id:'recorded:previous',dataMode:'recorded'};
 await assert.rejects(authorizePair({},p,c),/policy-fence/);
 let epoch=0;await assert.rejects(authorizePair({currentPolicyEpoch:async()=>epoch++,authorizeDelivery:async()=>Object.freeze({validUntil:Number.MAX_SAFE_INTEGER})},p,c),e=>e.code==='rights-blocked');
 const saved={schema:'wls.map-saved-view.v3',state:{product:'corridor',cutoff,projectionId:p.id,selectedId:null,camera:{longitude:-0,latitude:43,zoom:6}},projectionRef:'admission:current',dataMode:'recorded',readOnly:true,narrative:{title:'Fixture',note:''},read:null,layerPresentation:defaultLayerPresentation(),comparison:{product:'corridor',cutoff,projectionId:c.id,projectionRef:'admission:previous',dataMode:'recorded'}};
 assert(Object.is(savedInvestigation(saved).state.camera.longitude,-0));
 for(const change of [{product:'materials'},{projectionId:p.id},{dataMode:'synthetic-main',projectionRef:null},{sourceUrl:'https://example.invalid'}])assert.throws(()=>savedInvestigation({...saved,comparison:{...saved.comparison,...change}}));
});
