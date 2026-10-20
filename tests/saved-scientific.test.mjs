import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pinScientific,savedScientific,verifySavedScientific} from '../contracts/map-workbench/saved-scientific.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/scientific-display-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/saved-scientific-cases.json',import.meta.url),'utf8'));
for(const c of cases)test('saved scientific shared contract: '+c.id,()=>{
 const scope=structuredClone(corpus.scope),history=structuredClone(corpus.history),detail=structuredClone(corpus.details[c.index]);
 const saved=pinScientific(history,detail,scope),roots={saved,history,detail,scope};
 for(const p of c.patches){let v=roots[p.target];for(const k of p.path.slice(0,-1))v=v[k];v[p.path.at(-1)]=p.value;}
 const parse=()=>savedScientific(saved,scope.product,scope.cutoff),restore=()=>verifySavedScientific(saved,history,detail,scope);
 if(c.valid)assert.doesNotThrow(parse);else assert.throws(parse);
 if(c.restore)assert.doesNotThrow(restore);else assert.throws(restore);
});
