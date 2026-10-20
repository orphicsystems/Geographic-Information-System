import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pinGraph,savedGraph,verifySavedGraph,withGraphReview} from '../contracts/map-workbench/saved-graph.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
const cases=JSON.parse(await readFile(new URL('../contracts/golden-vectors/saved-review-time-cases.json',import.meta.url),'utf8'));
const review={schema:'wls.original-review-time.v1',effectiveAt:'2026-10-19T08:00:00.125-04:00'};
const legacy=await pinGraph(corpus.graph,corpus.detail,corpus.scope);
const original=await pinGraph(corpus.graph,corpus.detail,corpus.scope,review);
for(const c of cases)test('saved review time: '+c.id,async()=>{
 const roots=structuredClone({...corpus,saved:c.base==='v1'?legacy:original});
 for(const p of c.patches){let v=roots[p.target];for(const k of p.path.slice(0,-1))v=v[k];if(p.remove)delete v[p.path.at(-1)];else v[p.path.at(-1)]=p.value;}
 const validate=()=>savedGraph(roots.saved,roots.scope.product,roots.scope.cutoff);
 if(c.valid)assert.deepEqual(validate(),roots.saved);else assert.throws(validate);
 const restore=()=>verifySavedGraph(roots.saved,roots.graph,roots.detail,roots.scope);
 if(c.restore)assert.deepEqual(await restore(),roots.saved);else await assert.rejects(restore);
});
test('adding and clearing review intent preserves original graph and record commitments',async()=>{
 const before=JSON.stringify(corpus);
 assert.deepEqual(await withGraphReview(legacy,corpus.graph,review.effectiveAt),original);
 assert.deepEqual(await withGraphReview(original,corpus.graph,null),legacy);
 for(const k of ['scope','purpose','graphDigest','recordRef','recordDigest'])assert.deepEqual(original[k],legacy[k]);
 assert.equal(JSON.stringify(corpus),before);
 const changed=structuredClone(corpus.graph);changed.limitations[0]='Substituted original graph';
 await assert.rejects(withGraphReview(legacy,changed,review.effectiveAt));
 for(const time of ['',null,42,{},'2026-10-19T12:00:00.1234Z']){
  if(time!==null)await assert.rejects(withGraphReview(legacy,corpus.graph,time));
 }
});
