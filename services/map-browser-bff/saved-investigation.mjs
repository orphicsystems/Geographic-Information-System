/** Private UI notes and immutable read references. Never evidence or authority. */
import {randomUUID} from 'node:crypto';
import {mkdir,open,rename,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {jsonWire} from '../../contracts/json-wire.ts';
import {request as validateRead} from '../../contracts/retrieval/validate.ts';
import {validateEvent} from '../../contracts/map-workbench/state.ts';
import {layerPresentation} from '../../contracts/map-workbench/layer-presentation.ts';
import {savedScientific} from '../../contracts/map-workbench/saved-scientific.ts';
import {savedGraph} from '../../contracts/map-workbench/saved-graph.ts';
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const text=(v,max=256)=>typeof v==='string'&&v.length>0&&Buffer.byteLength(v)<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
export function narrative(value){
 if(!fields(value,['title','note'])||!text(value.title,160)||typeof value.note!=='string'||Buffer.byteLength(value.note)>2048||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value.note))throw Error('saved-narrative-fields');
 return structuredClone(value);
}
export function savedInvestigation(value){
 // v1 remains readable, but its session/receipt history is never restored.
 if(value?.schema==='wls.map-saved-view.v1'){
  if(!fields(value,['schema','state','projectionRef','dataMode','readOnly']))throw Error('saved-view-fields');
  const s=value.state;
  value={schema:'wls.map-saved-view.v2',state:{product:s.product,cutoff:s.cutoff,projectionId:s.projectionId,selectedId:s.selectedId,camera:s.camera},projectionRef:value.projectionRef,dataMode:value.dataMode,readOnly:value.readOnly,narrative:{title:'Saved investigation',note:''},read:null};
 }
 const hasReview=value?.schema==='wls.map-saved-view.v7';
 const hasGraph=hasReview||value?.schema==='wls.map-saved-view.v6';
 const hasScience=hasGraph||value?.schema==='wls.map-saved-view.v5';
 const precise=hasScience||value?.schema==='wls.map-saved-view.v4';
 const hasLayers=precise||value?.schema==='wls.map-saved-view.v3';
 if(!fields(value,['schema','state','projectionRef','dataMode','readOnly','narrative','read',...(hasLayers?['layerPresentation','comparison']:[]),...(hasScience?['scientific']:[]),...(hasGraph?['graph']:[])])||!['wls.map-saved-view.v2','wls.map-saved-view.v3','wls.map-saved-view.v4','wls.map-saved-view.v5','wls.map-saved-view.v6','wls.map-saved-view.v7'].includes(value.schema)||value.readOnly!==true)throw Error('saved-view-fields');
 const s=value.state;
 if(!fields(s,['product','cutoff','projectionId','selectedId','camera'])||!['materials','corridor','procurement'].includes(s.product)||!text(s.projectionId)||s.selectedId!==null&&!text(s.selectedId)||!['recorded','synthetic-main'].includes(value.dataMode)||(value.dataMode==='recorded'?!text(value.projectionRef):value.projectionRef!==null))throw Error('saved-view-scope');
 const event={schema:'wls.map-event.v1',requestId:'saved:validate',session:'saved:inert',generation:0,capability:'view',origin:'restore'};
 validateEvent({...event,schema:precise?'wls.map-time-event.v1':event.schema,action:'set-cutoff',payload:{cutoff:s.cutoff,mode:'system-available-as-of'}});validateEvent({...event,action:'camera',payload:s.camera});
 if(hasLayers){
  layerPresentation(value.layerPresentation);
  const c=value.comparison;
  if(c!==null){
   if(!fields(c,['product','cutoff','projectionId','projectionRef','dataMode'])||c.product!==s.product||c.dataMode!==value.dataMode||!text(c.projectionId)||c.projectionId===s.projectionId||!['recorded','synthetic-main'].includes(c.dataMode)||(c.dataMode==='recorded'?!text(c.projectionRef):c.projectionRef!==null))throw Error('saved-comparison-scope');
   validateEvent({...event,schema:precise?'wls.map-time-event.v1':event.schema,action:'set-cutoff',payload:{cutoff:c.cutoff,mode:'system-available-as-of'}});
  }
 }
 narrative(value.narrative);
 if(hasScience&&value.scientific!==null){
  const science=savedScientific(value.scientific,s.product,s.cutoff);
  if(value.dataMode!=='recorded'||science.scope.projectionRef!==value.projectionRef)throw Error('saved-scientific-scope');
 }
 if(hasGraph&&value.graph!==null){
  const graph=savedGraph(value.graph,s.product,s.cutoff);
  if(value.dataMode!=='recorded'||graph.scope.projectionRef!==value.projectionRef
   ||hasReview!==(graph.schema==='wls.saved-graph-selection.v2'))throw Error('saved-graph-scope');
 }
 if(hasReview&&value.graph===null)throw Error('saved-graph-scope');
 if(value.read!==null){
  const r=value.read;
  if(value.dataMode!=='recorded'||!fields(r,['request','selection','attemptId','semanticSnapshot'])||!text(r.attemptId)||!text(r.semanticSnapshot))throw Error('saved-read-fields');
  validateRead(jsonWire(r.request));const request=r.request;
  if(request.page_request||request.data_mode!=='admitted'||request.requested_scope.action!=='internal-display'||request.requested_scope.product!==s.product||request.temporal_scope.mode!=='system-available-as-of'||request.temporal_scope.system_cutoff!==s.cutoff)throw Error('saved-read-scope');
  if(fields(r.selection,['text'])){if(!text(r.selection.text,4096)||request.intent.type!=='text'||request.intent.text!==r.selection.text)throw Error('saved-read-selection');}
  else if(!fields(r.selection,['recipeId'])||!text(r.selection.recipeId)||request.intent.type!=='typed_plan')throw Error('saved-read-selection');
 }
 if(Buffer.byteLength(jsonWire(value))>16384)throw Error('saved-view-budget');
 return structuredClone(value);
}
export function publicSaved(value){
 const v=structuredClone(value);if(v.read)delete v.read.request;return v;
}
export async function writeSaved(root,value,guard=async()=>{}){
 savedInvestigation(value);await mkdir(root,{recursive:true,mode:0o700});
 const temporary=resolve(root,'saved-view-'+randomUUID()+'.tmp'),destination=resolve(root,'saved-view.json');
 let file;try{file=await open(temporary,'wx',0o600);await file.writeFile(jsonWire(value));await file.sync();await file.close();file=null;await guard();await rename(temporary,destination);const directory=await open(root,'r');try{await directory.sync();}finally{await directory.close();}}
 finally{if(file)await file.close();await unlink(temporary).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}
