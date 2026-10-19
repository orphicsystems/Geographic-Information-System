import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,readFile,writeFile,symlink} from 'node:fs/promises';
import {retrievalIndex} from '../services/query-api/retrieval-index.mjs';
import {digest} from '../contracts/codec.ts';
const ref=id=>({id,revision:'r:1'});
const context={principalRef:'principal:a',product:'materials',purpose:'research',policyEpoch:'epoch:1',snapshotRef:'snapshot:1',recipeDigest:'recipe:1'};
const corpus={documents:[{record:ref('a'),text:'polymer',embedding:null},{record:ref('b'),text:'steel',embedding:null}],relations:[{record:ref('e'),source:ref('a'),target:ref('b'),relation_type:'supports'}],domainNodes:[]};
test('exact-scan generation is atomically published, deterministic and restart-readable',async()=>{
 const root=await mkdtemp('/tmp/wls-index-');try{
  const a=retrievalIndex(root),first=await a.resolve(context,corpus);
  assert.match(first.generationRef,/^index-generation:sha256:[a-f0-9]{64}$/);
  assert.equal(first.manifest.profile,'wls.exact-scan-index.v1');
  assert.equal(first.manifest.record_count,2);assert.equal(first.manifest.relation_count,1);
  assert.equal((await retrievalIndex(root).resolve(context,corpus,{exact:first.generationRef})).generationRef,first.generationRef);
  assert.equal((await a.resolve(context,corpus)).generationRef,first.generationRef);
  const reordered={...corpus,documents:[...corpus.documents].reverse()};
  assert.equal((await a.resolve(context,reordered)).generationRef,first.generationRef);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('exact requests refuse absent, uncommitted, changed, cross-principal and corrupt generations',async()=>{
 const root=await mkdtemp('/tmp/wls-index-');try{
  const a=retrievalIndex(root),first=await a.resolve(context,corpus);
  for(const c of [{...context,principalRef:'principal:b'},{...context,purpose:'other'},{...context,policyEpoch:'epoch:2'},{...context,snapshotRef:'snapshot:2'}])await assert.rejects(a.resolve(c,corpus,{exact:first.generationRef}),/index-generation/);
  await assert.rejects(a.resolve(context,{...corpus,documents:corpus.documents.slice(0,1)},{exact:first.generationRef}),/index-/);
  await assert.rejects(a.resolve(context,corpus,{exact:'index-generation:sha256:'+'0'.repeat(64)}),/index-generation/);
  const manifest=(await readdir(root)).find(n=>n.endsWith('.publication'));
  const publication=await readFile(root+'/'+manifest);await rm(root+'/'+manifest);
  await assert.rejects(a.resolve(context,corpus,{exact:first.generationRef}),/index-generation/);
  await writeFile(root+'/'+manifest,publication);
  const generation=(await readdir(root)).find(n=>n.endsWith('.generation'));
  await writeFile(root+'/'+generation,(await readFile(root+'/'+generation,'utf8')).replace('polymer','tampered'));
  await assert.rejects(a.resolve(context,corpus,{exact:first.generationRef}),/index-integrity/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('generation build refuses dangling references, duplicates, symlinks and oversized corpora',async()=>{
 const root=await mkdtemp('/tmp/wls-index-');try{
  const a=retrievalIndex(root);
  await assert.rejects(a.resolve(context,{...corpus,documents:[corpus.documents[0],corpus.documents[0]]}),/index-record/);
  await assert.rejects(a.resolve(context,{...corpus,relations:[{...corpus.relations[0],target:ref('absent')}]}),/index-endpoint/);
  await assert.rejects(a.resolve(context,{documents:Array.from({length:5},(_,i)=>({record:ref('large:'+i),text:'x'.repeat(250000),embedding:null})),relations:[],domainNodes:[]}),/index-budget|size_limit/);
  const first=await a.resolve(context,corpus),file=(await readdir(root)).find(n=>n.endsWith('.generation'));
  const original=await readFile(root+'/'+file);await writeFile(root+'/outside',original);await rm(root+'/'+file);await symlink(root+'/outside',root+'/'+file);
  await assert.rejects(a.resolve(context,corpus,{exact:first.generationRef}),/ELOOP|index-/);
 }finally{await rm(root,{recursive:true,force:true});}
});
