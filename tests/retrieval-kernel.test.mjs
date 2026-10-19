import test from 'node:test';import assert from 'node:assert/strict';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';import {digest} from '../contracts/codec.ts';
import {manifest,wire} from '../contracts/retrieval/manifests.ts';
import {execFileSync} from 'node:child_process';
function input(){const r=id=>({id,revision:'r:1'});const documents=[{record:r('b'),text:'steel polymer',embedding:null},{record:r('a'),text:'steel polymer',embedding:null},{record:r('c'),text:'unrelated',embedding:null}];const relations=[{record:r('edge:1'),source:r('a'),target:r('c'),relation_type:'supports'}];return {schema:'wls.retrieval-kernel.v1',snapshot_ref:'snapshot:fixture',access_attestation_ref:'access:fixture',snapshot_digest:digest({documents,relations}),documents,relations,query:'STEEL',query_vector:null,seeds:[r('a')],transitions:[{from:0,to:1,relation_type:'supports',reverse:false}],accepting:[1]};}
test('actual Rust kernel preserves ranks, typed witnesses and exact evidence lane',async()=>{
 const kernel=kernelBinding(),p=input(),v=await kernel.execute(p);
 assert.equal(v.lexical[0].record.id,'a');assert.equal(v.semantic_status,'unavailable');assert.equal(v.generation_candidates[0].id,'a');assert.deepEqual(JSON.parse(JSON.stringify(v.graph.witnesses[0].edges)),[{id:'edge:1',revision:'r:1'}]);
 p.snapshot_digest='sha256:bad';await assert.rejects(kernel.execute(p),/REFUSED/);
 const cancelled=new AbortController();cancelled.abort();await assert.rejects(kernel.execute(input(),{signal:cancelled.signal}),/CANCELLED/);
});
test('TypeScript and Python manifest roots and deterministic wire bytes agree',()=>{
 const rows=[{id:'β',revision:'r:2',payload:{'2':'two','10':'ten'}},{id:'a',revision:'r:1',payload:{'é':'\u2028'}}];
 const python=JSON.parse(execFileSync('.venv/bin/python',['-c',"import json,sys;sys.path.insert(0,'python');from wls.manifests import build,wire;x=json.load(sys.stdin);v=build('eligible-records',x,ordering_profile='wls.record-id-revision-order.v1',order_key=lambda r:(r['id'],r['revision']));print(json.dumps({'root':v['rootDigest'],'wire':wire(x).hex()}))"],{input:JSON.stringify(rows),encoding:'utf8'}));
 assert.equal(manifest('eligible-records',rows,'wls.record-id-revision-order.v1',r=>[r.id,r.revision]).rootDigest,python.root);assert.equal(wire(rows).toString('hex'),python.wire);
});
test('actual Rust IPC preserves signed-zero snapshot and vector identities',async()=>{
 const p=input();for(const d of p.documents)d.embedding=[-0,1];p.query_vector=[-0,1];
 p.snapshot_digest=digest({documents:p.documents,relations:p.relations});
 const result=await kernelBinding().execute(p);
 assert.equal(result.input_snapshot_digest,p.snapshot_digest);assert.equal(result.semantic_status,'complete');
 const positive=structuredClone(p);for(const d of positive.documents)d.embedding=[0,1];
 assert.notEqual(digest({documents:positive.documents,relations:positive.relations}),p.snapshot_digest);
});
