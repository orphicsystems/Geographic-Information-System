import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync}from'node:fs';
import {reduce,validateEvent,layerIntent,annotationRevision,assetFrame}from'../contracts/map-workbench/state.ts';
const state={schema:'wls.map-view.v1',session:'fixture:session',generation:0,projectionId:'fixture:projection',cutoff:'2026-10-18T17:00:00Z',selectedId:null,selectionOrigin:'native',seen:[],staleSelection:false,camera:{longitude:-81,latitude:43,zoom:4},layers:[]};
const event={schema:'wls.map-event.v1',requestId:'fixture:request',session:'fixture:session',generation:1,capability:'view',origin:'web',action:'select',payload:{domainId:'domain:restriction',projectionId:'fixture:projection'}};
test('semantic selection is idempotent, namespaced, snapshot-bound and preserves missing selections',()=>{
 let s=reduce(state,event,[]);assert.equal(s.selectedId,'domain:restriction');assert.equal(s.staleSelection,true);assert.deepEqual(reduce(s,event,[]),s);
 assert.throws(()=>reduce(s,{...event,payload:{...event.payload,domainId:'changed'}},[]),/idempotency_conflict/);
 assert.throws(()=>reduce(s,{...event,requestId:'another',generation:0},[]),/stale_generation/);
 assert.throws(()=>reduce(s,{...event,session:'old'},[]),/stale_session/);
 assert.throws(()=>reduce(s,{...event,requestId:'another',generation:2,payload:{...event.payload,projectionId:'different'}},[]),/projection_mismatch/);
 assert.throws(()=>validateEvent({...event,capability:'execute'}));assert.throws(()=>validateEvent({...event,action:'fetch',payload:{url:'http://localhost'}}));
});
test('one layer registry preserves rights and source refs; annotations conflict and spatial transforms refuse',()=>{
 const layers=[{id:'layer:one',revision:'v1',visible:true,opacity:1,order:0,sourceMode:'synthetic-main',rightsRef:'fixture:rights',sourceRefs:['evidence:one']}];
 const next=layerIntent(layers,'layer:one',{visible:false,opacity:.5,order:1});assert.equal(layers[0].visible,true);assert.deepEqual(next[0].sourceRefs,layers[0].sourceRefs);
 const draft={id:'annotation:one',parentRevision:null,author:'fixture:analyst',reason:'Hypothesis only',geometry:{type:'Point',coordinates:[-81,43]},frame:'EPSG:4326/lon-lat',evidenceRefs:[],status:'draft'};
 const one=annotationRevision(null,draft);assert.equal(one.canonicalAdmission,false);
 assert.throws(()=>annotationRevision({id:'annotation:one',revision:1},{...draft,parentRevision:0}),/conflict/);
 assert.throws(()=>assetFrame('EPSG:4326/lon-lat','NAVD88','m','WGS84-ellipsoid'));
 assert.throws(()=>assetFrame('EPSG:4326/lon-lat',null,'m',null));
});
test('18 immutable review snapshots remain separate from the four selected runtime controls',()=>{
 const pins=JSON.parse(readFileSync(new URL('../docs/map-workbench/github-review-pins.json',import.meta.url),'utf8'));
 assert.equal(pins.references.length,18);assert.ok(pins.references.every(p=>p.implementationEnabled===false&&/^[a-f0-9]{40}$/.test(p.reviewedHead)));
 const runtime=JSON.parse(readFileSync(new URL('../docs/map-workbench/runtime-selection.json',import.meta.url),'utf8'));
 assert.deepEqual(runtime.references.filter(r=>r.enabled).map(r=>r.name).sort(),['maplibre-gl-geo-editor','maplibre-gl-layer-control','maplibre-gl-swipe','maplibre-gl-time-slider']);
 const app=readFileSync(new URL('../apps/map-workbench/app.ts',import.meta.url),'utf8');
 for(const ref of runtime.references)if(!ref.enabled)assert.ok(!app.includes("from '"+ref.name+"'"));
});
import {parseStrict,digest}from'../contracts/codec.ts';
for(const c of JSON.parse(readFileSync(new URL('../fixtures/map-workbench/events.json',import.meta.url),'utf8')))test('shared map event '+c.name,()=>{const call=()=>validateEvent(parseStrict(c.raw));if(c.valid)assert.equal(digest(call()),c.digest);else assert.throws(call);});
test('a distinct view event must advance exactly one generation; retries remain idempotent',()=>{
 const one=reduce(state,event,['domain:restriction']);
 assert.throws(()=>reduce(one,{...event,requestId:'same-generation'},[]),/stale_generation/);
 assert.throws(()=>reduce(one,{...event,requestId:'skipped-generation',generation:100},[]),/stale_generation/);
 const two=reduce(one,{...event,requestId:'next',generation:2,action:'camera',payload:{longitude:179,latitude:42,zoom:7}},[]);
 assert.equal(two.generation,2);assert.deepEqual(two.camera,{longitude:179,latitude:42,zoom:7});assert.deepEqual(reduce(two,{...event,requestId:'next',generation:2,action:'camera',payload:two.camera},[]),two);
});
