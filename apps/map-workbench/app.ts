import {ResultsPanel} from './results-panel.ts';
import {DomainGraphPanel} from './domain-graph.ts';
import {ProductCharts} from './product-charts.ts';
import * as maplibregl from 'maplibre-gl';
import {localLayerControl,type LayerPatch} from './layer-control.ts';
import {SwipeControl} from 'maplibre-gl-swipe';
import {TimeSliderControl} from 'maplibre-gl-time-slider';
import {AnnotationPanel} from './annotation-panel.ts';
import {ExecutionPanel} from './execution-panel.ts';
import {ScientificPanel} from './scientific-panel.ts';
import {RetainedSourcePanel} from './retained-source-panel.ts';
import {retainedSourceBytes} from './retained-source-bytes.ts';
import {TimeNavigation,timeWindow,availableTimes} from './time-navigation.ts';
import './style.css';
import {jsonWire} from '../../contracts/json-wire.ts';
import {findingRows} from './findings.ts';
import {renderInvestigation,compareProjections} from './investigation.ts';
import {readDetails,renderReadDetails} from './retrieval-details.ts';
import {MapLifecycle} from './lifecycle.ts';
import {pinnedAnnotationRows,renderPinnedAnnotations} from './pinned-annotations.ts';
import {defaultLayerPresentation,presentationOf} from '../../contracts/map-workbench/layer-presentation.ts';
import {recordLabel} from '../../contracts/map-workbench/results.ts';
import {semanticMatch,semanticView} from '../../contracts/map-workbench/semantic-filter.ts';
maplibregl.setWorkerUrl('/map-worker.js');
const el=(id:string)=>document.getElementById(id)!;
let sessionToken='',state:any,projection:any,previous:any,map:maplibregl.Map|undefined,swipe:SwipeControl|undefined,timeline:TimeSliderControl|undefined,requestGeneration=0,findingsContext:any=null,eventTail:Promise<unknown>=Promise.resolve(),applyingCamera=false;
let mapLifecycle:MapLifecycle|undefined,poll:ReturnType<typeof setInterval>|undefined,pollBusy=false;
let refreshMapLayers:(()=>void)|undefined,layerTimer:ReturnType<typeof setTimeout>|undefined,layersControl:any;
let pendingLayers:{binding:any;changes:Array<{id:string;patch:LayerPatch}>}|null=null;
let annotationPanel:AnnotationPanel|undefined;
let executionPanel:ExecutionPanel|undefined;
let scientificPanel:ScientificPanel|undefined;
let productCharts:ProductCharts|undefined;
let resultsPanel:ResultsPanel|undefined;
let domainGraphPanel:DomainGraphPanel|undefined;
let retainedSourcePanel:RetainedSourcePanel|undefined;
const appController=new AbortController();
let accessGeneration=0,viewRestores=0;
let timeNavigation:TimeNavigation|undefined,projectionController:AbortController|undefined;
function stopTime(){timeNavigation?.cancel();projectionController?.abort();}
function clearTime(){stopTime();timeNavigation?.dispose();timeNavigation=undefined;mapLifecycle?.removeControl('time');timeline=undefined;syncTime();}
function ensureTime(){
 // Controls need an authorized committed view, not an idle GeoJSON worker.
 // A data refresh can temporarily make isStyleLoaded false after syncMap.
 if(timeNavigation||!projection||!map||!mapLifecycle)return;
 const {start,end}=timeWindow(projection.cutoff);
 timeline=new TimeSliderControl({startDate:start,endDate:end,initialDate:end,granularity:'hour',granularities:['hour'],dateFormat:'YYYY-MM-DD HH:mm:ss',autoPlay:false,loop:false,speed:1000,sources:[],className:'wls-availability-timeline'});
 timeline!.addSource=()=>{throw Error('Source discovery requires a qualified retained projection.');};
 timeline.loadDates=async()=>{throw Error('Remote date discovery is unavailable.');};
 timeNavigation=new TimeNavigation(timeline,cutoff=>{(el('cutoff') as HTMLInputElement).value=cutoff;void load(true);},()=>{requestGeneration++;executionPanel?.invalidate();scientificPanel?.invalidate();productCharts?.invalidate();domainGraphPanel?.invalidate();retainedSourcePanel?.invalidate();projectionController?.abort();});mapLifecycle.control('time',timeline);
}
function syncTime(reanchor=true){
 const retained=(el('time-mode') as HTMLSelectElement).value==='current-retained';
 el('committed-cutoff').textContent=!projection?'No committed availability view.':retained?'Current retained cutoff: '+projection.cutoff+'. This is not a world-effective time and does not change the cutoff.':'Displayed availability cutoff: '+projection.cutoff;
 const select=el('available-times') as HTMLSelectElement;select.replaceChildren();
 const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose an exact available record time';select.append(placeholder);select.disabled=!projection||retained;
 (el('cutoff') as HTMLInputElement).disabled=retained;
 if(!projection){timeNavigation?.cancel();el('time-coverage').textContent='No source times are exposed without an available view.';return;}
 const {times,unsupported}=availableTimes(projection.rows,projection.cutoff);
 for(const time of times){const option=document.createElement('option');option.value=time;option.textContent=time;select.append(option);}
 el('time-coverage').textContent=retained?'Current retained mode keeps this committed cutoff. Historical navigation is paused.':'Times belong to the displayed records only; missing revisions remain unknown.'+(unsupported?' '+unsupported+' source times cannot be navigated at this supported precision.':'');
 ensureTime();timeNavigation?.setMode(retained?'current-retained':'system-available-as-of');timeNavigation?.commit(projection.cutoff,reanchor);
}
// Access loss owns the status until a fresh authorized projection is committed.
// Late local callbacks cannot restore counts or claim the old view remains visible.
const status=(text:string)=>el('status').textContent=!projection&&accessGeneration>0
 ?'Access unavailable; load an authorized view to continue.':text;
