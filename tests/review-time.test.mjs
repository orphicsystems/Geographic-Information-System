import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewAt} from '../contracts/map-workbench/review-time.ts';
import {jsonWire} from '../contracts/json-wire.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/review-time-cases.json',import.meta.url),'utf8'));
for(const c of cases)test('original review time: '+c.id,()=>{
 const roots=structuredClone(corpus);
 for(const patch of c.patches){
  let target=roots[patch.target];for(const key of patch.path.slice(0,-1))target=target[key];
  target[patch.path.at(-1)]=patch.value;
 }
 const original=jsonWire(roots);
 if(!c.accept)assert.throws(()=>reviewAt(roots.graph,roots.scope,c.effectiveAt));
 else{
  const value=reviewAt(roots.graph,roots.scope,c.effectiveAt);
  assert.deepEqual({scopes:value.scopes,relations:value.relations},c.expected);
  assert.equal(value.schema,'wls.original-review-time.v1');
  assert.deepEqual(value.scope,roots.scope);assert.equal(value.effectiveAt,c.effectiveAt);
  assert.equal(value.purpose,roots.graph.purpose);
  assert.equal(value.coverage,'owner-pinned-review-roots');
  assert.equal(value.physicalTruthAttested,false);
 }
 assert.equal(jsonWire(roots),original,'Review inspection cannot rewrite original graph or testimony.');
});
