/** One bounded read dispatch shared by HTTP and MCP. No command surface is registered. */
import {QueryError} from './query.mjs';
const TOOLS=Object.freeze({
 'wls_projection':{description:'Read a snapshot-bound investigation projection; source mode and limitations remain explicit.',allowed:['product','cutoff','mode','effectiveAt','limit','cursor','snapshot']},
 'wls_dossier':{description:'Reopen a pinned retained investigation packet without execution; source mode and export limitations remain explicit.',allowed:['product']},
 'wls_analysis':{description:'Read the retained NCP result, cutoff, source mode and limitations.',allowed:['product']},
 'wls_findings':{description:'Read scoped retained findings without promoting unknown checks.',allowed:['product']},
 'wls_findings_context':{description:'Read scoped retained finding dimensions for an exact admitted projection and view cutoff; no computation.',allowed:['product','projectionRef','cutoff']},
 'wls_scientific_context':{description:'Inspect owner-linked retained Bench or Recompiler receipts under an exact projection and cutoff; no computation or physical-validity claim.',allowed:['product','projectionRef','cutoff','ref']},
 'wls_analysis_context':{description:'Inspect an original retained product analysis for an exact projection and cutoff; no analytical execution or admission.',allowed:['product','projectionRef','cutoff']},
 'wls_investigation_context':{description:'Present the three retained product systems for one cutoff. Missing pins stay unavailable. No execution or admission.',allowed:['cutoff']},
 'wls_domain_context':{description:'Read original owner-linked typed graph records, review history and bounded source support under an exact projection/cutoff; no active world adjudication or execution.',allowed:['product','projectionRef','cutoff','ref']},
 'wls_evidence':{description:'Inspect exact retained evidence under its display rights.',allowed:['id']}
 ,'wls_measurement_context':{description:'Read scoped clocks, quality, quantity basis and uncertainty for an exact selection or a retained scientific fixture.',allowed:['product','cutoff','id','walkthrough']},
 'wls_retrieval':{description:'Read bounded eligible evidence or a registered read AST under explicit purpose/cutoff; no analytical execution, collection or admission.',allowed:['request']},
 'wls_retrieval_artifact':{description:'Reopen an authorized artifact of a retained retrieval; current rights are rechecked.',allowed:['ref']}
});
const bound=k=>k==='request'?16384:k==='cursor'?1024:256;
export function descriptors(){return Object.entries(TOOLS).map(([name,t])=>({name,description:t.description,
 inputSchema:{type:'object',properties:Object.fromEntries(t.allowed.map(k=>[k,{type:'string',maxLength:bound(k)}])),additionalProperties:false}}));}
export function read(reader,name,args,{signal}={}){
 const t=TOOLS[name];
 if(!t)throw new QueryError('unauthorized','Tool not registered for read role');
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!t.allowed.includes(k)||typeof args[k]!=='string'||Buffer.byteLength(args[k])>bound(k)))throw new QueryError('malformed','Bounded read arguments required');
 if(name==='wls_retrieval'||name==='wls_retrieval_artifact'){
  const key=name==='wls_retrieval'?'request':'ref',method=name==='wls_retrieval'?'retrieval':'retrievalArtifact';
  if(Object.keys(args).join(',')!==key||typeof reader[method]!=='function')throw new QueryError('unavailable','Qualified retrieval reader is unbound');
  return reader[method](args[key],{signal});
 }
 if(['wls_dossier','wls_analysis','wls_findings'].includes(name)){
  if(Object.keys(args).join(',')!=='product'||!['materials','corridor','procurement'].includes(args.product))throw new QueryError('malformed','Known product required');
  const method=name.slice(4);if(typeof reader[method]!=='function')throw new QueryError('unavailable','Retained dossier reader is not bound');
  return reader[method](args.product);
 }
 if(name==='wls_investigation_context'){if(Object.keys(args).join(',')!=='cutoff'||typeof reader.investigationContext!=='function')throw new QueryError('unavailable','Investigation reader unbound');return reader.investigationContext(args,{signal});}
 if(name==='wls_findings_context'){if(Object.keys(args).sort().join(',')!=='cutoff,product,projectionRef'||typeof reader.findingsContext!=='function')throw new QueryError('unavailable','Scoped findings reader unbound');return reader.findingsContext(args);}
 if(['wls_scientific_context','wls_analysis_context','wls_domain_context'].includes(name)){
  const method={wls_scientific_context:'scientificContext',wls_analysis_context:'analysisContext',wls_domain_context:'domainContext'}[name];
  if(typeof reader[method]!=='function')throw new QueryError('unavailable','Scoped retained reader unbound');
  return reader[method](args,{signal});
 }
 if(name==='wls_evidence'){
  if(Object.keys(args).join(',')!=='id')throw new QueryError('malformed','Evidence identity required');
  return reader.evidence(args.id);
 }
 if(name==='wls_measurement_context'){
  if(typeof reader.measurement!=='function')throw new QueryError('unavailable','Measurement read model unbound');
  return reader.measurement(args);
 }
 return reader.query(new URLSearchParams(args));
}
