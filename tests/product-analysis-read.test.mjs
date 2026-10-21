import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {productChartFixture} from '../tools/product_chart_fixture.mjs';
import {productAnalysis,shareBar,materialSelection} from '../contracts/map-workbench/product-analysis.ts';
import {createServer} from '../services/query-api/server.mjs';
import {read} from '../services/query-api/read-surface.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {digest} from '../contracts/codec.ts';

test('original material and reviewed procurement results survive reads and restart without admission',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-chart-read-');let ledger=await openLedger(root),http,bff;
 try{
  const f=await productChartFixture(ledger),count=(await ledger.list()).length,values={},projections={};
  for(const product of ['materials','procurement']){
   const scope=f.scope(product),{inputCutoff,...args}=scope;
   const v=await f.reader.analysisContext(args);productAnalysis(v,scope);
   assert.equal(v.resultRef,f.runs[product].occurrence.result.result_id);
   assert.deepEqual(v.payload,f.runs[product].occurrence.result.data.nativeOutput);
   await f.reader.authorizeDelivery(v);await assert.rejects(f.reader.authorizeDelivery(structuredClone(v)),/bound|Original/);
   values[product]=v;projections[product]=await f.reader.query(new URLSearchParams({product,cutoff:f.cutoff,limit:'100'}));
   const mcp=await read(f.reader,'wls_analysis_context',args);assert.deepEqual(mcp,v);
   await assert.rejects(f.reader.analysisContext({...args,ref:v.executionRef}));
  }
  assert.equal(values.materials.payload.observedTotal,'90');assert.equal(values.materials.payload.hhi,'5/9');
  assert.equal(values.materials.payload.coverage,'partial');assert.equal(values.materials.payload.unresolved.length,1);
  assert.deepEqual(values.materials.payload.regions.map(r=>r.share),['2/3','1/3']);
  assert.equal(shareBar('2/3'),2/3);
  assert.equal(materialSelection(values.materials.payload,'comtrade:partner:1',projections.materials.rows).length,1);
  assert.deepEqual(materialSelection(values.materials.payload,'comtrade:partner:1',[]),[]);
  const opportunity=values.procurement.payload.opportunities[0];
  assert.equal(opportunity.status,'cancelled');assert.equal(opportunity.actionable,false);
  assert.equal(opportunity.versions[1].supersedes,opportunity.versions[0].id);
  assert(opportunity.diff.some(d=>d.field==='status'&&d.oldSupport.length&&d.newSupport.length));
  http=createServer(f.reader);await new Promise(r=>http.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+http.address().port;
  const {inputCutoff,...args}=f.scope('materials'),path='/v2/analysis-context?'+new URLSearchParams(args);
  const response=await fetch(origin+path);assert.equal(response.status,200);assert.equal(digest(await response.json()),digest(values.materials));
  assert.equal((await fetch(origin+path+'&product=procurement')).status,400);
  assert.equal((await fetch(origin+path+'&ref=other')).status,400);
  bff=createMapServer(f.reader,{initialCutoff:f.cutoff});
  await new Promise(r=>bff.server.listen(0,'127.0.0.1',r));const web='http://127.0.0.1:'+bff.server.address().port;
  const boot=await(await fetch(web+'/api/session',{method:'POST',headers:{origin:web,'content-type':'application/json',
   'x-wls-bootstrap':bff.bootstrap},body:JSON.stringify({client:'map-workbench'})})).json();
  const get=path=>fetch(web+path,{headers:{'x-wls-session':boot.sessionToken}});
  assert.equal((await get('/api/projection?'+new URLSearchParams({product:'materials',cutoff:f.cutoff}))).status,200);
  assert.equal((await get('/api/analysis')).status,200);
  assert.equal((await get('/api/state')).status,200);
  let changed=false;
  const hooked=f.makeReader({...ledger,read:async id=>{
   const v=await ledger.read(id);
   if(changed&&id===f.runs.materials.id)v.row.data.candidate.assertion.metadata.cutoff='2026-10-18T00:00:00Z';
   return v;
  }});
  const guarded=await hooked.analysisContext(args);changed=true;
  await assert.rejects(hooked.authorizeDelivery(guarded),/changed/);
  assert.equal((await ledger.list()).length,count,'Inspection creates no analysis, admission or journal');
  if(process.env.WLS_CAPTURE_CHART_CORPUS)await writeFile(process.env.WLS_CAPTURE_CHART_CORPUS,JSON.stringify({
   scope:'Authored structural source fixtures; no genuine publisher or production qualification.',
   materials:{scope:f.scope('materials'),value:values.materials,projection:projections.materials},
   procurement:{scope:f.scope('procurement'),value:values.procurement,projection:projections.procurement},
  },null,2)+'\n');
  await f.revoke('materials');
  await assert.rejects(f.reader.authorizeDelivery(values.materials),/access|policy/i);
  assert.equal((await get('/api/state')).status,403);
  await assert.rejects(f.reader.authorizeDelivery(values.procurement),/policy changed/);
  const {inputCutoff:priorInput,...priorProcArgs}=f.scope('procurement');
  await f.reader.authorizeDelivery(await f.reader.analysisContext(priorProcArgs));
  await ledger.close();ledger=await openLedger(root);
  const restarted=f.makeReader(ledger),{inputCutoff:_,...procArgs}=f.scope('procurement');
  const reopened=await restarted.analysisContext(procArgs);assert.deepEqual(reopened,values.procurement);
  assert.equal((await ledger.list()).length,count+1);
 }finally{
  for(const server of [http,bff?.server])if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await ledger.close();await rm(root,{recursive:true,force:true});
 }
});

test('combined investigation binds real retained children and rechecks every child before delivery',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-combined-read-');const ledger=await openLedger(root);let http;
 try{
  const f=await productChartFixture(ledger);let changed=false;
  const reader=f.makeReader({...ledger,read:async id=>{
   const value=await ledger.read(id);
   if(changed&&id===f.runs.materials.id)value.row.data.candidate.assertion.metadata.cutoff='2026-10-18T00:00:00Z';
   return value;
  }});
  const value=await reader.investigationContext({cutoff:f.cutoff});
  assert.equal(value.products.materials.status,'retained');
  assert.equal(value.products.procurement.status,'retained');
  assert.equal(value.products.corridor.status,'unavailable');
  await reader.authorizeDelivery(value);
  await assert.rejects(reader.authorizeDelivery(structuredClone(value)),/bound/);
  http=createServer(reader);await new Promise(r=>http.listen(0,'127.0.0.1',r));
  const response=await fetch('http://127.0.0.1:'+http.address().port+'/v2/investigation-context?'+new URLSearchParams({cutoff:f.cutoff}));
  assert.equal(response.status,200);
  changed=true;await assert.rejects(reader.authorizeDelivery(value),/changed/);
 }finally{if(http)await new Promise(r=>http.close(r));await ledger.close();await rm(root,{recursive:true,force:true});}
});
