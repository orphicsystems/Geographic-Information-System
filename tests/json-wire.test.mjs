import test from 'node:test';import assert from 'node:assert/strict';
import {jsonWire} from '../contracts/json-wire.ts';import {parseStrict,digest} from '../contracts/codec.ts';
import {pipelineCall} from '../services/pipeline/runtime.mjs';
test('WLS JSON transport preserves canonical values, negative zero and exact numeric failures',()=>{
 for(const value of [-0,0,{x:-0,unicode:'Ω',list:[-0,false,null,'1.00']}])assert.equal(digest(parseStrict(jsonWire(value))),digest(value));
 assert.notEqual(jsonWire(-0),jsonWire(0));for(const x of [NaN,Infinity,9007199254740992,undefined,'\ud800'])assert.throws(()=>jsonWire(x));
 let called=false;assert.throws(()=>jsonWire(Object.defineProperty({},'x',{enumerable:true,get(){called=true;return 1;}})));assert.equal(called,false);
});
test('actual native NCP input binding retains signed-zero coordinate values',{timeout:15000},async()=>{
 const payload={inputRef:'fixture:negative-zero',crs:'EPSG:4326',verticalDatum:null,payload:{from:[-0,0],to:[1,0]}};
 const r=await pipelineCall({action:'analyze',operation:'wls.geo.distance.v1',inputRefs:[payload.inputRef],payload});assert.equal(r.execution.status,'completed');assert.equal(r.recording.metadata.wlsInputDigest,digest(payload));
});
