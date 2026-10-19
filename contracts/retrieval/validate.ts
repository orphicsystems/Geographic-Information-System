/** Strict D1 sidecars; supported execution features are negotiated separately. */
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {parseStrict,type Json} from '../codec.ts';
const schema=(kind:string)=>z.fromJSONSchema(JSON.parse(readFileSync(new URL(`./wls.retrieval-${kind}.v1.json`,import.meta.url),'utf8')));
const requestSchema=schema('request'),resultSchema=schema('result');
function bounds(v:any,key=''){if(typeof v==='string'){const n=key==='text'?4096:['continuation_token','next_token'].includes(key)?2048:key==='message'?512:256;if(Buffer.byteLength(v,'utf8')>n)throw Error('retrieval-string-budget');}else if(Array.isArray(v)){for(const x of v)bounds(x,key);}else if(v&&typeof v==='object'){for(const[k,x]of Object.entries(v))bounds(x,k);}}

function clock(t:string){if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)||t.startsWith('0000')||!Number.isFinite(Date.parse(t))||new Date(t).toISOString().replace('.000Z','Z')!==t)throw Error('retrieval-time-profile');}
export function request(raw:string):any{
 const value:any=parseStrict(raw);requestSchema.parse(value);bounds(value);
 clock(value.temporal_scope.system_cutoff);if(value.temporal_scope.effective_at)clock(value.temporal_scope.effective_at);
 for(const key of ['entity_refs','relation_type_refs','analytical_operation_refs'])if(new Set(value[key]).size!==value[key].length)throw Error('duplicate-request-reference');
 if(value.intent.type==='typed_plan'){
  const nodes=value.intent.nodes;const seen=new Set<string>();
  for(const n of nodes){if(seen.has(n.node_id)||n.input_refs.some((r:string)=>!seen.has(r)))throw Error('retrieval-ast-order');seen.add(n.node_id);}
  if(nodes.some((n:any)=>n.kind==='Semantic')&&!value.model_profile_ref)throw Error('model-profile-required');
 }
 return value;
}
export function result(raw:string):any{
 const v:any=parseStrict(raw);resultSchema.parse(v);bounds(v);
 if(v.branch_results.some((b:any)=>b.requirement==='required'&&b.operation_status!=='complete')&&(v.operation_status==='complete'||v.answer_disposition==='complete'))throw Error('required-branch-incomplete');
 if(new Set([v.request_id,v.result_id,v.attempt_id]).size!==3)throw Error('retrieval-identity-collision');
 if(v.operation_status==='cancelled'&&v.coverage.state==='complete')throw Error('cancelled-coverage');
 if(v.operation_status==='complete'&&v.coverage.state!=='complete')throw Error('required-coverage-incomplete');
 if(v.outputs.length&&(!v.semantic_snapshot_ref||!v.build_manifest_ref||!v.current_access_attestation_ref||!v.exposure_manifest_ref))throw Error('delivery-binding-required');
 if(v.answer_disposition==='complete'&&v.operation_status!=='complete')throw Error('answer-status-binding');
 if(v.page.terminal&&v.page.next_token||!v.page.terminal&&!v.page.next_token)throw Error('retrieval-page-binding');
 return v;
}
