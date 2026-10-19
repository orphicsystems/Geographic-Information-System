import test from 'node:test';
import assert from 'node:assert/strict';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {digest} from '../contracts/codec.ts';
import {compilePlan} from '../services/query-api/retrieval-plan.mjs';
const ref=id=>({id,revision:'revision:fixture'});
const documents=['a','b','c','d'].map(id=>({record:ref(id),text:id==='a'?'polymer steel':id==='b'?'steel polymer':'unrelated',embedding:null}));
const relations=[{record:ref('edge:1'),source:ref('a'),target:ref('c'),relation_type:'located-in'},{record:ref('edge:2'),source:ref('a'),target:ref('d'),relation_type:'owns'}];
const node=(node_id,kind,args,input_refs=[])=>({node_id,kind,input_refs,arguments:args});
function input(plan){const bound={documents,relations,plan};return {schema:'wls.retrieval-kernel.v1',snapshot_ref:'snapshot:fixture',access_attestation_ref:'access:fixture',snapshot_digest:digest(bound),...bound,query:'',query_vector:null,seeds:[],transitions:[],accepting:[]};}
test('actual Rust executes resolved DAG, typed paths, filtered corpus and deterministic fusion',async()=>{
 const plan=[node('seed','ResolveEntity',{record_ids:['a']}),node('path','Expand',{transitions:[{from:0,to:1,relation_type:'located-in',reverse:false}],accepting:[1]},['seed']),node('text','Lexical',{text:'STEEL'}),node('fused','Fuse',{},['path','text']),node('out','SelectEvidence',{limit:3},['fused'])];
 const output=JSON.parse(JSON.stringify(await kernelBinding().execute(input(plan))));
 assert.equal(output.plan.status,'complete');assert.deepEqual(output.plan.stages[1].record_refs,[ref('c')]);
 assert.deepEqual(output.plan.stages[1].evidence_paths[0].edges,[ref('edge:1')]);
 assert.deepEqual(output.rerank_candidates.map(r=>r.id),['a','c','b']);
 const filtered=await kernelBinding().execute(input([node('filter','Filter',{record_ids:['b']}),node('lexical','Lexical',{text:'steel'},['filter'])]));
 assert.deepEqual(JSON.parse(JSON.stringify(filtered.generation_candidates)),[ref('b')]);
});
test('native AST refuses unknown parameters, disconnected/forward nodes and widened budgets',async()=>{
 for(const plan of [
  [node('n','Lexical',{text:'steel',shell:'whoami'})],
  [node('unused','Lexical',{text:'polymer'}),node('out','Lexical',{text:'steel'})],
  [node('out','Lexical',{text:'steel'},['future'])],
  [node('seed','ResolveEntity',{record_ids:['a']}),node('out','SelectEvidence',{limit:41},['seed'])],
  [node('seed','ResolveEntity',{record_ids:['missing']})],
  [{...node('out','Lexical',{text:'steel'}),command:'whoami'}],
 ])await assert.rejects(kernelBinding().execute(input(plan)),/REFUSED/);
 const altered=input([node('out','Lexical',{text:'steel'})]);altered.plan[0].arguments.text='polymer';await assert.rejects(kernelBinding().execute(altered),/REFUSED/);
});
test('argument records and relation allowlists are resolved before native execution',()=>{
 const r={intent:{type:'typed_plan',ast_profile_ref:'wls:retrieval-read-ast.v1',nodes:[{node_id:'seed',kind:'ResolveEntity',input_refs:[],arguments_ref:'args:seed'}]},relation_type_refs:[]};
 const f={documents,records:[{record:ref('args:seed'),kind:'wls:retrieval-arguments',value:{schema:'wls.retrieval-plan-arguments.v1',kind:'ResolveEntity',parameters:{record_ids:['a']}}}]};
 const ontology={schema:'wls.document-retrieval-ontology.v1',revision:'r:1',relation_types:[]};
 assert.deepEqual(compilePlan(r,f,ontology),[node('seed','ResolveEntity',{record_ids:['a']})]);
 f.records[0].value.kind='Filter';assert.throws(()=>compilePlan(r,f,ontology),/binding/);
});
test('a pruned alternate simple-path history cannot produce a complete negative',async()=>{
 const docs=['B','D','E'].map(id=>({record:ref(id),text:'fixture',embedding:null})),edge=(id,a,b,relation_type)=>({record:ref(id),source:ref(a),target:ref(b),relation_type});
 const edges=[...Array.from({length:3},(_,i)=>edge('parallel:'+i,'D','B','supports')),edge('fourth','E','B','supports'),edge('finish','B','D','owns')];
 const plan=[node('seeds','ResolveEntity',{record_ids:['D','E']}),node('paths','Expand',{transitions:[{from:0,to:1,relation_type:'supports',reverse:false},{from:1,to:2,relation_type:'owns',reverse:false}],accepting:[2]},['seeds'])];
 const p=input(plan);p.documents=docs;p.relations=edges;p.snapshot_digest=digest({documents:docs,relations:edges,plan});
 const result=await kernelBinding().execute(p);assert.equal(result.plan.status,'partial');assert.deepEqual(result.generation_candidates,[]);
});
