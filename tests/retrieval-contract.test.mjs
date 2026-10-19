import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {request,result} from '../contracts/retrieval/validate.ts';
for(const v of JSON.parse(readFileSync('contracts/retrieval/conformance.json','utf8')))test('D1 '+v.name,()=>{
 let accepted=false;try{(JSON.parse(v.raw).schema==='wls.retrieval-result.v1'?result:request)(v.raw);accepted=true;}catch{}
 assert.equal(accepted,v.accept);
});
