/** Display preparation only. No score combines the seven independent dimensions. */
export const dimensions=['integrity','attribution','time','semantics','plausibility','corroboration','decision'] as const;
function instant(t:unknown):number{if(typeof t!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(t))throw Error('findings-clock');const n=Date.parse(t);if(!Number.isFinite(n)||new Date(n).toISOString()!==(t.length===20?t.replace('Z','.000Z'):t))throw Error('findings-clock');return n;}
export type FindingRow={verificationRef:string;targets:string[];dimension:string;outcome:'pass'|'fail'|'unknown';basis:string;verifierId:string};
export function findingRows(context:any,expected:{product:string;projectionRef:string;cutoff:string},selectionRef:string):FindingRow[]{
 if(context?.schema!=='wls.findings-context.v1'||context.physicalTruthAttested!==false||context.product!==expected.product||context.projectionRef!==expected.projectionRef||context.cutoff!==expected.cutoff||!Array.isArray(context.reports)||context.reports.length>32)throw Error('findings-view-binding');
 const boundary=instant(expected.cutoff),rows:FindingRow[]=[];
 for(const r of context.reports){
  if(typeof r.verificationRef!=='string'||!r.verificationRef||r.verificationRef.length>256)throw Error('findings-reference');
  const d=r.document;if(d===null)continue;
  if(d?.schema!=='wls.retained-verification.v1'||d.physicalTruthAttested!==false||d.product!==expected.product||instant(d.authoredAt)>boundary||instant(d.cutoff)>boundary||!Array.isArray(d.targetRefs)||!d.targetRefs.length||d.targetRefs.length>128||d.targetRefs.some((x:any)=>typeof x!=='string'||!x||x.length>256)||!Array.isArray(d.lineage?.records)||d.lineage.records.length>128||!d.lineage.records.some((x:any)=>x.id===expected.projectionRef))throw Error('findings-document-binding');
  if(!Array.isArray(d.findings)||d.findings.length!==7||new Set(d.findings.map((c:any)=>c.dimension)).size!==7)throw Error('findings-dimensions');
  for(const c of d.findings)if(!dimensions.includes(c.dimension)||!['pass','fail','unknown'].includes(c.outcome)||typeof c.basis!=='string'||c.basis.length>4096||typeof c.verifierId!=='string'||!c.verifierId||c.verifierId.length>256||!Array.isArray(c.evidenceRefs)||!c.evidenceRefs.length||c.evidenceRefs.length>128||c.evidenceRefs.some((s:any)=>typeof s!=='string'||!s||s.length>256))throw Error('findings-scope-contract');
  if(!d.lineage.records.some((r:any)=>r.id===selectionRef))continue;
  for(const c of d.findings)rows.push({verificationRef:r.verificationRef,targets:d.targetRefs,dimension:c.dimension,outcome:c.outcome,basis:c.basis,verifierId:c.verifierId});
 }
 return rows;
}
