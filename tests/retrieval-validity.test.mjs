import test from 'node:test';import assert from 'node:assert/strict';
import {validityDescriptor,qualifiedWorldRoots,DEPENDENCY_ROLES} from '../services/query-api/retrieval-validity.mjs';
const start='2026-10-19T01:00:00Z',end='2026-10-19T02:00:00Z',instant=Date.parse(end);
const record=(id,kind='wls:retrieval-node',descriptor={start,end,end_kind:'declared'})=>({record:{id,revision:'fixture:revision'},kind,validity:descriptor});
const edge=(a,b,role)=>({source:{id:a},target:{id:b},role});
const roles=Object.fromEntries(DEPENDENCY_ROLES.map(r=>[r,{world_valid_required:r==='model-input'}]));
function select(records,edges,roots=['root']){return qualifiedWorldRoots(new Map(records.map(r=>[r.record.id,r])),edges,{roots,required:[],roles,effective:instant});}
test('validity metadata binds the native interval and never changes unknown into open',()=>{
 const value={effective_from:start,effective_to:null};assert.equal(validityDescriptor(value).end_kind,'declared-open');
 const declared={schema:'wls.retrieval-validity.v1',start,end:null,end_kind:'unknown'};assert.equal(validityDescriptor(value,declared).end_kind,'unknown');
 for(const change of [v=>v.start=end,v=>v.end=end,v=>v.end_kind='declared',v=>v.extra=true]){const d=structuredClone(declared);change(d);assert.throws(()=>validityDescriptor(value,d));}
 assert.throws(()=>validityDescriptor({effective_from:end,effective_to:start}));
});
test('half-open boundaries, unknowns and false-role prerequisites keep distinct meanings',()=>{
 const root=record('root','wls:retrieval-node',{start,end:null,end_kind:'declared-open'}),past=record('past');
 assert.equal(select([root,past],[edge('root','past','derived-from')]).selected.has('root'),true);
 assert.equal(select([root,past],[edge('root','past','model-input')]).selected.has('root'),false,'The end instant is excluded');
 const unknown=record('past','wls:retrieval-node',{start,end:null,end_kind:'unknown'}),result=select([root,unknown],[edge('root','past','model-input')]);assert.equal(result.unknown,true);assert.equal(result.selected.size,0);
 assert.equal(select([root,unknown],[edge('root','past','derived-from')]).unknown,false);
});
test('world gates recurse through required roles but do not treat artifacts or policies as world subjects',()=>{
 const root=record('root','wls:retrieval-node',{start,end:null,end_kind:'declared-open'}),middle=record('middle','wls:scientific-artifact'),past=record('past');
 assert.equal(select([root,middle],[edge('root','middle','model-input')]).selected.has('root'),true);
 assert.equal(select([root,middle,past],[edge('root','middle','derived-from'),edge('middle','past','model-input')]).selected.has('root'),false);
 const graph=[edge('root','middle','derived-from'),edge('middle','root','execution-input')];assert.throws(()=>select([root,middle],graph),/cycle/);
 assert.throws(()=>select([root],[edge('root','absent','derived-from')]),/binding/);assert.throws(()=>select([root,middle],[edge('root','middle','caller-invented')]),/binding/);
});
