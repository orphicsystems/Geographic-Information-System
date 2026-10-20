import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {canonical,digest,parseStrict} from '../contracts/codec.ts';
import {canonicalBytes,browserDigest} from '../contracts/browser-digest.ts';
const vectors=JSON.parse(await readFile(new URL('../contracts/golden-vectors/serialization.json',import.meta.url),'utf8'));
for(const v of vectors.filter(v=>v.accept))test('portable existing commitment: '+v.id,async()=>{
 const value=parseStrict(v.json);
 assert.deepEqual(Buffer.from(canonicalBytes(value)),canonical(value));
 assert.equal(await browserDigest(value),v.digest);
});
test('portable commitment preserves UTF8 key order and distinguishes negative zero',async()=>{
 const a={'𐀀':1,'\ue000':-0,'é':'e\u0301'},b=Object.fromEntries(Object.entries(a).reverse());
 assert.equal(await browserDigest(a),digest(a));assert.equal(await browserDigest(b),digest(a));
 assert.notEqual(await browserDigest(-0),await browserDigest(0));
});
test('portable graph and source commitments match the existing codec',async()=>{
 const c=JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json',import.meta.url),'utf8'));
 for(const value of [c.graph,c.detail])assert.equal(await browserDigest(value),digest(value));
});
test('portable commitment refuses unsupported values and bounded wire violations',async()=>{
 for(const value of [NaN,Infinity,9007199254740992,1n,undefined,'\ud800',new Date(),new Array(2),'x'.repeat(1048576)])
  await assert.rejects(browserDigest(value));
 let called=false;const accessor={get x(){called=true;return 1;}};
 await assert.rejects(browserDigest(accessor));assert.equal(called,false);
 let deep=null;for(let i=0;i<34;i++)deep=[deep];await assert.rejects(browserDigest(deep));
});
