/** Actual product retention plus HTTP/MCP reads of separately retained scientific fixtures. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {jsonWire} from '../../contracts/json-wire.ts';
import {digest} from '../../contracts/codec.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../../services/pipeline/runtime.mjs';
import {retainProjection,recordedReader} from '../../services/query-api/recorded.mjs';
import {createServer} from '../../services/query-api/server.mjs';
import {createMcp} from '../../services/query-api/mcp.mjs';

export async function exerciseScientificReads(ledger,{entries,cutoff,purpose,authority,conditions,calls}){
 const prefix='fixture:scientific-read:',projectionRef=prefix+'projection',product='materials';
 const doc=(id,kind,value,metadata={})=>retainDocument(ledger,{
  id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,
  publishedAt:cutoff,capturedAt:cutoff,availableAt:cutoff,ruledAt:cutoff,
  authority,conditions,rightsDecision:'PERMITTED',
 });
 const raw=await readFile(new URL('../../fixtures/recorded-source/statcan-series.raw',import.meta.url));
 // Technical fixture clock/rights declarations, not the publisher's capture
 // history or a real source qualification. The product has no matching series.
 const capture={sourceId:'statcan-series',url:'https://www150.statcan.gc.ca/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods',
  receivedAt:cutoff,artifactDigest:sha(raw)};
 await doc(prefix+'raw','wls:collector-document',raw,{capture,scope:'Authored test capture clock; no production qualification.'});
 await doc(prefix+'terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:prefix+'terms',reviewer:authority,rightsVersion:'fixture:1',
  reviewedAt:cutoff,effectiveFrom:cutoff,expiresAt:'2031-01-01T00:00:00Z'};
 await doc(prefix+'rights','wls:rights-qualification',{sourceId:'statcan-series',
  recordRefs:[prefix+'raw'],allowedProducts:[product],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,gate]))});
 const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
 await doc(prefix+'rows','wls:normalized-source-rows',normalized,{
  rawRecordRef:prefix+'raw',qualificationRecordRef:prefix+'rights',sourceId:'statcan-series',
 });
 const run=await analyzeRetained(ledger,{inputRefs:[prefix+'rows'],product,operation:'wls.material-exposure.v1',
  parameters:{material:'fixture:unmatched',classification:'fixture:unmatched',period:'2026',unit:'CAD'},
  cutoff,purpose,authority,conditions});
 assert.equal(run.status,'completed');
 assert.equal(run.occurrence.result.data.nativeOutput.coverage,'unavailable');
 await retainProjection(ledger,{id:projectionRef,occurrenceRef:run.id,inputRefs:[prefix+'rows'],
  product,inputCutoff:cutoff,authority,conditions});
 const originals=new Map();
 for(const entry of entries)originals.set(entry.id,Buffer.from((await ledger.read(entry.id)).bytes));
 const activation=Date.parse('2030-01-01T00:00:00Z');
 const count=(await ledger.list()).length,executions=calls.filter(c=>c==='analyze').length;
 let hook=null;
 const readOnly=Object.freeze({
  list:()=>ledger.list(),
  async read(id){
   const original=await ledger.read(id);
   return hook?hook(id,{row:structuredClone(original.row),bytes:Buffer.from(original.bytes)}):original;
  },
  admit:()=>assert.fail('Scientific reads must never admit'),
 });
 const pins=[{product,projectionRef,purpose,inputCutoff:cutoff,occurrenceRefs:entries.map(e=>e.id)}];
 const reader=recordedReader(readOnly,{projectionRefs:{materials:projectionRef},purpose,scientificPins:pins});
 const scope={product,projectionRef,cutoff:new Date().toISOString()};
 // Configuration is a snapshot: later caller mutation adds no capability.
 pins[0].occurrenceRefs.push(run.id);
 await assert.rejects(reader.scientificContext({...scope,ref:run.id}),/owner-pinned/);
 const history=await reader.scientificContext(scope);
 assert.equal(history.schema,'wls.scientific-result-history.v1');
 assert.equal(history.association,'owner-configured');assert.equal(history.entries.length,entries.length);
 assert.equal((await reader.authorizeDelivery(history)).validUntil,activation);
 await assert.rejects(reader.authorizeDelivery(structuredClone(history)),/bound/);
 assert.throws(()=>{history.entries[0].disposition='completed-by-reader';},TypeError);
 for(const entry of entries){
  const detail=await reader.scientificContext({...scope,ref:entry.id});
  assert.equal(detail.entry.disposition,entry.disposition);
  assert.equal(detail.entry.nativeStatus,entry.status);
  assert.equal(detail.entry.occurrenceDigest,sha(originals.get(entry.id)));
  assert.equal(digest(detail.entry.output),digest(entry.occurrence.result?.data.nativeOutput??null));
  assert.equal(detail.entry.physicalAcceptance,'not-established');
  assert.equal(detail.entry.scientificStatus,entry.scientificStatus??null);
  assert.equal(digest(detail.entry.parameters),digest(entry.occurrence.execution.parameters));
  await reader.authorizeDelivery(detail);
 }
 const noNative=calls.length;
 for(const args of [{...scope,projectionRef:'fixture:other-projection'},{...scope,product:'corridor'},
  {...scope,purpose:'arbitrary-purpose'},{...scope,authority:'arbitrary-owner'},
  {...scope,operation:'bench.evaluate.v1'},{...scope,cutoff:new Date(Date.now()+60000).toISOString()},
  {...scope,ref:'wls:ncp:execution-'+'0'.repeat(32)}]){
  await assert.rejects(reader.scientificContext(args));
 }
 await assert.rejects(reader.scientificContext(scope,{signal:AbortSignal.abort()}));
 await assert.rejects(reader.scientificContext(scope,{deadline:0}));
 await assert.rejects(reader.scientificContext({...scope,cutoff}));
 assert.equal(calls.length,noNative,'Unavailable scope/cutoff never reaches a native inspector');
 assert.throws(()=>recordedReader(readOnly,{projectionRefs:{materials:projectionRef},purpose,
  scientificPins:[{...pins[0],purpose:'fixture:other'}]}),/match/);
 const wrongCutoff=recordedReader(readOnly,{projectionRefs:{materials:projectionRef},purpose,
  scientificPins:[{...pins[0],inputCutoff:'2026-10-18T00:00:00Z'}]});
 await assert.rejects(wrongCutoff.scientificContext(scope),/cutoffs differ/);
 const original=entries[0],saved=await reader.scientificContext({...scope,ref:original.id});
 hook=(id,item)=>{if(id===original.id)item.bytes[0]=0;return item;};
 await assert.rejects(reader.scientificContext({...scope,ref:original.id}),/Original admitted/);
 await assert.rejects(reader.authorizeDelivery(saved),/Original admitted/);
 hook=(id,item)=>{
  if(id===original.id){
   item.row.data.candidate.assertion.metadata.cutoff='2026-10-18T00:00:00Z';
  }return item;
 };
 await assert.rejects(reader.scientificContext({...scope,ref:original.id}),/scope failed/);
 await assert.rejects(reader.authorizeDelivery(saved),/evidence changed/);
 hook=(id,item)=>{
  if(id===prefix+'rights'){
   const q=JSON.parse(item.bytes);q.allowedPurposes=['fixture:unqualified'];
   item.bytes=Buffer.from(jsonWire(q));item.row.data.candidate.provenance.artifactDigest=sha(item.bytes);
  }return item;
 };
 await assert.rejects(reader.authorizeDelivery(saved));
 hook=null;
 // The source permit is valid when checked, then a simulated clock advances
 // past its expiry during a later original-byte read without an epoch change.
 const actualNow=Date.now;
 try{
  hook=(id,item)=>{if(id===original.id)Date.now=()=>activation+1;return item;};
  await assert.rejects(reader.authorizeDelivery(saved),/expired|unavailable|FENCE/);
 }finally{Date.now=actualNow;hook=null;}
 assert.equal((await reader.authorizeDelivery(saved)).validUntil,activation);
 const web=createServer(reader);
 await new Promise(resolve=>web.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+web.address().port+'/v2/scientific-context?';
 const mcp=createMcp(reader),client=new Client({name:'scientific-read-fixture',version:'1'},{capabilities:{}});
 const [a,b]=InMemoryTransport.createLinkedPair();
 try{
  const detailArgs={...scope,ref:original.id};
  const response=await fetch(base+new URLSearchParams(detailArgs));
  assert.equal(response.status,200);assert.equal((await response.json()).entry.occurrenceRef,original.id);
  assert.equal((await fetch(base+new URLSearchParams(detailArgs)+'&ref='+encodeURIComponent(original.id))).status,400);
  assert.equal((await fetch(base+new URLSearchParams(detailArgs)+'&execute=true')).status,400);
  await mcp.connect(b);await client.connect(a);
  const received=await client.callTool({name:'wls_scientific_context',arguments:detailArgs});
  assert.equal(received.isError,false);assert.equal(JSON.parse(received.content[0].text).entry.occurrenceRef,original.id);
  assert.equal((await client.callTool({name:'wls_scientific_context',arguments:{...detailArgs,authority}})).isError,true);
  assert.equal((await client.callTool({name:'wls_execute',arguments:{}})).isError,true);
 }finally{
  await client.close();await mcp.close();web.closeAllConnections();await new Promise(resolve=>web.close(resolve));
 }
 assert.equal(calls.filter(c=>c==='analyze').length,executions);
 assert.equal((await ledger.list()).length,count);
 for(const [id,bytes] of originals)assert.ok((await ledger.read(id)).bytes.equals(bytes));
 return {reader,value:saved,scope};
}
