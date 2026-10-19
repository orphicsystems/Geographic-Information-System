import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSemantic} from '../services/query-api/retrieval-semantic.mjs';
import {digest} from '../contracts/codec.ts';
const ref=id=>({id,revision:'revision:'+id});
function fixture(){
 const r=(id,kind,value,inputRefs=[])=>({record:ref(id),kind,value,inputRefs});
 const records=[r('bundle','wls:model-bundle',null),r('prep','wls:scientific-artifact',{}),r('model','wls:scientific-artifact',{schema:'wls.retained-embedding-model.v1',model_bundle_ref:'bundle',model_bundle_digest:'revision:bundle',preprocessing_ref:'prep',dimension:2,context_policy:'individual-document-only',origin:'frozen-external'},['bundle','prep'])];
 for(const [id,record_ref,text,vector]of [['query',null,'polymer',[1,0]],['embedding','doc','polymer document',[0,1]]])records.push(r(id,'wls:scientific-artifact',{schema:'wls.retained-embedding.v1',model_ref:'model',record_ref,content_digest:digest(text),vector},['model',...(record_ref?[record_ref]:[])]));
 const argument={value:{parameters:{text:'polymer',model_ref:'model',query_embedding_ref:'query',embedding_refs:['embedding']}},inputRefs:['model','query','embedding']};
 return {argument,request:{model_profile_ref:'model'},frozen:{records,documents:[{record:ref('doc'),text:'polymer document',embedding:null}]}};
}
test('semantic profile binds retained model, preprocessing, query and individual document content',()=>{
 const f=fixture(),resolved=resolveSemantic(f.argument,f.request,f.frozen);assert.deepEqual(resolved.query_vector,[1,0]);assert.deepEqual(resolved.embeddings,[{record:ref('doc'),vector:[0,1]}]);
});
for(const [label,mutate]of [
 ['wrong query text',f=>f.argument.value.parameters.text='other'],
 ['changed document',f=>f.frozen.documents[0].text='changed'],
 ['zero vector',f=>f.frozen.records.find(r=>r.record.id==='embedding').value.vector=[0,0]],
 ['dimension mismatch',f=>f.frozen.records.find(r=>r.record.id==='query').value.vector=[1]],
 ['different bundle',f=>f.frozen.records.find(r=>r.record.id==='model').value.model_bundle_digest='revision:other'],
 ['hidden corpus context',f=>f.frozen.records.find(r=>r.record.id==='model').value.context_policy='whole-corpus'],
 ['unqualified WLS training',f=>f.frozen.records.find(r=>r.record.id==='model').value.origin='wls-trained'],
 ['missing source dependency',f=>f.frozen.records.find(r=>r.record.id==='embedding').inputRefs=['model']],
 ['different model',f=>f.request.model_profile_ref='other'],
 ['duplicate document embedding',f=>f.argument.value.parameters.embedding_refs.push('embedding')],
])test('semantic profile refuses '+label,()=>{const f=fixture();mutate(f);assert.throws(()=>resolveSemantic(f.argument,f.request,f.frozen),/ast-semantic/);});
