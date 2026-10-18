import test from 'node:test';import assert from 'node:assert/strict';
import {rational,decimal} from '../contracts/numeric.ts';
test('exact rational/decimal strings never pass through binary64',()=>{
 const r={kind:'rational',numerator:'9007199254740993',denominator:'3'};assert.deepEqual(rational(r),r);
 assert.equal(decimal({kind:'decimal',value:'0.10000000000000000001'}).value,'0.10000000000000000001');
 for(const denominator of ['0','-1','1.0','01',true])assert.throws(()=>rational({...r,denominator}));
 for(const value of ['1e-3','NaN','01',true])assert.throws(()=>decimal({kind:'decimal',value}));
});
import{readFileSync}from'node:fs';
for(const v of JSON.parse(readFileSync(new URL('../contracts/golden-vectors/exact-numbers.json',import.meta.url),'utf8'))){
 test('shared exact numeric: '+v.id,()=>{const run=()=>v.value.kind==='rational'?rational(v.value):decimal(v.value);if(v.accept)assert.deepEqual(run(),v.value);else assert.throws(run);});
}
