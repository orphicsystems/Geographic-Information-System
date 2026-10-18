import {digest,type Json}from'../../contracts/codec.ts';
function parseTime(value:string):number{const ms=Date.parse(value);if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)||!Number.isFinite(ms)||new Date(value.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)!==value.slice(0,10))throw Error('invalid-cutoff');return ms;}
import{validateIndustrialObservation,type QualityContext}from'./upstream/industrialObservationQuality.ts';
type Candidate={id:string;providerId:string;entityId:string;availableAt:string;admissionRef:string|null;value:Json;evidenceRefs:string[]};
export function economyProjection(candidates:Candidate[],cutoff:string,sourceFailures:{sourceId:string;reason:string}[]){
 const at=parseTime(cutoff);if(candidates.length>1000)throw Error('candidate-limit');
 const groups=new Map<string,Candidate[]>();
 for(const c of candidates){
  if(parseTime(c.availableAt)>at)continue;
  if(!c.id||!c.providerId||!c.entityId||!Array.isArray(c.evidenceRefs)||c.evidenceRefs.length===0)throw Error('candidate-evidence-required');
  const group=groups.get(c.entityId)??[];group.push(structuredClone(c));groups.set(c.entityId,group);
 }
 return {schema:'wls.framemapper-projection.v1',cutoff,
  entities:[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([entityId,alternatives])=>({entityId,alternatives,
   status:new Set(alternatives.map(c=>digest(c.value))).size>1?'conflict':'candidate',
   canonicalValue:null,admission:alternatives.every(c=>c.admissionRef!==null)?'references-supplied':'unadmitted'})),
  coverageWarnings:structuredClone(sourceFailures),authority:'Ledger',limitations:['Projection assembly performs no admission or entity adjudication.']};
}
export function inspectQuality(input:unknown,context:QualityContext){return validateIndustrialObservation(input,context);}
