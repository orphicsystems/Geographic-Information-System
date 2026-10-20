import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {annotationGeometry} from '../contracts/map-workbench/annotation-geometry.ts';
import {annotationRevision} from '../contracts/map-workbench/state.ts';
import {annotationDraft} from '../contracts/map-workbench/annotation-revision.ts';
import {jsonWire} from '../contracts/json-wire.ts';
import {AnnotationStore} from '../services/map-browser-bff/annotations.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
const view={product:'corridor',cutoff:'2026-10-18T17:00:00Z',projectionId:'projection:fixture',projectionRef:null,dataMode:'synthetic-main'};
const legacy={id:'draft:fixture',parentRevision:null,author:'fixture:author',reason:'Original interpretation',geometry:{type:'Point',coordinates:[-0,42]},frame:'EPSG:4326/lon-lat',evidenceRefs:[],status:'draft'};
const draft=()=>({...legacy,schema:'wls.annotation-edit.v2',parentRef:null,coordinateUnits:'degrees',view});
test('bounded geometry preserves coordinates and refuses crossings, ambiguity, touching and degeneracy',()=>{
 for(const g of [{type:'Point',coordinates:[-0,43]},{type:'LineString',coordinates:[[0,0],[1,1],[2,2]]},{type:'Polygon',coordinates:[[[0,0],[2,0],[2,2],[0,2],[0,0]]]}])assert.equal(jsonWire(annotationGeometry(g)),jsonWire(g));
 const invalid=[{type:'LineString',coordinates:[[-1e-7,0],[1e-7,0],[1,-1],[0,-1],[0,1e-7]]},{type:'Point',coordinates:[0,0,1]},{type:'Point',coordinates:[NaN,0]},{type:'MultiPolygon',coordinates:[]},
 {type:'LineString',coordinates:[[0,0],[180,1]]},{type:'LineString',coordinates:[[-100,0],[0,1],[100,2]]},{type:'LineString',coordinates:[[0,0],[2,0],[1,0]]},
 {type:'LineString',coordinates:[[0,0],[1,1],[0,1],[1,0]]},{type:'LineString',coordinates:[[0,0],[2,0],[2,1],[1,0]]},
 {type:'Polygon',coordinates:[[[0,0],[1,0],[2,0],[0,0]]]},{type:'Polygon',coordinates:[[[0,0],[1,0],[0,1]]]},{type:'Polygon',coordinates:[[[0,0],[1,0],[0,1],[0,0]],[[.1,.1],[.2,.1],[.1,.2],[.1,.1]]]},
 {type:'Polygon',coordinates:[[[0,0],[1,0],[1,1e-14],[0,0]]]},{type:'LineString',coordinates:Array.from({length:65},(_,i)=>[i,0])}];
 for(const g of invalid)assert.throws(()=>annotationGeometry(g),undefined,JSON.stringify(g));
});
test('v1 hashes stay stable; v2 parent hashes, policy, scope and downgrade are strict',()=>{
 const first=annotationRevision(null,legacy);assert.equal(first.assertionId,'sha256:c8d6d43d1838d7b58492d35ca400c0416199ae41ae831a8f224f3b82b5fdbb11');
 const second=annotationRevision(first,{...draft(),parentRevision:0,parentRef:first.assertionId});assert.equal(second.revision,1);assert.equal(second.geometryPolicy,'wls.planar-degree-simple.v1');assert(Object.is(second.geometry.coordinates[0],-0));
 assert.throws(()=>annotationRevision(first,{...draft(),parentRevision:0,parentRef:'sha256:'+'0'.repeat(64)}),/conflict/);
 assert.throws(()=>annotationRevision(second,{...legacy,parentRevision:1}),/downgrade/);
 assert.throws(()=>annotationRevision(null,{...draft(),view:{...view,dataMode:'recorded'}}),/scope/);
 assert.throws(()=>annotationRevision(null,{...draft(),evidenceRefs:['row:a','row:a']}),/evidence/);
});
test('independent stores serialize a parent, preserve old bytes and reject a forged mixed history',async()=>{
 const root=await mkdtemp('/tmp/wls-annotation-store-');try{
 const a=new AnnotationStore(root),b=new AnnotationStore(root),first=await a.write(legacy,async()=>{}),old=await readFile(root+'/'+first.assertionId.slice(7)+'.json','utf8');
 let release,entered;const held=new Promise(r=>release=r),ready=new Promise(r=>entered=r);let n=0;
 const edit={...draft(),parentRevision:0,parentRef:first.assertionId};const pending=a.write(edit,async()=>{if(++n===1){entered();await held;}});await ready;
 await assert.rejects(b.write({...edit,reason:'Competing edit'},async()=>{}),/conflict/);release();const second=await pending;await b.refresh();assert.equal(b.heads.get(first.id).assertionId,second.assertionId);assert.equal(await readFile(root+'/'+first.assertionId.slice(7)+'.json','utf8'),old);
 const reverted=await b.write({...annotationDraft(first),schema:'wls.annotation-edit.v2',parentRef:second.assertionId,parentRevision:1,coordinateUnits:'degrees',view},async()=>{});assert.equal(reverted.revision,2);assert.equal(reverted.reason,first.reason);
 const fork=annotationRevision(first,{...edit,reason:'Forged fork'});await writeFile(root+'/'+fork.assertionId.slice(7)+'.json',jsonWire(fork));await assert.rejects(a.refresh(),/history_conflict/);
 }finally{await rm(root,{recursive:true,force:true});}
});
async function client(reader,root,options={}){
 const app=createMapServer(reader,{storageRoot:root,...options});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 const session=await(await fetch(origin+'/api/session',{method:'POST',headers:{origin,'content-type':'application/json','x-wls-bootstrap':app.bootstrap},body:'{"client":"map-workbench"}'})).json();
 const send=async(path,body)=>{const response=await fetch(origin+path,{headers:{origin,'content-type':'application/json','x-wls-session':session.sessionToken},...(body?{method:'POST',body:jsonWire(body)}:{})});return {status:response.status,value:await response.json()};};
 return {app,send,close:()=>new Promise(r=>app.server.close(r))};
}
function request(p,patch={}){return {schema:'wls.annotation-write.v2',requestId:'annotation:00000000-0000-4000-8000-000000000001',capability:'draft-annotation',generation:p.state.generation,projectionId:p.projection.id,draft:{id:'draft:api',parentRevision:null,parentRef:null,reason:'Private sketch',geometry:{type:'LineString',coordinates:[[-81,43],[-80,44]]},frame:'EPSG:4326/lon-lat',coordinateUnits:'degrees',evidenceRefs:[],status:'draft',...patch}};}
test('v2 writes bind empty-link drafts, retry exactly, conflict and survive restart without cross-product exposure',async()=>{
 const root=await mkdtemp('/tmp/wls-annotation-api-'),reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));let c;
 try{c=await client(reader,root);let p=(await c.send('/api/projection?product=corridor&cutoff='+view.cutoff)).value,r=request(p);const saved=await c.send('/api/annotation',r);assert.equal(saved.status,200);assert.equal(saved.value.author,'local-session-user');assert.equal((await c.send('/api/annotation',r)).value.assertionId,saved.value.assertionId);
 assert.equal((await c.send('/api/annotation',{...r,requestId:[r.requestId]})).status,400);
 assert.equal((await c.send('/api/annotation',{...r,draft:{...r.draft,reason:'Changed retry'}})).status,400);
 assert.equal((await c.send('/api/annotation',{...r,requestId:'annotation:00000000-0000-4000-8000-000000000002'})).status,400);
 assert.equal((await c.send('/api/annotation',{...legacy,evidenceRefs:['forged:row']})).status,400);
 const history=await c.send('/api/annotation-history?id=draft:api');assert.equal(history.status,200,JSON.stringify(history.value));assert.equal(history.value.revisions.length,1);
 await c.close();c=await client(reader,root);assert.equal((await c.send('/api/state')).value.annotations.length,0);await c.send('/api/projection?product=materials&cutoff='+view.cutoff);assert.equal((await c.send('/api/state')).value.annotations.length,0);assert.equal((await c.send('/api/annotation-history?id=draft:api')).status,400);
 await c.send('/api/projection?product=corridor&cutoff='+view.cutoff);assert.equal((await c.send('/api/state')).value.annotations[0].assertionId,saved.value.assertionId);
 }finally{await c?.close();await rm(root,{recursive:true,force:true});}
});
for(const phase of ['before-stage','after-stage'])test('rights revocation '+phase+' refuses and cleans staged geometry',async()=>{
 const root=await mkdtemp('/tmp/wls-annotation-access-'),base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));let revoked=false,trip=false;
 const reader={...base,authorizeDelivery:async()=>{if(trip){const files=await readdir(root),staged=files.some(name=>name.endsWith('.tmp'));if(phase==='after-stage'?staged:files.includes('annotation-write.lock')&&!staged)revoked=true;}if(revoked)throw Object.assign(Error('revoked'),{code:'rights-blocked'});}};let c;
 try{c=await client(reader,root);const p=(await c.send('/api/projection?product=corridor&cutoff='+view.cutoff)).value;trip=true;const result=await c.send('/api/annotation',request(p));assert.equal(result.status,403);assert.deepEqual(await readdir(root),[]);
 }finally{await c?.close();await rm(root,{recursive:true,force:true});}
});
test('two HTTP servers sharing storage publish one child and surface the other conflict',async()=>{
 const root=await mkdtemp('/tmp/wls-annotation-servers-'),reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));let a,b;
 try{a=await client(reader,root);b=await client(reader,root);const pa=(await a.send('/api/projection?product=corridor&cutoff='+view.cutoff)).value,pb=(await b.send('/api/projection?product=corridor&cutoff='+view.cutoff)).value;
 const results=await Promise.all([a.send('/api/annotation',request(pa)),b.send('/api/annotation',request(pb,{reason:'Competing HTTP edit'}))]);assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);const winner=results.find(r=>r.status===200).value;
 for(const c of [a,b])assert.equal((await c.send('/api/state')).value.annotations[0].assertionId,winner.assertionId);assert.equal((await readdir(root)).filter(f=>f.endsWith('.json')).length,1);
 }finally{await a?.close();await b?.close();await rm(root,{recursive:true,force:true});}
});
test('session expiry after staging refuses publication',async()=>{
 const root=await mkdtemp('/tmp/wls-annotation-expiry-'),base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));let now=0,trip=false,c;
 const reader={...base,authorizeDelivery:async()=>{if(trip&&(await readdir(root)).some(name=>name.endsWith('.tmp')))now=1001;}};
 try{c=await client(reader,root,{clock:()=>now,sessionTtlMs:1000});const p=(await c.send('/api/projection?product=corridor&cutoff='+view.cutoff)).value;trip=true;const saved=await c.send('/api/annotation',request(p));assert.equal(saved.status,400);assert.deepEqual(await readdir(root),[]);}finally{await c?.close();await rm(root,{recursive:true,force:true});}
});
