import {digest,type Json} from '../codec.ts';
import {annotationGeometry,annotationScope,geometryPolicy} from './annotation-geometry.ts';
export const legacyAnnotationFields=['id','parentRevision','author','reason','geometry','frame','evidenceRefs','status'];
export const geometryAnnotationFields=[...legacyAnnotationFields,'schema','parentRef','coordinateUnits','view'];
export type AnnotationParent={id:string;revision:number;assertionId?:string;schema?:string;view?:unknown};
const text=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=256;
export function geometryRevision(previous:AnnotationParent|null,draft:unknown){
 const d=draft as any;if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!==[...geometryAnnotationFields].sort().join(',')||d.schema!=='wls.annotation-edit.v2')throw Error('annotation_fields');
 if(![d.id,d.author,d.reason].every(text)||d.frame!=='EPSG:4326/lon-lat'||d.coordinateUnits!=='degrees'||d.status!=='draft')throw Error('annotation_draft_only');
 if(previous?(d.id!==previous.id||d.parentRevision!==previous.revision||d.parentRef!==previous.assertionId||!/^sha256:[a-f0-9]{64}$/.test(d.parentRef)):(d.parentRevision!==null||d.parentRef!==null))throw Error('annotation_revision_conflict');
 if(previous?.schema==='wls.annotation-draft.v2'&&previous.view&&digest(previous.view as Json)!==digest(d.view as Json))throw Error('annotation_context_conflict');
 const revision=(previous?.revision??-1)+1;if(!Number.isSafeInteger(revision)||revision<0||revision>=64)throw Error('annotation_history_budget');
 annotationGeometry(d.geometry);annotationScope(d.view);
 if(!Array.isArray(d.evidenceRefs)||d.evidenceRefs.length>32||new Set(d.evidenceRefs).size!==d.evidenceRefs.length||!d.evidenceRefs.every(text))throw Error('annotation_evidence_limit');
 const result={...structuredClone(d),schema:'wls.annotation-draft.v2',revision,geometryPolicy,canonicalAdmission:false};return {...result,assertionId:digest(result as Json)};
}
/** Reconstruct the original input without changing historical v1 bytes or hashes. */
export function annotationDraft(value:any){
 if(!['wls.annotation-draft.v1','wls.annotation-draft.v2'].includes(value?.schema))throw Error('annotation_schema');
 const fields=value.schema==='wls.annotation-draft.v2'?geometryAnnotationFields:legacyAnnotationFields;
 const draft=Object.fromEntries(fields.map(k=>[k,value[k]]));if(value.schema==='wls.annotation-draft.v2')draft.schema='wls.annotation-edit.v2';return draft;
}
