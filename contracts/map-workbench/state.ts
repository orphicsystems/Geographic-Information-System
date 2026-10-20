/** Preparation-only semantic boundary. This grants no job, source or native command authority. */
import {digest,type Json} from '../codec.ts';
import {layerPresentation} from './layer-presentation.ts';
import {mapTime} from './time.ts';
import {geometryRevision,type AnnotationParent} from './annotation-revision.ts';
export type State={schema:'wls.map-view.v1';session:string;generation:number;projectionId:string;cutoff:string;selectedId:string|null;selectionOrigin:'native'|'web'|'restore';seen:string[];receipts?:Record<string,string>;lastEvent?:{origin:string;action:string;requestId:string};staleSelection:boolean;camera:{longitude:number;latitude:number;zoom:number};layers:Layer[]};
export type Layer={id:string;revision:string;visible:boolean;opacity:number;order:number;sourceMode:'synthetic-main'|'recorded'|'not-activated';rightsRef:string|null;sourceRefs:string[]};
const exact=(v:unknown,fields:string[]):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!==[...fields].sort().join(','))throw Error('map_contract_fields');return v as Record<string,unknown>;};
const text=(v:unknown):string=>{if(typeof v!=='string'||!v.trim()||v.length>256)throw Error('map_text');return v;};
export function validateEvent(input:unknown){
 const e=exact(input,['schema','requestId','session','generation','capability','origin','action','payload']);
 if(typeof e.schema!=='string'||!['wls.map-event.v1','wls.map-layer-event.v1','wls.map-time-event.v1'].includes(e.schema)||e.capability!=='view'||typeof e.origin!=='string'||!['native','web','restore'].includes(e.origin))throw Error('map_version_or_capability');
 if((e.schema==='wls.map-layer-event.v1')!==(e.action==='layer-presentation'))throw Error('map_profile_action');
 if(e.schema==='wls.map-time-event.v1'&&e.action!=='set-cutoff')throw Error('map_profile_action');
 text(e.requestId);text(e.session);
 if(!Number.isSafeInteger(e.generation)||Number(e.generation)<0)throw Error('map_generation');
 const p=e.payload;
 if(e.action==='select'){const v=exact(p,['domainId','projectionId']);if(v.domainId!==null)text(v.domainId);text(v.projectionId);}
 else if(e.action==='set-cutoff'){const v=exact(p,['cutoff','mode']);mapTime(v.cutoff,e.schema==='wls.map-time-event.v1');if(v.mode!=='system-available-as-of')throw Error('unsupported_time_mode');}
 else if(e.action==='camera'){const v=exact(p,['longitude','latitude','zoom']);for(const x of Object.values(v))if(typeof x!=='number'||!Number.isFinite(x))throw Error('map_numeric');if(Number(v.longitude)<-180||Number(v.longitude)>180||Math.abs(Number(v.latitude))>90||Number(v.zoom)<0||Number(v.zoom)>22)throw Error('camera_bounds');}
 else if(e.action==='layer-presentation'){const v=exact(p,['projectionId','layers']);text(v.projectionId);layerPresentation(v.layers);}
 else throw Error('map_action_not_registered');
 return e;
}
export function reduce(state:State,input:unknown,availableDomainIds:string[]):State{
 const e=validateEvent(input);if(e.session!==state.session)throw Error('stale_session');
 if(state.seen.includes(String(e.requestId))){if(state.receipts?.[String(e.requestId)]!==digest(e as Json))throw Error('idempotency_conflict');return structuredClone(state);}
 if(Number(e.generation)!==state.generation+1)throw Error('stale_generation');
 const s=structuredClone(state);s.seen=[...s.seen,String(e.requestId)].slice(-256);s.generation=Number(e.generation);
 s.receipts=Object.fromEntries(s.seen.map(id=>[id,id===e.requestId?digest(e as Json):state.receipts?.[id]??'unbound-legacy']));
 s.lastEvent={origin:String(e.origin),action:String(e.action),requestId:String(e.requestId)};
 const p=e.payload as Record<string,unknown>;
 if(e.action==='select'){
  if(p.projectionId!==s.projectionId)throw Error('projection_mismatch');
  s.selectedId=p.domainId as string|null;s.staleSelection=s.selectedId!==null&&!availableDomainIds.includes(s.selectedId);s.selectionOrigin=e.origin as State['selectionOrigin'];
 }else if(e.action==='set-cutoff'){s.cutoff=String(p.cutoff);s.staleSelection=s.selectedId!==null;}
 else if(e.action==='layer-presentation'){
  if(p.projectionId!==s.projectionId)throw Error('projection_mismatch');
  const requested=layerPresentation(p.layers);
  if(s.layers.length!==2||new Set(s.layers.map(l=>l.id)).size!==2||s.layers.some(l=>!requested.some(r=>r.id===l.id)))throw Error('layer_registry_unavailable');
  s.layers=s.layers.map(layer=>({...layer,...requested.find(row=>row.id===layer.id)!}));
 }else s.camera=p as State['camera'];
 return s;
}
export function layerIntent(layers:Layer[],id:string,patch:unknown):Layer[]{
 const p=exact(patch,['visible','opacity','order']);if(typeof p.visible!=='boolean'||typeof p.opacity!=='number'||!Number.isFinite(p.opacity)||p.opacity<0||p.opacity>1||!Number.isSafeInteger(p.order)||Number(p.order)<0)throw Error('layer_intent');
 if(!layers.some(l=>l.id===id))throw Error('unknown_layer');
 return layers.map(l=>l.id===id?{...l,visible:p.visible as boolean,opacity:p.opacity as number,order:p.order as number}:structuredClone(l));
}
export function annotationRevision(previous:AnnotationParent|null,draft:unknown){
 if((draft as any)?.schema==='wls.annotation-edit.v2')return geometryRevision(previous,draft);
 if(previous?.schema==='wls.annotation-draft.v2')throw Error('annotation_profile_downgrade');
 const d=exact(draft,['id','parentRevision','author','reason','geometry','frame','evidenceRefs','status']);text(d.id);text(d.author);text(d.reason);
 if(d.frame!=='EPSG:4326/lon-lat'||d.status!=='draft')throw Error('annotation_draft_only');
 if(previous&&(d.id!==previous.id||d.parentRevision!==previous.revision))throw Error('annotation_revision_conflict');
 if(!previous&&d.parentRevision!==null)throw Error('annotation_parent');
 const geometry=exact(d.geometry,['type','coordinates']);if(geometry.type!=='Point'||!Array.isArray(geometry.coordinates)||geometry.coordinates.length!==2)throw Error('bounded_point_annotation');
 const [lon,lat]=geometry.coordinates;if(typeof lon!=='number'||typeof lat!=='number'||!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)throw Error('annotation_coordinates');
 if(!Array.isArray(d.evidenceRefs)||d.evidenceRefs.length>32)throw Error('annotation_evidence_limit');d.evidenceRefs.forEach(text);
 const result={...structuredClone(d),schema:'wls.annotation-draft.v1',revision:(previous?.revision??-1)+1,canonicalAdmission:false};
 return {...result,assertionId:digest(result as Json)};
}
export function assetFrame(horizontal:string,vertical:string|null,unit:string,targetVertical:string|null){
 if(horizontal!=='EPSG:4326/lon-lat'||unit!=='m'||vertical===null||targetVertical===null||vertical!==targetVertical)throw Error('unsupported_spatial_transform');
 return {horizontal,vertical,unit,transformation:'identity-only; source coordinates preserved'};
}
