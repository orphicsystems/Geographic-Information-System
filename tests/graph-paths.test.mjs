import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {graphPaths} from '../contracts/retrieval/graph-paths.ts';
import {readDetails} from '../apps/map-workbench/retrieval-details.ts';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {digest} from '../contracts/codec.ts';
const fixture=JSON.parse(await readFile('fixtures/synthetic/graph-paths.json','utf8'));
test('shared native/browser path vectors preserve revisions and reject scope/shape substitutions',()=>{
 for(const c of fixture.cases){
  const before=JSON.stringify(c);
  if(c.accepted)assert.doesNotThrow(()=>graphPaths(c.result,c.artifact),c.name);
  else assert.throws(()=>graphPaths(c.result,c.artifact),/graph-path/,c.name);
  assert.equal(JSON.stringify(c),before);
 }
 const c=fixture.cases[0],g=graphPaths(c.result,c.artifact);
 assert.equal(g.groups[1].status,'partial');assert.equal(g.total,2);
 assert.deepEqual(g.groups[1].paths[1].records,[{id:'record:a',revision:'revision:1'},{id:'record:a',revision:'revision:2'}]);
 assert.equal(graphPaths(fixture.cases.at(-1).result,fixture.cases.at(-1).artifact),null);
 assert.equal(readDetails(c.result,c.artifact).graph.total,2);
});
test('path presentation enforces kernel bounds before rendering without truncating valid maxima',()=>{
 const c=structuredClone(fixture.cases[0]),p=c.artifact.value.plan;
 const path=p.stages[1].evidence_paths[0];
 p.stages=Array.from({length:16},(_,i)=>({node_id:'stage:'+i,status:'partial',evidence_paths:Array.from({length:256},()=>structuredClone(path))}));
 assert.equal(graphPaths(c.result,c.artifact).total,4096);
 p.stages.push({...p.stages[0],node_id:'extra'});assert.throws(()=>graphPaths(c.result,c.artifact),/stage-budget/);p.stages.pop();
 p.stages[0].evidence_paths.push(path);assert.throws(()=>graphPaths(c.result,c.artifact),/path-budget/);p.stages[0].evidence_paths.pop();
 path.records[0].id='\ud800';p.stages[0].evidence_paths[0]=path;assert.throws(()=>graphPaths(c.result,c.artifact),/reference/);
});
test('actual Rust reverse traversal and bounded partial frontier remain literal in the path inspector',async()=>{
 const ref=id=>({id,revision:'rev:'+id}),documents=['a','b','c','d','e'].map(id=>({record:ref(id),text:'authored fixture',embedding:null}));
 const relations=[['a','b'],['b','c'],['c','d'],['d','e']].map(([a,b])=>({record:ref('edge:'+a+b),source:ref(a),target:ref(b),relation_type:'supports'}));
 const plan=[{node_id:'seed',kind:'ResolveEntity',input_refs:[],arguments:{record_ids:['e']}},
  {node_id:'reverse',kind:'Expand',input_refs:['seed'],arguments:{transitions:Array.from({length:4},(_,i)=>({from:i,to:i+1,relation_type:'supports',reverse:true})),accepting:[1,2,3,4]}}];
 const input={schema:'wls.retrieval-kernel.v1',snapshot_ref:'snapshot:reverse',access_attestation_ref:'access:fixture',snapshot_digest:digest({documents,relations,plan}),documents,relations,plan,query:'',query_vector:null,seeds:[],transitions:[],accepting:[]};
 const value=await kernelBinding().execute(input),artifact={schema:'wls.retrieval-artifact.v1',id:'candidates:reverse',value};
 const result={outputs:[{ref:artifact.id}],candidate_manifest_ref:artifact.id,evidence_paths_ref:artifact.id,semantic_snapshot_ref:input.snapshot_ref};
 const shown=graphPaths(result,artifact),stage=shown.groups[1];
 assert.equal(stage.status,'partial');assert.equal(stage.paths.length,3);
 assert.deepEqual(stage.paths[2].records.map(r=>r.id),['e','d','c','b']);
 assert.deepEqual(stage.paths[2].edges.map(r=>r.id),['edge:de','edge:cd','edge:bc']);
 assert.deepEqual(stage.paths[2].edges.map(r=>r.revision),['rev:edge:de','rev:edge:cd','rev:edge:bc']);
 assert.equal(Object.hasOwn(stage.paths[2],'adjudicated'),false);
});
