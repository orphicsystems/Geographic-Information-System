/** Host-authored inert request templates, not evidence, permission or execution.
 * No inline operator parameters, URLs to fetch, principal, purpose or clocks.
 */
export type ReadRecipe={id:string;label:string;product:string;contract_profile_ref:string;intent:{type:'typed_plan';ast_profile_ref:string;nodes:{node_id:string;kind:string;input_refs:string[];arguments_ref:string}[]};relation_type_refs:string[];analytical_operation_refs:string[];model_profile_ref:string|null;output_kind:string;budget_profile_ref:string};
const kinds=['ResolveEntity','Filter','Lexical','Semantic','Expand','TemporalJoin','SpatialFilter','Aggregate','Fuse','SelectEvidence','AssemblePacket'];
const operations:Record<string,string[]>= {'wls.read.aggregate.v1':['Aggregate'],'wls.read.temporal-join.v1':['TemporalJoin'],'wls.read.chronological-paths.v1':['TemporalJoin'],'wls.geo.route-region-intersection.v1':['SpatialFilter'],'wls.geo.region-intersection.v1':['SpatialFilter']};
const fields=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const bytes=(v:string)=>new TextEncoder().encode(v).length;
const text=(v:any):v is string=>typeof v==='string'&&v.length>0&&v.isWellFormed()&&!v.includes('\0')&&bytes(v)<=256;
const ref=(v:any)=>text(v)&&!/^(?:https?|file|data|javascript):/i.test(v);
const refs=(v:any,max=32)=>Array.isArray(v)&&v.length<=max&&v.every(ref)&&new Set(v).size===v.length;
export function validateRecipe(r:any):asserts r is ReadRecipe{
 if(!fields(r,['id','label','product','contract_profile_ref','intent','relation_type_refs','analytical_operation_refs','model_profile_ref','output_kind','budget_profile_ref'])||!ref(r.id)||!text(r.label)||!['materials','corridor','procurement'].includes(r.product)||!['wls:retrieval-cpu.v1','wls:retrieval-temporal-cpu.v1'].includes(r.contract_profile_ref)||!refs(r.relation_type_refs)||!refs(r.analytical_operation_refs,16)||r.model_profile_ref!==null&&!ref(r.model_profile_ref)||!['structured_result','graph_view','evidence_packet'].includes(r.output_kind)||!['wls:interactive.v1','wls:interactive-paged.v1'].includes(r.budget_profile_ref))throw Error('read-recipe-contract');
 const intent=r.intent;if(!fields(intent,['type','ast_profile_ref','nodes'])||intent.type!=='typed_plan'||!['wls:retrieval-read-ast.v1','wls:retrieval-retained-science-ast.v1','wls:retrieval-packet-ast.v1'].includes(intent.ast_profile_ref)||!Array.isArray(intent.nodes)||intent.nodes.length<1||intent.nodes.length>16)throw Error('read-recipe-intent');
 const seen=new Set<string>(),consumed=new Set<string>();
 for(const n of intent.nodes){
  if(!fields(n,['node_id','kind','input_refs','arguments_ref'])||!text(n.node_id)||seen.has(n.node_id)||!kinds.includes(n.kind)||!refs(n.input_refs,3)||n.input_refs.some((id:string)=>!seen.has(id))||!ref(n.arguments_ref))throw Error('read-recipe-node');
  const arity=n.input_refs.length;if(['ResolveEntity','Filter','Lexical'].includes(n.kind)?arity>1:n.kind==='Fuse'?arity<1||arity>3:arity!==1)throw Error('read-recipe-arity');
  for(const id of n.input_refs)consumed.add(id);seen.add(n.node_id);
 }
 if(intent.nodes.slice(0,-1).some((n:any)=>!consumed.has(n.node_id)))throw Error('read-recipe-disconnected');
 const has=(kind:string)=>intent.nodes.some((n:any)=>n.kind===kind),packet=r.output_kind==='evidence_packet';
 if(has('AssemblePacket')!==packet||packet&&(intent.ast_profile_ref!=='wls:retrieval-packet-ast.v1'||intent.nodes.at(-1).kind!=='AssemblePacket'||intent.nodes.filter((n:any)=>n.kind==='AssemblePacket').length!==1||r.budget_profile_ref!=='wls:interactive.v1'))throw Error('read-recipe-packet');
 if(has('Semantic')!==(r.model_profile_ref!==null)||['Semantic','Aggregate','TemporalJoin','SpatialFilter'].some(k=>has(k))&&intent.ast_profile_ref==='wls:retrieval-read-ast.v1')throw Error('read-recipe-science-profile');
 if(r.analytical_operation_refs.some((id:string)=>!operations[id]||!operations[id].some(has))||['Aggregate','TemporalJoin','SpatialFilter'].some(k=>has(k)&&!r.analytical_operation_refs.some((id:string)=>operations[id]?.includes(k)))||r.analytical_operation_refs.includes('wls.read.chronological-paths.v1')&&r.contract_profile_ref!=='wls:retrieval-temporal-cpu.v1')throw Error('read-recipe-retained-operation');
}
export function catalog(value:any):{schema:string;recipes:ReadRecipe[]}{
 if(!fields(value,['schema','recipes'])||value.schema!=='wls.read-recipe-catalog.v1'||!Array.isArray(value.recipes)||value.recipes.length>16||bytes(JSON.stringify(value))>16384)throw Error('read-recipe-catalog');
 const ids=new Set();for(const r of value.recipes){validateRecipe(r);if(ids.has(r.id))throw Error('read-recipe-duplicate');ids.add(r.id);}return structuredClone(value);
}
export function recipeRequest(recipe:ReadRecipe,scope:{product:string;purpose:string;cutoff:string;requestId:string;continuationToken?:string}):any{
 validateRecipe(recipe);if(recipe.product!==scope.product||!text(scope.purpose)||!scope.purpose.trim()||!text(scope.requestId)||scope.continuationToken!==undefined&&(recipe.budget_profile_ref!=='wls:interactive-paged.v1'||typeof scope.continuationToken!=='string'||!scope.continuationToken||bytes(scope.continuationToken)>2048))throw Error('read-recipe-scope');
 const value={schema:'wls.retrieval-request.v1',contract_profile_ref:recipe.contract_profile_ref,request_id:scope.requestId,intent:structuredClone(recipe.intent),entity_refs:[],relation_type_refs:[...recipe.relation_type_refs],temporal_scope:{mode:'system-available-as-of',system_cutoff:scope.cutoff},requested_scope:{product:scope.product,purpose:scope.purpose,action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:recipe.output_kind,budget_profile_ref:recipe.budget_profile_ref,analytical_operation_refs:[...recipe.analytical_operation_refs],branch_policy_ref:'wls:baseline.v1',...(recipe.model_profile_ref===null?{}:{model_profile_ref:recipe.model_profile_ref}),...(scope.continuationToken===undefined?{}:{page_request:{continuation_token:scope.continuationToken}})};
 if(bytes(JSON.stringify(value))>16384)throw Error('read-recipe-request-budget');return value;
}
