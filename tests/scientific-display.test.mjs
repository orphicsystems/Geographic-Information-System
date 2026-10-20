import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseStrict} from '../contracts/codec.ts';
import {scientificHistory,scientificDetail,scientificStatus} from '../contracts/map-workbench/scientific.ts';
const corpus=parseStrict(await readFile(new URL('../contracts/golden-vectors/scientific-display-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/scientific-display-cases.json',import.meta.url),'utf8'));
for(const c of cases)test('scientific display shared contract: '+c.id,()=>{
 const scope=structuredClone(corpus.scope),history=structuredClone(corpus.history);
 const value=structuredClone(c.kind==='history'?corpus.history:corpus.details[c.index]);
 const roots={scope,history,value};
 for(const patch of c.patches){
  let parent=roots[patch.target];for(const key of patch.path.slice(0,-1))parent=parent[key];
  parent[patch.path.at(-1)]=patch.value;
 }
 const validate=()=>{
  if(c.kind==='history')return scientificHistory(value,scope);
  const h=scientificHistory(history,scope);
  return scientificDetail(value,scope,h.purpose,h.entries[c.selectedIndex??c.index]);
 };
 if(c.accept)assert.doesNotThrow(validate);else assert.throws(validate);
});
test('scientific display keeps scientific refusal distinct from failed computation and Bench availability',()=>{
 const h=scientificHistory(corpus.history,corpus.scope);
 assert.match(scientificStatus(h.entries[2]),/completed.*receipt refused/);
 assert.match(scientificStatus(h.entries[3]),/failed.*no scientific receipt/);
 assert.match(scientificStatus(h.entries[4]),/cancelled.*no scientific receipt/);
 assert.match(scientificStatus(h.entries[7]),/replay binding check/);
 for(const entries of [[h.entries[0],h.entries[0]],[...h.entries,h.entries[0]]]){
  assert.throws(()=>scientificHistory({...corpus.history,entries},corpus.scope));
 }
 const d=scientificDetail(corpus.details[6],corpus.scope,h.purpose,h.entries[6]);
 assert.equal(d.output.reference_sample_count,0);
 assert.equal(d.output.bias,null);assert.equal(d.output.rmse,null);
 assert.deepEqual(d.output.nees,[]);assert.deepEqual(d.output.nis,[]);
});
