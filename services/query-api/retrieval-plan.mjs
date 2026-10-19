/** Resolve a bounded read AST. Arguments are immutable Ledger documents, not code. */
import {resolveSemantic} from './retrieval-semantic.mjs';
import {digest} from '../../contracts/codec.ts';
import {TEMPORAL_PROFILE} from './retrieval-validity.mjs';
export const READ_OPERATORS=['ResolveEntity','Filter','Lexical','Expand','Fuse','SelectEvidence','Aggregate','TemporalJoin','SpatialFilter','Semantic','AssemblePacket'];
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const text=(s,max=256)=>typeof s==='string'&&s.length>0&&Buffer.byteLength(s)<=max&&!s.includes('\0');
const unique=(v,max=32)=>Array.isArray(v)&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>text(x));
export function ontologyProfile(o){
 if(!fields(o,['schema','revision','relation_types'])||!text(o.revision)||!Array.isArray(o.relation_types)||o.relation_types.length>32)throw Error('ontology-profile');
 if(o.schema==='wls.document-retrieval-ontology.v1'){if(o.relation_types.length)throw Error('untyped-ontology-relations');return new Map();}
 if(o.schema!=='wls.domain-retrieval-ontology.v1')throw Error('ontology-profile');
 const result=new Map();
 for(const r of o.relation_types){if(!fields(r,['id','source_types','target_types'])||!text(r.id)||!unique(r.source_types)||!r.source_types.length||!unique(r.target_types)||!r.target_types.length||result.has(r.id))throw Error('ontology-signature');result.set(r.id,r);}
 return result;
}
export function compilePlan(request,frozen,ontology){
 if(request.intent.type!=='typed_plan')return null;
 if(!['wls:retrieval-read-ast.v1','wls:retrieval-retained-science-ast.v1','wls:retrieval-packet-ast.v1'].includes(request.intent.ast_profile_ref))throw Error('ast-profile-unavailable');
 const signatures=ontologyProfile(ontology),recordIds=new Set(frozen.documents.map(d=>d.record.id)),nodes=[];
 const consumed=new Set(request.intent.nodes.flatMap(n=>n.input_refs));
 if(request.intent.nodes.slice(0,-1).some(n=>!consumed.has(n.node_id)))throw Error('ast-disconnected-stage');
 for(const node of request.intent.nodes){
  if(!READ_OPERATORS.includes(node.kind)||new Set(node.input_refs).size!==node.input_refs.length)throw Error('ast-operator-unavailable');
  const retained=frozen.records.find(r=>r.record.id===node.arguments_ref);
  const a=retained?.value;
  if(retained?.kind!=='wls:retrieval-arguments'||!fields(a,['schema','kind','parameters'])||a.schema!=='wls.retrieval-plan-arguments.v1'||a.kind!==node.kind)throw Error('ast-argument-binding');
  const p=a.parameters;let resolved=null;
  if(['ResolveEntity','Filter'].includes(node.kind)){
   if(!fields(p,['record_ids'])||!unique(p.record_ids)||p.record_ids.some(id=>!recordIds.has(id)))throw Error('ast-record-selection');
  }else if(node.kind==='Lexical'){
   if(!fields(p,['text'])||typeof p.text!=='string'||Buffer.byteLength(p.text)>4096||node.input_refs.length>1)throw Error('ast-lexical-arguments');
  }else if(node.kind==='Semantic'){
   if(!['wls:retrieval-retained-science-ast.v1','wls:retrieval-packet-ast.v1'].includes(request.intent.ast_profile_ref)||node.input_refs.length!==1)throw Error('ast-semantic-profile');
   resolved=resolveSemantic(retained,request,frozen);
  }else if(node.kind==='Expand'){
   if(!fields(p,['transitions','accepting'])||!Array.isArray(p.transitions)||!p.transitions.length||p.transitions.length>16||!Array.isArray(p.accepting)||!p.accepting.length||p.accepting.length>16||new Set(p.accepting).size!==p.accepting.length||p.accepting.some(n=>!Number.isInteger(n)||n<0||n>16)||node.input_refs.length!==1)throw Error('ast-expansion-profile');
   for(const t of p.transitions)if(!fields(t,['from','to','relation_type','reverse'])||![t.from,t.to].every(n=>Number.isInteger(n)&&n>=0&&n<=16)||typeof t.reverse!=='boolean'||!request.relation_type_refs.includes(t.relation_type)||!signatures.has(t.relation_type))throw Error('ast-relation-scope');
  }else if(node.kind==='SpatialFilter'){
   if(!['wls:retrieval-retained-science-ast.v1','wls:retrieval-packet-ast.v1'].includes(request.intent.ast_profile_ref)||node.input_refs.length!==1||!fields(p,['assessments'])||!retained.analysis||retained.analysis.output.assessments.some(a=>!request.analytical_operation_refs.includes(a.operation)))throw Error('ast-retained-spatial-binding');
  }else if(['Aggregate','TemporalJoin'].includes(node.kind)){
   const chronological=node.kind==='TemporalJoin'&&retained.analysis?.output.schema==='wls.read-chronological-result.v1';
   if(chronological&&request.contract_profile_ref!==TEMPORAL_PROFILE)throw Error('ast-chronological-profile');
   const operation=node.kind==='Aggregate'?'wls.read.aggregate.v1':chronological?'wls.read.chronological-paths.v1':'wls.read.temporal-join.v1';
   if(!['wls:retrieval-retained-science-ast.v1','wls:retrieval-packet-ast.v1'].includes(request.intent.ast_profile_ref)||node.input_refs.length!==1||!fields(p,['occurrence_ref'])||!retained.inputRefs.includes(p.occurrence_ref)||!request.analytical_operation_refs.includes(operation)||!retained.analysis)throw Error('ast-retained-analysis-binding');
   if(node.kind==='Aggregate'){const parent=nodes.find(n=>n.node_id===node.input_refs[0]);if(!parent||!['ResolveEntity','Filter'].includes(parent.kind)||parent.input_refs.length)throw Error('ast-aggregate-complete-explicit-scope-required');}
  }else if(node.kind==='AssemblePacket'){
   if(request.intent.ast_profile_ref!=='wls:retrieval-packet-ast.v1'||request.output_kind!=='evidence_packet'||node!==request.intent.nodes.at(-1)||node.input_refs.length!==1||!fields(p,[]))throw Error('ast-packet-profile');
  }else if(node.kind==='Fuse'){
   if(!fields(p,[])||node.input_refs.length<1||node.input_refs.length>3)throw Error('ast-fusion-arguments');
  }else if(node.kind==='SelectEvidence'){
   if(!fields(p,['limit'])||!Number.isInteger(p.limit)||p.limit<1||p.limit>40||node.input_refs.length!==1)throw Error('ast-selection-arguments');
  }
  nodes.push({node_id:node.node_id,input_refs:node.input_refs,kind:node.kind,arguments:resolved??retained.analysis??p});
 }
 if(request.output_kind==='evidence_packet'&&nodes.at(-1)?.kind!=='AssemblePacket')throw Error('ast-packet-required');
 const operations=nodes.flatMap(n=>n.kind==='SpatialFilter'?n.arguments.output.assessments.map(a=>a.operation):n.kind==='Aggregate'?['wls.read.aggregate.v1']:n.kind==='TemporalJoin'?[n.arguments.output.schema==='wls.read-chronological-result.v1'?'wls.read.chronological-paths.v1':'wls.read.temporal-join.v1']:[]);
 if(new Set(nodes.flatMap(n=>(n.arguments.occurrence_refs??[]).map(r=>r.id))).size>16)throw Error('ast-occurrence-budget');
 if(request.model_profile_ref&&!nodes.some(n=>n.kind==='Semantic'))throw Error('ast-unconsumed-model-profile');
 if(request.analytical_operation_refs.some(r=>!operations.includes(r)))throw Error('ast-unconsumed-operation-scope');
 return nodes;
}
export function validateDomain(frozen,ontology){
 const types=new Map((frozen.domainNodes??[]).map(n=>[n.record.id,n.nodeType])),signatures=ontologyProfile(ontology);
 for(const e of frozen.relations){const signature=signatures.get(e.relation_type);if(!signature||!signature.source_types.includes(types.get(e.source.id))||!signature.target_types.includes(types.get(e.target.id)))throw Error('domain-endpoint-signature');}
 if(new Set(frozen.documents.map(d=>d.record.id)).size!==frozen.documents.length)throw Error('domain-record-id-ambiguity');
 return digest({nodes:frozen.domainNodes??[],relations:frozen.relations});
}
