import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resultOrder,receiptAgeLabel,receiptGroups} from '../contracts/map-workbench/results.ts';
const corpus=JSON.parse(await readFile(new URL('../contracts/golden-vectors/receipt-results.json',import.meta.url),'utf8'));
for(const c of corpus.cases)test('shared receipt results: '+c.name,()=>{
 const original=structuredClone(c.rows),run=()=>resultOrder(c.rows,c.sort,c.descending,c.cutoff,c.query);
 if(!c.valid){assert.throws(run);return;}
 const indices=run();assert.deepEqual(indices.map(i=>c.rows[i].id),c.order);
 assert.deepEqual(c.rows.map(r=>receiptAgeLabel(r,c.cutoff)),c.labels);
 assert.deepEqual(Object.fromEntries(receiptGroups(c.rows,indices,c.cutoff).map(g=>[g.id,g.recordIds])),c.groups);
 assert.deepEqual(c.rows,original);
});
