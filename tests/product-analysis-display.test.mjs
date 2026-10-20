import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {productAnalysis,shareBar,materialSelection} from '../contracts/map-workbench/product-analysis.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/product-analysis-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/product-analysis-cases.json',import.meta.url),'utf8'));
for(const c of cases)test('product analysis shared display: '+c.id,()=>{
 const roots=structuredClone(corpus[c.kind]);
 for(const p of c.patches){let target=roots[p.target];for(const k of p.path.slice(0,-1))target=target[k];target[p.path.at(-1)]=p.value;}
 if(c.accept)assert.equal(productAnalysis(roots.value,roots.scope),roots.value);
 else assert.throws(()=>productAnalysis(roots.value,roots.scope));
});
test('exact shares and identities survive approximate bars and incomplete visible pages',()=>{
 assert.equal(shareBar('2/3'),2/3);assert.equal(shareBar('0'),0);assert.equal(shareBar(null),null);
 assert.equal(shareBar('12345678901234567/23456789012345678'),null);
 const {value,projection}=corpus.materials,p=value.payload;
 const first=projection.rows.find(r=>r.region==='comtrade:partner:1');
 assert.deepEqual(materialSelection(p,first.region,projection.rows),[first.id]);
 assert.deepEqual(materialSelection(p,first.region,[{...first,id:'unrelated:same-name'}]),[]);
 assert.deepEqual(materialSelection(p,first.region,[{...first,unit:'kg'}]),[]);
 assert.deepEqual(materialSelection(p,first.region,[]),[]);
 assert.equal(p.observedTotal,'90');assert.equal(p.hhi,'5/9');
});
