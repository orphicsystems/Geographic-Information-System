/** Opaque pages over a pinned, already computed candidate set; never rerank. */
import {randomUUID} from 'node:crypto';
import {digest} from '../../contracts/codec.ts';
export const PAGED_PROFILE='wls:interactive-paged.v1';
export function preparePages(output,{request,requestDigest,snapshotRef,principalRef,artifact}){
 const records=output.generation_candidates;
 if(!Array.isArray(records)||records.length>20)throw Error('page-candidate-budget');
 const bindings=[];
 for(let start=0;start<Math.max(1,records.length);start+=10){
  const ordinal=bindings.length,record_refs=records.slice(start,start+10);
  bindings.push({ordinal,token:ordinal===0?null:'retrieval-page:'+randomUUID(),record_refs,
   output_ref:artifact('retrieval-page',{schema:'wls.retrieval-page.v1',semantic_snapshot_ref:snapshotRef,ordinal,record_refs,scope:'A bounded ranked candidate page, not an exhaustive corpus count.'})});
 }
 return {schema:'wls.retrieval-paging.v1',request_digest:requestDigest,semantic_snapshot_ref:snapshotRef,scope_digest:digest({principalRef,scope:request.requested_scope,output:request.output_kind}),bindings};
}
export function selectPage(paging,{request,requestDigest,snapshotRef,principalRef,token}){
 if(paging?.schema!=='wls.retrieval-paging.v1'||paging.request_digest!==requestDigest||paging.semantic_snapshot_ref!==snapshotRef||paging.scope_digest!==digest({principalRef,scope:request.requested_scope,output:request.output_kind})||!Array.isArray(paging.bindings)||paging.bindings.length<1||paging.bindings.length>2)throw Error('page-result-binding');
 const selected=token===undefined?paging.bindings[0]:paging.bindings.find(p=>p.token===token);
 if(!selected||token!==undefined&&selected.ordinal===0)throw Error('page-token-unavailable');
 const next=paging.bindings[selected.ordinal+1];
 return {selected,page:{ordinal:selected.ordinal,total:paging.bindings.length,terminal:!next,...(next?{next_token:next.token}:{})}};
}