function accessFailure(code:string){
 if(!['access-revoked','session-expired-or-absent','asset-session-unavailable'].includes(code))return;
 scientificPanel?.invalidate('Scientific inspection is unavailable after access loss.');productCharts?.invalidate('Analysis is unavailable after access loss.');domainGraphPanel?.invalidate('Graph is unavailable after access loss.');
 accessGeneration++;requestGeneration++;projection=null;previous=null;findingsContext=null;status('');executionPanel?.invalidate('Execution inspection is unavailable after access loss.');retainedSourcePanel?.invalidate('Retained source inspection is unavailable after access loss.');annotationPanel?.sync();clearTime();discardLayerIntent();retrievalEnabled=false;(el('investigation-title') as HTMLInputElement).value='Saved investigation';(el('investigation-note') as HTMLTextAreaElement).value='';void loadReadRecipes(requestGeneration,null);(el('retrieve') as HTMLButtonElement).disabled=true;clearEvidencePage();renderRows();if(state)state={...state,layers:[],selectedId:null,projectionId:'unavailable'};el('mode').textContent='ACCESS UNAVAILABLE';el('coverage').textContent='Current permission is unavailable.';for(const id of ['clocks','support','lineage','comparison','findings','retrieval-result','retrieval-details','read-status','analysis','narrative-steps','pinned-annotations'])el(id).replaceChildren();el('selection').textContent='Access unavailable; retained evidence removed from this view.';syncMap();if(map?.isStyleLoaded()){(map.getSource('records') as maplibregl.GeoJSONSource)?.setData(features([]));(map.getSource('previous') as maplibregl.GeoJSONSource)?.setData(features([]));}
}
async function api(path:string,body?:unknown,timeout=4000,signal?:AbortSignal){
 const access=accessGeneration;
 const response=await fetch(path,{method:body?'POST':'GET',headers:{'x-wls-session':sessionToken,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:jsonWire(body)}:{}),signal:AbortSignal.any([AbortSignal.timeout(timeout),appController.signal,...(signal?[signal]:[])])});
 if(response.status===403)accessFailure('access-revoked');
 const value=await response.json();if(response.status!==403)accessFailure(value.code);if(!response.ok)throw Error(value.code??'request-unavailable');if(access!==accessGeneration)throw Error('stale-access-generation');return value;
}
function enqueue<T>(operation:()=>Promise<T>){const work=eventTail.then(operation);eventTail=work.catch(()=>{});return work;}
async function eventNow(action:string,payload:unknown,current=()=>true){
 if(!current())return null;
 const response=await api('/api/event',{schema:action==='layer-presentation'?'wls.map-layer-event.v1':action==='set-cutoff'?'wls.map-time-event.v1':'wls.map-event.v1',requestId:crypto.randomUUID(),session:state.session,generation:state.generation+1,capability:'view',origin:'web',action,payload});
 if(!current())return null;
 state=response.state;return state;
}
function event(action:string,payload:unknown){
 const binding=projection,access=accessGeneration,generation=requestGeneration;
 return enqueue(()=>eventNow(action,payload,()=>!appController.signal.aborted&&!!binding
  &&projection===binding&&access===accessGeneration&&generation===requestGeneration));
}
function inspect(id:string|null){
 resultsPanel?.syncSelection();renderFindings(id);
 const row=projection?.rows.find((r:any)=>r.id===id);if(!row){for(const key of ['clocks','support','lineage'])el(key).replaceChildren();el('selection').textContent=state?.staleSelection?'Selected record is unavailable at this cutoff.':'Select a record.';return;}
 el('selection').textContent=row.summary;
 el('clocks').replaceChildren();for(const [key,clock]of Object.entries(row.assertion.clocks) as any){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=clock.value??'Unknown';el('clocks').append(dt,dd);}
 el('support').replaceChildren();for(const s of row.assertion.support){const p=document.createElement('pre');p.className='support';p.textContent=s.exactText;el('support').append(p);const digest=document.createElement('small');digest.textContent=s.artifactDigest??s.digest;el('support').append(digest);}
 el('lineage').textContent=JSON.stringify({domainId:row.id,projectionId:projection.id,admissionRef:row.admissionRef??null,executionRef:projection.executionRef??null,cutoff:projection.cutoff,inputCutoff:projection.inputCutoff??null,limits:row.limitations??projection.limitations??['Synthetic fixture; no physical claim.']},null,2);
 for(const tr of el('rows').children)tr.setAttribute('aria-selected',String((tr as HTMLElement).dataset.id===id));
}
function renderFindings(id:string|null){
 productCharts?.syncSelection();
 const host=el('findings');host.replaceChildren();const row=projection?.rows.find((r:any)=>r.id===id);
 if(!findingsContext||!projection?.admissionRef||!row){host.textContent='No retained findings are bound to this selection. All unperformed checks remain unknown.';return;}
 try{const rows=findingRows(findingsContext,{product:state.product,projectionRef:projection.admissionRef,cutoff:projection.cutoff},row.admissionRef??row.id);
  if(!rows.length){host.textContent='No retained finding covers this record lineage. Checks remain unknown.';return;}
  for(const r of rows){const p=document.createElement('p');p.textContent=r.dimension+': '+r.outcome;p.className='finding-'+r.outcome;const detail=document.createElement('small');detail.textContent=r.basis+' · Verifier '+r.verifierId+' · '+r.verificationRef+' · Targets '+r.targets.join(', ');host.append(p,detail);}
 }catch{host.textContent='Findings binding failed; no check is implied.';}
}
async function loadFindings(generation:number){
 if(!findingsEnabled||!projection?.admissionRef){findingsContext=null;renderFindings(state?.selectedId);return;}
 const binding=projection;
 try{const value=await api('/api/findings');if(generation!==requestGeneration||projection!==binding)return;findingsContext=value;renderFindings(state.selectedId);}
 catch{if(generation!==requestGeneration||projection!==binding)return;findingsContext=null;renderFindings(state?.selectedId);}
}
function syncCamera(){if(!map||!state?.camera)return;const c=state.camera;applyingCamera=true;try{map.jumpTo({center:[c.longitude,c.latitude],zoom:c.zoom});}finally{applyingCamera=false;}}
async function select(id:string){try{if(await event('select',{domainId:id,projectionId:projection.id}))inspect(id);}catch(e){status(String(e));}}
function renderRows(){
 renderInvestigation(el('product-context'),projection,id=>void select(id));
 if(!projection)el('analysis').replaceChildren();
 resultsPanel?.render();
}
function features(rows:any[],cutoff?:string){
 const query=(el('search') as HTMLInputElement).value;
 const shown=cutoff&&state?.product?rows.filter(r=>semanticMatch(r,semanticView({product:state.product,cutoff,query,evidenceTags:null}),recordLabel)):rows;
 return {type:'FeatureCollection' as const,features:shown.filter(r=>typeof r.longitude==='number'&&typeof r.latitude==='number').map(r=>({type:'Feature' as const,properties:{domainId:r.id},geometry:{type:'Point' as const,coordinates:[r.longitude,r.latitude]}}))};
}
function syncMap(){
 annotationPanel?.sync();
 if(!map?.isStyleLoaded())return;
 refreshMapLayers?.();
 layersControl?.refreshBoundState?.();
}
function discardLayerIntent(){if(layerTimer)clearTimeout(layerTimer);layerTimer=undefined;pendingLayers=null;}
async function flushLayerIntent(){
 if(layerTimer)clearTimeout(layerTimer);layerTimer=undefined;
 const pending=pendingLayers;pendingLayers=null;if(!pending)return;
 if(!projection||pending.binding!==projection)throw Error('Layer change belongs to an earlier view.');
 const layers=presentationOf(state.layers);
 for(const {id,patch} of pending.changes){const row=layers.find(r=>r.id===id);if(!row)throw Error('Layer unavailable');
  if(patch.visible!==undefined)row.visible=patch.visible;if(patch.opacity!==undefined)row.opacity=patch.opacity;
  if(patch.direction!==undefined){const other=layers.find(r=>r.order===row.order+patch.direction!);if(other)[row.order,other.order]=[other.order,row.order];}
 }
 await eventNow('layer-presentation',{projectionId:projection.id,layers});syncMap();status('Layer presentation saved for this view.');
}
function requestLayerIntent(id:string,patch:LayerPatch){
 if(!projection)return;
 if(!pendingLayers||pendingLayers.binding!==projection)pendingLayers={binding:projection,changes:[]};
 // Keep a bounded latest intent for each property during slider input.
 if(patch.direction===undefined){pendingLayers.changes=pendingLayers.changes.filter(c=>c.id!==id||c.patch.direction!==undefined||('visible'in c.patch)!==('visible'in patch));}
 if(pendingLayers.changes.length>=16){status('Layer input is busy; wait for the current change.');return;}
 pendingLayers.changes.push({id,patch});if(layerTimer)clearTimeout(layerTimer);
 layerTimer=setTimeout(()=>void enqueue(flushLayerIntent).catch(e=>{syncMap();status('Layer presentation unavailable · '+String(e));}),100);
}
function describeLayer(id:string){
 const layer=state?.layers?.find((row:any)=>row.id===id);if(!layer)return null;
 const binding=id==='records'?projection:previous;
 return {order:layer.order,available:!!binding&&layer.sourceMode!=='not-activated',text:[
  'Layer: '+(id==='records'?'Current evidence':'Pinned comparison evidence'),
  'Source mode: '+layer.sourceMode,'Cutoff: '+(binding?.cutoff??'Unavailable'),
  'Projection: '+layer.revision,
  'Rights: '+(layer.rightsRef??'No reusable rights grant; current session access is checked by the host.'),
  'Source artifacts: '+(layer.sourceRefs.join(', ')||'No source artifact references supplied.')].join('\n')};
}
function clearPinnedAnnotations(){el('pinned-annotations').textContent='Open a saved step to inspect its pinned annotation revisions.';}
async function load(fromTimeline=false){
 if(!fromTimeline)timeNavigation?.cancel();
 projectionController?.abort();const controller=new AbortController();projectionController=controller;
 const generation=++requestGeneration;executionPanel?.invalidate();scientificPanel?.invalidate();productCharts?.invalidate();domainGraphPanel?.invalidate();retainedSourcePanel?.invalidate();
 try{status('Loading requested revision; the previous view remains visible.');
  const product=(el('product') as HTMLSelectElement).value,cutoff=(el('cutoff') as HTMLInputElement).value;
  await enqueue(async()=>{
  if(generation!==requestGeneration||controller.signal.aborted)return;
  await flushLayerIntent();
  state=(await api('/api/state')).state;
  if(generation!==requestGeneration||controller.signal.aborted)return;
  await eventNow('set-cutoff',{cutoff,mode:'system-available-as-of'});
  if(generation!==requestGeneration||controller.signal.aborted)return;
  const value=await api('/api/projection?'+new URLSearchParams({product,cutoff,limit:'100'}),undefined,4000,controller.signal);if(generation!==requestGeneration)return;
  if(value.projection.nextCursor)throw Error('Projection exceeds this workbench page; use a narrower retained view.');
  previous=value.comparisonProjection??null;projection=value.projection;state=value.state;findingsContext=null;(el('investigation-title') as HTMLInputElement).value='Saved investigation';(el('investigation-note') as HTMLTextAreaElement).value='';
  el('retrieval-result').replaceChildren();el('retrieval-details').replaceChildren();clearEvidencePage();void loadReadRecipes(generation,projection);
  el('mode').textContent=projection.dataMode==='recorded'?'RECORDED · DOCUMENT ADMISSION · PARTIAL COVERAGE':'SYNTHETIC · NO CANONICAL ADMISSION';
  el('coverage').textContent=projection.coverage?.reason??'Synthetic fixture coverage; no operational completeness claim.';
  clearPinnedAnnotations();renderRows();inspect(state.selectedId);syncMap();syncTime(!fromTimeline);void loadFindings(generation);status(projection.rows.length+' records · '+projection.cutoff);
  void loadAnalysis(generation,projection);
  void loadInvestigation(generation);
  });
 }catch(e){if(generation!==requestGeneration||controller.signal.aborted)return;timeNavigation?.cancel();status('View unavailable · '+String(e)+' · previous revision retained.');}
 finally{if(projectionController===controller)projectionController=undefined;}
}
async function loadInvestigation(generation:number){
 const node=el('investigation');
 try{
  const view=await api('/api/investigation',undefined,4000);
  if(generation!==requestGeneration)return;
  const line=(name:string)=>`${name} ${view.products[name].status}`;
  node.textContent=`Investigation ${view.coverage} · ${line('materials')} · ${line('corridor')} · ${line('procurement')} · release ${view.release}`;
 }catch(error){if(generation===requestGeneration)node.textContent='Investigation desk unavailable · '+String(error);}
}
async function loadAnalysis(generation:number,binding:any,savedScientific?:import('../../contracts/map-workbench/saved-scientific.ts').SavedScientific,savedGraph?:import('../../contracts/map-workbench/saved-graph.ts').SavedGraph){
 if(generation!==requestGeneration||projection!==binding)return;
 void executionPanel?.refresh();void scientificPanel?.refresh(savedScientific);void retainedSourcePanel?.refresh();
 void productCharts?.refresh();void domainGraphPanel?.refresh(savedGraph);
}
function startMap(){
 try{
  map=new maplibregl.Map({container:'map',center:[state.camera.longitude,state.camera.latitude],zoom:state.camera.zoom,style:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e0ebec'}}]},attributionControl:false});
  mapLifecycle=new MapLifecycle(map,status);
  refreshMapLayers=mapLifecycle.localPointLayers(name=>features(name==='records'?projection?.rows??[]:previous?.rows??[],name==='records'?projection?.cutoff:previous?.cutoff),()=>state.layers?.length?presentationOf(state.layers):defaultLayerPresentation());
  mapLifecycle.listen('moveend',()=>{
   if(applyingCamera||!map||!projection)return;
   const c=map.getCenter(),camera={longitude:((c.lng+180)%360+360)%360-180,latitude:c.lat,zoom:map.getZoom()};
   // Layout/source updates can emit moveend without any camera movement.
   if(Object.entries(camera).every(([key,value])=>state.camera[key]===value))return;
   void event('camera',camera).catch(e=>{if(projection)status('Camera synchronization unavailable · '+String(e));});
  });
  mapLifecycle.listen('error',()=>status('Map unavailable; use the results table and exact evidence inspector.'));
  mapLifecycle.listen('load',()=>{
   layersControl=localLayerControl(status,{intent:requestLayerIntent,describe:describeLayer});mapLifecycle!.control('layers',layersControl,'top-right');
   syncTime();
   mapLifecycle!.listen('click',e=>{const id=e.features?.[0]?.properties?.domainId;if(typeof id==='string')void select(id);},'records');syncMap();
  });
 }catch(e){status('Map unavailable · structured results remain available.');}
}
el('refresh').onclick=()=>void load();el('search').oninput=()=>{resultsPanel?.resetWindow();renderRows();refreshMapLayers?.();domainGraphPanel?.syncFilter();productCharts?.syncFilter();scientificPanel?.syncFilter();executionPanel?.syncFilter();};
el('cutoff').oninput=()=>{requestGeneration++;executionPanel?.invalidate();scientificPanel?.invalidate();productCharts?.invalidate();domainGraphPanel?.invalidate();retainedSourcePanel?.invalidate('Cutoff changed; load the requested revision to inspect its sources.');stopTime();};
el('product').onchange=()=>{requestGeneration++;executionPanel?.invalidate();scientificPanel?.invalidate();productCharts?.invalidate();domainGraphPanel?.invalidate();retainedSourcePanel?.invalidate();stopTime();status('Product selection changed; load the requested revision.');};
el('available-times').onchange=()=>{const value=(el('available-times') as HTMLSelectElement).value;if(value){(el('cutoff') as HTMLInputElement).value=value;void load();}};
el('time-mode').onchange=()=>{timeNavigation?.setMode((el('time-mode') as HTMLSelectElement).value as 'system-available-as-of'|'current-retained');syncTime(false);};
let readAttempt:{binding:string,text:string,id:string}|null=null,completedReadId:string|null=null;
let readRecipes:any[]=[],retrievalEnabled=false,findingsEnabled=false;
async function loadReadRecipes(generation:number,binding:any){
 const select=el('read-recipe') as HTMLSelectElement;select.replaceChildren();const text=document.createElement('option');text.value='';text.textContent='Text search';select.append(text);readRecipes=[];(el('evidence-query') as HTMLInputElement).disabled=!retrievalEnabled;el('recipe-scope').textContent='Host request templates are not permission or evidence. Every read resolves its exact Ledger arguments.';
 if(!retrievalEnabled||!binding?.admissionRef)return;
 try{const value=await api('/api/read-recipes');if(generation!==requestGeneration||projection!==binding)return;if(value.schema!=='wls.read-recipe-view.v1'||!Array.isArray(value.recipes)||value.recipes.length>16)throw Error('recipe-view');readRecipes=value.recipes;for(const r of readRecipes){const option=document.createElement('option');option.value=r.id;option.textContent=r.label;select.append(option);}}
 catch{if(generation===requestGeneration&&projection===binding)el('recipe-scope').textContent='Host read templates unavailable; text search remains a separate explicit read.';}
}
let nextEvidenceToken:string|null=null,evidenceGeneration=0;
function clearEvidencePage(){completedReadId=null;nextEvidenceToken=null;evidenceGeneration++;(el('retrieval-next') as HTMLButtonElement).disabled=true;}
async function searchEvidence(continuationToken?:string){
 const binding=projection,generation=requestGeneration,text=(el('evidence-query') as HTMLInputElement).value,recipeId=(el('read-recipe') as HTMLSelectElement).value;
 if(!binding?.admissionRef||!recipeId&&!text.trim())return;
 const selection=recipeId?{recipeId}:{text},key=JSON.stringify(selection);
 if(!readAttempt||readAttempt.binding!==binding.id||readAttempt.text!==key)readAttempt={binding:binding.id,text:key,id:'web-read:'+crypto.randomUUID()};
 clearEvidencePage();const evidenceAttempt=evidenceGeneration;
 try{el('retrieval-details').replaceChildren();el('read-status').textContent='Reading the pinned eligible scope…';el('retrieval-result').textContent='Reading the pinned eligible scope…';const result=await api('/api/retrieval',{requestId:readAttempt.id,...selection,...(continuationToken?{continuationToken}:{})},12000);
  if(generation!==requestGeneration||projection!==binding||evidenceAttempt!==evidenceGeneration)return;
  await showRead(result,binding,generation,evidenceAttempt,recipeId?readRecipes.find(r=>r.id===recipeId)?.label??recipeId:text);
 }catch{if(generation===requestGeneration&&projection===binding&&evidenceAttempt===evidenceGeneration){el('retrieval-details').replaceChildren();el('read-status').textContent='Pinned retrieval unavailable. No replacement scope or analytical execution was requested.';el('retrieval-result').textContent='Pinned retrieval unavailable.';}}
}
async function showRead(result:any,binding:any,generation:number,evidenceAttempt:number,label:string){
 const reference=result.outputs?.[0]?.ref;let candidates:any=null;if(reference)candidates=await api('/api/retrieval-artifact?'+new URLSearchParams({ref:reference}));
  let mapping:any=null,sidecar:any=null;if(result.evidence_packet_adapter){mapping=await api('/api/retrieval-artifact?'+new URLSearchParams({ref:result.evidence_packet_adapter.mapping_manifest_ref}));sidecar=await api('/api/retrieval-artifact?'+new URLSearchParams({ref:result.evidence_packet_adapter.retrieval_sidecar_ref}));}
  if(generation!==requestGeneration||projection!==binding||evidenceAttempt!==evidenceGeneration)return;
  const detail=readDetails(result,candidates,mapping,sidecar);renderReadDetails(el('retrieval-details'),detail);
  el('read-status').textContent='Operation: '+result.operation_status+' · answer: '+result.answer_disposition+' · coverage: '+result.coverage.state+' · cutoff: '+binding.cutoff;
  el('retrieval-result').textContent=JSON.stringify({query:label,cutoff:binding.cutoff,status:result.operation_status,answer:result.answer_disposition,coverage:result.coverage,semanticSnapshot:result.semantic_snapshot_ref,attempt:result.attempt_id,page:result.page,candidates:detail.records.map((r:any)=>({id:r.id,revision:r.revision,...(r.disposition?{included:r.included,disposition:r.disposition}:{})})),packetDigest:detail.packet,limitations:result.limitations},null,2);
  completedReadId=result.outputs?.length?result.request_id:null;nextEvidenceToken=result.page?.next_token??null;(el('retrieval-next') as HTMLButtonElement).disabled=!nextEvidenceToken;
}
el('retrieve').onclick=()=>void searchEvidence();
el('retrieval-next').onclick=()=>{if(nextEvidenceToken)void searchEvidence(nextEvidenceToken);};
function changedRead(){clearEvidencePage();(el('investigation-title') as HTMLInputElement).value='Saved investigation';(el('investigation-note') as HTMLTextAreaElement).value='';el('retrieval-result').replaceChildren();el('retrieval-details').replaceChildren();el('read-status').textContent='Read selection changed; run the selected read explicitly.';}
el('evidence-query').oninput=changedRead;
el('read-recipe').onchange=()=>{changedRead();const r=readRecipes.find(r=>r.id===(el('read-recipe') as HTMLSelectElement).value);(el('evidence-query') as HTMLInputElement).disabled=!!r||!retrievalEnabled;el('recipe-scope').textContent=r?'Read plan: '+r.stages.join(' → ')+'. Ledger checks the server-side argument references on this explicit read. No preparation or replay.':'Text search over this pinned product and cutoff.';};
el('save').onclick=()=>{timeNavigation?.flush();timeNavigation?.cancel();void enqueue(async()=>{try{
 await flushLayerIntent();
 if(!projection)throw Error('No pinned investigation');
 await api('/api/saved-view',{projectionId:projection.id,narrative:{title:(el('investigation-title') as HTMLInputElement).value,note:(el('investigation-note') as HTMLTextAreaElement).value},readRequestId:completedReadId,scientificRef:scientificPanel?.savedReference()??null,...(domainGraphPanel?.savedIntent()??{graphRef:null,graphReviewAt:null})},12000);status('Saved pinned investigation, private note and retained read references.');
}catch(e){status(String(e));}});};
async function restoreView(path='/api/saved-view/restore',payload:unknown={},annotationRefs:string[]=[]){stopTime();const generation=++requestGeneration;executionPanel?.invalidate();scientificPanel?.invalidate();productCharts?.invalidate();domainGraphPanel?.invalidate();retainedSourcePanel?.invalidate();viewRestores++;return enqueue(async()=>{try{
 if(generation!==requestGeneration)return;
 await flushLayerIntent();
 status('Opening the pinned investigation; the previous view remains visible.');
 const value=await api(path,payload,12000);if(generation!==requestGeneration)return;
 if(value.annotations)pinnedAnnotationRows(value.annotations,value.projection.rows.map((r:any)=>r.id),annotationRefs);
 previous=value.comparisonProjection??null;projection=value.projection;state=value.state;findingsContext=null;clearEvidencePage();
 (el('cutoff') as HTMLInputElement).value=state.cutoff;(el('product') as HTMLSelectElement).value=state.product;
 (el('investigation-title') as HTMLInputElement).value=value.saved.narrative.title;(el('investigation-note') as HTMLTextAreaElement).value=value.saved.narrative.note;
 el('retrieval-result').replaceChildren();el('retrieval-details').replaceChildren();
 el('mode').textContent=projection.dataMode==='recorded'?'RECORDED · DOCUMENT ADMISSION · PARTIAL COVERAGE':'SYNTHETIC · NO CANONICAL ADMISSION';el('coverage').textContent=projection.coverage?.reason??'Synthetic fixture coverage; no operational completeness claim.';
 if(value.annotations)renderPinnedAnnotations(el('pinned-annotations'),value.annotations,projection.rows.map((r:any)=>r.id),annotationRefs,id=>void select(id));else clearPinnedAnnotations();
 renderRows();inspect(state.selectedId);syncMap();syncCamera();syncTime();await loadReadRecipes(generation,projection);void loadFindings(generation);void loadInvestigation(generation);void loadAnalysis(generation,projection,value.saved.scientific??undefined,value.saved.graph??undefined);
 if(value.result&&value.saved.read){const selection=value.saved.read.selection;readAttempt={binding:projection.id,text:JSON.stringify(selection),id:value.result.request_id};
  (el('evidence-query') as HTMLInputElement).value=selection.text??'';
  if(selection.recipeId){const select=el('read-recipe') as HTMLSelectElement;if(!readRecipes.some(r=>r.id===selection.recipeId)){const option=document.createElement('option');option.value=selection.recipeId;option.textContent='Retained template (not currently configured)';select.append(option);}select.value=selection.recipeId;(el('evidence-query') as HTMLInputElement).disabled=true;}
  await showRead(value.result,projection,generation,evidenceGeneration,selection.recipeId??selection.text);
 }else {readAttempt=null;el('read-status').textContent='No retained read was saved.';}
 status('Restored the pinned investigation. Retained reads reopened without ranking or analytical replay.');
}catch(e){status('Saved investigation unavailable · '+String(e));}finally{viewRestores--;}});}
el('restore').onclick=()=>void restoreView();
let narrativeState:any=null;
function renderNarrative(value:any){
 narrativeState=value;const host=el('narrative-steps');host.replaceChildren();
 el('narrative-status').textContent=value.ref?'Revision '+value.revision+' · '+value.steps.length+' steps':'No saved steps.';
 (el('narrative-previous') as HTMLButtonElement).disabled=!value.parentRef;
 if(value.title)(el('narrative-title') as HTMLInputElement).value=value.title;
 for(const step of value.steps){
  const item=document.createElement('li');
  if(step.status!=='available'){item.textContent='Step '+(step.index+1)+' unavailable: '+step.reason;host.append(item);continue;}
  const title=document.createElement('p');title.textContent=step.saved.narrative.title+' · '+step.saved.state.product+' · '+step.saved.state.cutoff;item.append(title);
  const note=document.createElement('p');note.textContent=step.saved.narrative.note;item.append(note);
  const button=(label:string,run:()=>void,disabled=false)=>{const b=document.createElement('button');b.textContent=label;b.onclick=run;b.disabled=disabled;item.append(b);};
  const revision=value.ref;
  button('Open step '+(step.index+1),()=>void restoreView('/api/narrative/restore',{ref:revision,index:step.index},step.annotationRefs));
  button('Update step '+(step.index+1)+' from current view',()=>void saveNarrativeStep('replace',step.index,revision));
  button('Move step '+(step.index+1)+' up',()=>void changeNarrative({action:'move',index:step.index,direction:-1},revision),step.index===0);
  button('Move step '+(step.index+1)+' down',()=>void changeNarrative({action:'move',index:step.index,direction:1},revision),step.index===value.steps.length-1);
  button('Remove step '+(step.index+1),()=>void changeNarrative({action:'remove',index:step.index},revision),value.steps.length===1);
  host.append(item);
 }
}
async function loadNarrative(ref?:string){try{renderNarrative(await api('/api/narrative'+(ref?'?'+new URLSearchParams({ref}):''),undefined,12000));}catch(e){el('narrative-steps').replaceChildren();el('narrative-status').textContent='Saved steps unavailable · '+String(e);}}
async function changeNarrative(mutation:any,parentRef=narrativeState?.ref??null){return enqueue(async()=>{try{renderNarrative(await api('/api/narrative',{...mutation,parentRef},12000));}catch(e){el('narrative-status').textContent='Revision unchanged or needs reloading · '+String(e);}});}
el('narrative-refresh').onclick=()=>void enqueue(()=>loadNarrative());
el('narrative-previous').onclick=()=>{if(narrativeState?.parentRef)void enqueue(()=>loadNarrative(narrativeState.parentRef));};
async function saveNarrativeStep(action:'append'|'replace',index?:number,parentRef=narrativeState?.ref??null){timeNavigation?.flush();timeNavigation?.cancel();return enqueue(async()=>{try{
 await flushLayerIntent();
 if(!projection)throw Error('Select an available investigation first');
 await api('/api/saved-view',{projectionId:projection.id,narrative:{title:(el('investigation-title') as HTMLInputElement).value,note:(el('investigation-note') as HTMLTextAreaElement).value},readRequestId:completedReadId,scientificRef:scientificPanel?.savedReference()??null,...(domainGraphPanel?.savedIntent()??{graphRef:null,graphReviewAt:null})},12000);
 renderNarrative(await api('/api/narrative',action==='append'?{action,parentRef,title:(el('narrative-title') as HTMLInputElement).value}:{action,parentRef,index},12000));
}catch(e){el('narrative-status').textContent='Step could not be saved · '+String(e);}});}
el('narrative-append').onclick=()=>void saveNarrativeStep('append');
el('compare').onclick=()=>{if(!previous){status('Load another revision before comparison.');return;}try{el('comparison').textContent=JSON.stringify(compareProjections(previous,projection),null,2);if(map){if(swipe){mapLifecycle?.removeControl('comparison');swipe=undefined;}else{swipe=new SwipeControl({leftLayers:['previous'],rightLayers:['records'],showPanel:false,basemapLayerIds:['background']});mapLifecycle?.control('comparison',swipe);}}}catch(e){status(String(e));}};
executionPanel=new ExecutionPanel(()=>({projection,product:state?.product,generation:requestGeneration,access:accessGeneration,query:(el('search') as HTMLInputElement).value}),api);
resultsPanel=new ResultsPanel(el('results'),el('rows'),el('search') as HTMLInputElement,()=>({projection,access:accessGeneration,selectedId:state?.selectedId??null}),id=>void select(id));
domainGraphPanel=new DomainGraphPanel(el('domain-graph'),()=>({projection,product:state?.product,generation:requestGeneration,access:accessGeneration,query:(el('search') as HTMLInputElement).value}),api);
scientificPanel=new ScientificPanel(()=>({projection,product:state?.product,generation:requestGeneration,access:accessGeneration,query:(el('search') as HTMLInputElement).value}),api);
productCharts=new ProductCharts(el('product-charts'),el('analysis'),()=>({projection,product:state?.product,generation:requestGeneration,access:accessGeneration,selectedId:state?.selectedId??null,query:(el('search') as HTMLInputElement).value}),api,id=>void select(id));
retainedSourcePanel=new RetainedSourcePanel(
 ()=>({projection,comparison:previous,product:state?.product,generation:requestGeneration,access:accessGeneration}),
 api,retainedSourceBytes(()=>sessionToken,appController.signal,accessFailure),
);
annotationPanel=new AnnotationPanel(()=>({projection,state,map}),api,body=>{const bound=projection;return enqueue(async()=>{
 if(projection!==bound)throw Error('Annotation view changed');if(!bound)throw Error('Annotation view unavailable');const current=await api('/api/state');
 if(projection!==bound||current.state.projectionId!==bound.id||current.state.cutoff!==bound.cutoff)throw Error('Annotation view changed');state=current.state;
 return api('/api/annotation',{...body,generation:state.generation,projectionId:bound.id});
});});
async function start(){
 try{const boot=new URLSearchParams(location.hash.slice(1)).get('bootstrap');history.replaceState(null,'',location.pathname);
  const response=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json','x-wls-bootstrap':boot??''},body:JSON.stringify({client:'map-workbench'})});
  const session=await response.json();if(!response.ok)throw Error(session.code);sessionToken=session.sessionToken;state=session.state;
  if(session.capabilities.includes('retrieval-read')){retrievalEnabled=true;(el('evidence-query') as HTMLInputElement).disabled=false;(el('retrieve') as HTMLButtonElement).disabled=false;el('retrieval-state').textContent='Search uses this product’s pinned cutoff and owner-qualified purpose. Results retain source coverage limits.';}
  findingsEnabled=session.capabilities.includes('scoped-findings');
  scientificPanel?.setEnabled(session.capabilities.includes('retained-scientific-results'));
  domainGraphPanel?.setEnabled(session.capabilities.includes('retained-domain-graph'));
  retainedSourcePanel?.setEnabled(session.capabilities.includes('retained-spatial-assets'));
  (el('cutoff') as HTMLInputElement).value=state.cutoff;startMap();await load();
  if(session.capabilities.includes('private-narrative')){el('narrative-panel').hidden=false;await loadNarrative();}
  poll=setInterval(async()=>{if(pollBusy||viewRestores)return;pollBusy=true;
   const polledProjection=projection,polledGeneration=requestGeneration,polledAccess=accessGeneration;
   try{
   const current=await api('/api/state',undefined,6000);if(projectionController||viewRestores||timeNavigation?.hasPending||current.state.generation<state.generation)return;
   const newer=current.state.generation>state.generation;
   const missing=!['unloaded','unavailable'].includes(current.state.projectionId)&&(current.state.projectionId!==projection?.id||current.state.product!==state.product);
   if(missing||newer&&current.state.cutoff!==state.cutoff){
    // Recover a host-committed projection whose response was lost. Never attach
    // its provenance to the still-displayed older rows.
    discardLayerIntent();(el('cutoff') as HTMLInputElement).value=current.state.cutoff;
    (el('product') as HTMLSelectElement).value=current.state.product??(el('product') as HTMLSelectElement).value;
    await load();return;
   }
   if(newer){state=current.state;syncCamera();syncMap();inspect(state.selectedId);}await loadFindings(requestGeneration);
  }catch(e){
   // A separately authorized history replacement makes an older poll obsolete.
   // Its refused response says nothing about the replacement's permission.
   if(viewRestores||e instanceof Error&&e.message==='stale-retained-view')return;
   if(polledProjection===projection&&polledGeneration===requestGeneration&&polledAccess===accessGeneration){
    scientificPanel?.unavailable();productCharts?.unavailable();domainGraphPanel?.unavailable();status('Current access could not be checked; reload the investigation.');
   }
  }
  finally{pollBusy=false;}},1500);
 }catch(e){status('Session unavailable · reopen from the local launcher. '+String(e));}
}
void start();
window.addEventListener('pagehide',async()=>{requestGeneration++;executionPanel?.dispose();scientificPanel?.dispose();productCharts?.dispose();domainGraphPanel?.dispose();resultsPanel?.dispose();retainedSourcePanel?.dispose();appController.abort();stopTime();timeNavigation?.dispose();timeNavigation=undefined;discardLayerIntent();refreshMapLayers=undefined;if(poll)clearInterval(poll);await annotationPanel?.dispose();mapLifecycle?.dispose();mapLifecycle=undefined;layersControl=undefined;if(map){map.remove();map=undefined;}swipe=undefined;timeline=undefined;projection=null;previous=null;
 // MapLibre 6.15's RTL dispatcher retains a shared worker after map.remove().
 // It belongs to this page session; final teardown must release it as well.
 maplibregl.getGlobalDispatcher().remove(true);
});
