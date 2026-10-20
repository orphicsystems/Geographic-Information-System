import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {productAnalysis} from '../contracts/map-workbench/product-analysis.ts';
import {corridorTracks,trackClock} from '../contracts/map-workbench/corridor-tracks.ts';
import {jsonWire} from '../contracts/json-wire.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/corridor-tracks-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/corridor-tracks-cases.json',import.meta.url),'utf8'));
for(const c of cases)test('original corridor tracks: '+c.id,()=>{
 const roots=structuredClone(corpus);
 for(const p of c.patches){
  let target=roots[p.target];for(const k of p.path.slice(0,-1))target=target[k];
  if(p.remove)delete target[p.path.at(-1)];else target[p.path.at(-1)]=p.value;
 }
 if(!c.accept){assert.throws(()=>productAnalysis(roots.value,roots.scope));return;}
 const original=jsonWire(roots);
 assert.equal(productAnalysis(roots.value,roots.scope),roots.value);
 const tracks=corridorTracks(roots.value.payload,c.axis);
 if(c.expectedCount!==undefined)assert.equal(tracks.length,c.expectedCount);
 else assert.deepEqual({
  ids:tracks.map(t=>t.original.id),states:tracks.map(t=>t.clock.state),
  classes:tracks.map(t=>t.classification),raw:tracks.map(t=>t.clock.raw),
 },c.expected);
 assert.equal(jsonWire(roots),original,'Presentation cannot rewrite original records or applicability.');
});
test('original report text and all independent clocks remain available without a fallback',()=>{
 const p=corpus.value.payload,original=p.events[0];
 assert.equal(original.commercialWait,'No Delay');
 assert.notEqual(original.eventAt,original.receivedAt);
 assert.notEqual(original.receivedAt,original.publisherPublishedAt);
 assert.deepEqual(trackClock(original,'effectiveTo'),{raw:null,state:'unknown',instant:null});
 assert.deepEqual(trackClock({...original,eventAt:null},'eventAt'),{raw:null,state:'unknown',instant:null});
 assert.throws(()=>corridorTracks(p,'receivedAt'));
});
