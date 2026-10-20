import {annotationGeometry,annotationScope,geometryPolicy} from '../../contracts/map-workbench/annotation-geometry.ts';
import {jsonWire} from '../../contracts/json-wire.ts';

const fields=['id','parentRevision','author','reason','geometry','frame','evidenceRefs','status',
 'schema','revision','canonicalAdmission','assertionId'].sort().join(',');
const text=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=256;
/** Display only the server-verified revisions requested by this saved step.
 * Integrity is checked by the BFF; this view never computes a replacement digest. */
export function pinnedAnnotationRows(value:unknown,domainIds:string[],expectedRefs:string[]){
 if(!Array.isArray(value)||value.length>32||!Array.isArray(expectedRefs)||expectedRefs.length!==value.length)throw Error('pinned-annotation-budget');
 const ids=new Set<string>();
 return value.map((a,index)=>{
  const v2=a?.schema==='wls.annotation-draft.v2',keys=v2?fields.split(',').concat(['coordinateUnits','geometryPolicy','parentRef','view']).sort().join(','):fields;
  if(!a||Object.keys(a).sort().join(',')!==keys||!Number.isSafeInteger(a.revision)||a.revision<0||ids.has(a.id)||a.parentRevision!==(a.revision===0?null:a.revision-1))throw Error('pinned-annotation-revision');
  if(![a.id,a.author,a.reason].every(text)||!['wls.annotation-draft.v1','wls.annotation-draft.v2'].includes(a.schema)||a.status!=='draft'||a.canonicalAdmission!==false||a.frame!=='EPSG:4326/lon-lat'||typeof a.assertionId!=='string'||!/^sha256:[a-f0-9]{64}$/.test(a.assertionId)||a.assertionId!==expectedRefs[index])throw Error('pinned-annotation-binding');
  const geometry=a.geometry;
  if(v2){annotationGeometry(geometry);annotationScope(a.view);if(a.coordinateUnits!=='degrees'||a.geometryPolicy!==geometryPolicy||(a.revision===0?a.parentRef!==null:typeof a.parentRef!=='string'||!/^sha256:[a-f0-9]{64}$/.test(a.parentRef)))throw Error('pinned-annotation-binding');}
  else if(!geometry||Object.keys(geometry).sort().join(',')!=='coordinates,type'||geometry.type!=='Point'||!Array.isArray(geometry.coordinates)||geometry.coordinates.length!==2||!geometry.coordinates.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n))||Math.abs(geometry.coordinates[0])>180||Math.abs(geometry.coordinates[1])>90)throw Error('pinned-annotation-geometry');
  if(!Array.isArray(a.evidenceRefs)||a.evidenceRefs.length>32||a.evidenceRefs.some((id:unknown)=>!text(id)||!domainIds.includes(id as string)))throw Error('pinned-annotation-binding');
  ids.add(a.id);
  return {id:a.id,revision:a.revision,ref:a.assertionId,parentRevision:a.parentRevision,
   author:a.author,reason:a.reason,frame:a.frame,geometry:structuredClone(geometry),parentRef:a.parentRef??null,view:a.view??null,longitude:geometry.type==='Point'?geometry.coordinates[0]:null,
   latitude:geometry.type==='Point'?geometry.coordinates[1]:null,evidenceRefs:[...a.evidenceRefs] as string[]};
 });
}

export function renderPinnedAnnotations(host:HTMLElement,value:unknown,domainIds:string[],expectedRefs:string[],select:(id:string)=>void){
 host.replaceChildren();
 const rows=pinnedAnnotationRows(value,domainIds,expectedRefs);
 if(!rows.length){host.textContent='No annotations were saved in this step.';return;}
 for(const row of rows){
  const section=document.createElement('section'),heading=document.createElement('h4');
  heading.textContent='Draft annotation · revision '+row.revision;section.append(heading);
  const reason=document.createElement('p');reason.textContent=row.reason;section.append(reason);
  const detail=document.createElement('pre');detail.textContent=jsonWire({id:row.id,revision:row.revision,
   immutableRef:row.ref,parentRevision:row.parentRevision,author:row.author,frame:row.frame,
   geometry:row.geometry,longitude:row.longitude,latitude:row.latitude,coordinateUnits:'degrees',parentRef:row.parentRef,view:row.view});section.append(detail);
  for(const id of row.evidenceRefs){const b=document.createElement('button');b.textContent='Inspect linked evidence · '+id;b.onclick=()=>select(id);section.append(b);}
  host.append(section);
 }
}
