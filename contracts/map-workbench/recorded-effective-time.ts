/** Recorded effective intervals. Not world-effective adjudication or inference. */
import {domainGraph} from './domain-graph.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';
import {jsonWire} from '../json-wire.ts';

function status(row:any,instant:number|null){
 if(row.inferenceBasis!==undefined&&row.inferenceBasis!=='not-recorded')throw Error('recorded-effective-time');
 if(row.effectiveFrom===null&&row.effectiveTo===null)return 'effective-interval-not-recorded';
 if(instant===null||row.effectiveFrom===null)return 'recorded-interval-present-uninspected';
 const start=retainedInstant(row.effectiveFrom),end=row.effectiveTo===null?null:retainedInstant(row.effectiveTo);
 if(instant<start)return 'recorded-interval-before';
 if(end!==null&&instant>=end)return 'recorded-interval-after';
 return 'recorded-interval-covers';
}

export function recordedEffectiveInspection(graph:unknown,scope:ScientificScope,inspectionAt:string|null){
 const g=domainGraph(graph,scope);
 if(g.timeMode!=='system-available-as-of'||g.effectiveAt!==null||g.activeAdjudication!=='not-evaluated')throw Error('recorded-effective-time');
 const instant=inspectionAt===null?null:retainedInstant(inspectionAt);
 const result={schema:'wls.recorded-effective-inspection.v1',scope:{...scope},inspectionAt,
  availabilityCutoff:g.cutoff,availabilityCutoffUsedAsEffectiveTime:false,
  physicalEffectiveTime:'not-established',inferenceProvenance:'not-recorded',activeAdjudication:'not-evaluated',
  nodes:g.nodes.map((n:any)=>({id:n.id,status:status(n,instant)})),
  relations:g.relations.map((e:any)=>({id:e.id,status:status(e,instant),inferenceBasis:'not-recorded' as const})),
  limitations:[
   'Recorded effective intervals are source fields, not a physical effective time.',
   'Availability cutoff is not substituted for world-effective time.',
   'Inference provenance is not recorded. Active adjudication is not evaluated.',
  ]};
 jsonWire(result);return result;
}
