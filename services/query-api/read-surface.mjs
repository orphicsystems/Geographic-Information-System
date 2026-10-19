/** One bounded read dispatch shared by HTTP and MCP. No command surface is registered. */
import {QueryError} from './query.mjs';
const TOOLS=Object.freeze({
 'wls_projection':{description:'Read a snapshot-bound investigation projection; source mode and limitations remain explicit.',allowed:['product','cutoff','mode','effectiveAt','limit','cursor','snapshot']},
 'wls_dossier':{description:'Reopen a pinned retained investigation packet without execution; source mode and export limitations remain explicit.',allowed:['product']},
 'wls_analysis':{description:'Read the retained NCP result, cutoff, source mode and limitations.',allowed:['product']},
 'wls_findings':{description:'Read scoped retained findings without promoting unknown checks.',allowed:['product']},
 'wls_findings_context':{description:'Read scoped retained finding dimensions for an exact admitted projection and view cutoff; no computation.',allowed:['product','projectionRef','cutoff']},
 'wls_evidence':{description:'Inspect exact retained evidence under its display rights.',allowed:['id']}
 ,'wls_measurement_context':{description:'Read scoped clocks, quality, quantity basis and uncertainty for an exact selection or a retained scientific fixture.',allowed:['product','cutoff','id','walkthrough']}
});
export function descriptors(){return Object.entries(TOOLS).map(([name,t])=>({name,description:t.description,
 inputSchema:{type:'object',properties:Object.fromEntries(t.allowed.map(k=>[k,{type:'string',maxLength:k==='cursor'?1024:256}])),additionalProperties:false}}));}
export function read(reader,name,args){
 const t=TOOLS[name];
 if(!t)throw new QueryError('unauthorized','Tool not registered for read role');
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!t.allowed.includes(k)||typeof args[k]!=='string'||args[k].length>(k==='cursor'?1024:256)))throw new QueryError('malformed','Bounded read arguments required');
 if(['wls_dossier','wls_analysis','wls_findings'].includes(name)){
  if(Object.keys(args).join(',')!=='product'||!['materials','corridor','procurement'].includes(args.product))throw new QueryError('malformed','Known product required');
  const method=name.slice(4);if(typeof reader[method]!=='function')throw new QueryError('unavailable','Retained dossier reader is not bound');
  return reader[method](args.product);
 }
 if(name==='wls_findings_context'){if(Object.keys(args).sort().join(',')!=='cutoff,product,projectionRef'||typeof reader.findingsContext!=='function')throw new QueryError('unavailable','Scoped findings reader unbound');return reader.findingsContext(args);}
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
