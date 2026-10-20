import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pinGraph,savedGraph,verifySavedGraph} from '../contracts/map-workbench/saved-graph.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/saved-graph-cases.json',import.meta.url),'utf8'));
const original=await pinGraph(corpus.graph,corpus.detail,corpus.scope);
for(const c of cases)test('saved graph contract: '+c.id,async()=>{
 const roots=structuredClone({scope:corpus.scope,graph:corpus.graph,detail:corpus.detail,saved:original});
 for(const p of c.patches){let v=roots[p.target];for(const k of p.path.slice(0,-1))v=v[k];v[p.path.at(-1)]=p.value;}
 const validate=()=>savedGraph(roots.saved,roots.scope.product,roots.scope.cutoff);
 if(c.valid)assert.doesNotThrow(validate);else assert.throws(validate);
 const restore=()=>verifySavedGraph(roots.saved,roots.graph,roots.detail,roots.scope);
 if(c.restore)assert.deepEqual(await restore(),original);else await assert.rejects(restore);
});
test('saved graph pins retain original identity without source content or runtime permission',async()=>{
 const reordered=Object.fromEntries(Object.entries(corpus.graph).reverse());
 assert.deepEqual(await verifySavedGraph(original,reordered,corpus.detail,corpus.scope),original);
 assert.deepEqual(Object.keys(original).sort(),['schema','scope','purpose','graphDigest','recordRef','recordDigest'].sort());
 const wire=JSON.stringify(original);assert(!wire.includes(corpus.detail.content.value));assert(!wire.includes('validUntil'));
 assert.equal(original.recordRef,corpus.detail.record.id);assert.equal(original.recordDigest,corpus.detail.record.digest);
});
