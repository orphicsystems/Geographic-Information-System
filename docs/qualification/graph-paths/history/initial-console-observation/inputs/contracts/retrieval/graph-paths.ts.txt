/** A presentation-only view of paths already returned by the retained kernel.
 * No graph expansion, relation lookup, admission or analytical execution. */
export type PathRef={id:string;revision:string};
export type EvidencePath={records:PathRef[];edges:PathRef[];state:number};
export type PathGroup={stage:string;status:string;paths:EvidencePath[]};
export type GraphPaths={artifact:string;snapshot:string;groups:PathGroup[];total:number};
const bytes=new TextEncoder();
const object=(v:any)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:any,names:string[])=>object(v)&&Object.keys(v).sort().join(',')===[...names].sort().join(',');
const text=(v:any)=>typeof v==='string'&&v.length>0&&v.isWellFormed()&&bytes.encode(v).length<=256;
const status=(v:any)=>v==='complete'||v==='partial';
function reference(v:any):PathRef{
 if(!keys(v,['id','revision'])||!text(v.id)||!text(v.revision))throw Error('graph-path-reference');
 return {id:v.id,revision:v.revision};
}
function paths(value:any):EvidencePath[]{
 if(!Array.isArray(value)||value.length>256)throw Error('graph-path-budget');
 return value.map(p=>{
  if(!keys(p,['records','edges','state'])||!Array.isArray(p.records)||!Array.isArray(p.edges)
   ||p.records.length<1||p.records.length>4||p.edges.length!==p.records.length-1
   ||!Number.isInteger(p.state)||p.state<0||p.state>65535)throw Error('graph-path-shape');
  const records=p.records.map(reference),edges=p.edges.map(reference);
  const identity=(r:PathRef)=>JSON.stringify([r.id,r.revision]);
  if(new Set(records.map(identity)).size!==records.length||new Set(edges.map(identity)).size!==edges.length)throw Error('graph-path-cycle');
  return {records,edges,state:p.state};
 });
}
export function graphPaths(result:any,artifact:any):GraphPaths|null{
 const p=artifact?.value;
 // Pages and evidence packets carry other contracts. Absence here is never
 // evidence of no relationships, and it never triggers another artifact read.
 if(p?.schema!=='wls.retrieval-kernel-result.v1')return null;
 if(artifact.schema!=='wls.retrieval-artifact.v1'||!text(artifact.id)
  ||artifact.id!==result?.outputs?.[0]?.ref||artifact.id!==result.candidate_manifest_ref
  ||artifact.id!==result.evidence_paths_ref||!text(p.snapshot_ref)
  ||p.snapshot_ref!==result.semantic_snapshot_ref)throw Error('graph-path-binding');
 const groups:PathGroup[]=[];
 if(p.plan!==undefined&&p.graph!==undefined)throw Error('graph-path-mixed-profile');
 if(p.plan!==undefined){
  if(!object(p.plan)||!status(p.plan.status)||!Array.isArray(p.plan.stages)
   ||p.plan.stages.length<1||p.plan.stages.length>16)throw Error('graph-path-stage-budget');
  const seen=new Set();
  for(const s of p.plan.stages){
   if(!object(s)||!text(s.node_id)||seen.has(s.node_id)||!status(s.status))throw Error('graph-path-stage');
   seen.add(s.node_id);groups.push({stage:s.node_id,status:s.status,paths:paths(s.evidence_paths)});
  }
 }else{
  if(!object(p.graph)||!status(p.graph.status))throw Error('graph-path-profile');
  groups.push({stage:'graph',status:p.graph.status,paths:paths(p.graph.witnesses)});
 }
 return {artifact:artifact.id,snapshot:p.snapshot_ref,groups,total:groups.reduce((n,g)=>n+g.paths.length,0)};
}
