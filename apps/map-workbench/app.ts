import * as maplibregl from 'maplibre-gl';
import {LayerControl} from 'maplibre-gl-layer-control';
import {SwipeControl} from 'maplibre-gl-swipe';
import {TimeSliderControl} from 'maplibre-gl-time-slider';
import './style.css';
import {jsonWire} from '../../contracts/json-wire.ts';
import {findingRows} from './findings.ts';
maplibregl.setWorkerUrl('/map-worker.js');
const el=(id:string)=>document.getElementById(id)!;
let sessionToken='',state:any,projection:any,previous:any,map:maplibregl.Map|undefined,swipe:SwipeControl|undefined,timeline:TimeSliderControl|undefined,requestGeneration=0,findingsContext:any=null,eventTail:Promise<unknown>=Promise.resolve(),applyingCamera=false;
const status=(text:string)=>el('status').textContent=text;
async function api(path:string,body?:unknown){
 const response=await fetch(path,{method:body?'POST':'GET',headers:{'x-wls-session':sessionToken,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:jsonWire(body)}:{}),signal:AbortSignal.timeout(4000)});
 const value=await response.json();if(value.code==='access-revoked'){projection=null;previous=null;renderRows();if(state)state={...state,selectedId:null,projectionId:'unavailable'};el('mode').textContent='ACCESS UNAVAILABLE';el('coverage').textContent='Current permission is unavailable.';for(const id of ['clocks','support','lineage','comparison','findings'])el(id).replaceChildren();el('selection').textContent='Access unavailable; retained evidence removed from this view.';if(map?.isStyleLoaded()){(map.getSource('records') as maplibregl.GeoJSONSource)?.setData(features([]));(map.getSource('previous') as maplibregl.GeoJSONSource)?.setData(features([]));}}if(!response.ok)throw Error(value.code??'request-unavailable');return value;
}
function event(action:string,payload:unknown){const work=eventTail.then(async()=>{const response=await api('/api/event',{schema:'wls.map-event.v1',requestId:crypto.randomUUID(),session:state.session,generation:state.generation+1,capability:'view',origin:'web',action,payload});state=response.state;return state;});eventTail=work.catch(()=>{});return work;}
function inspect(id:string|null){
 renderFindings(id);
 const row=projection?.rows.find((r:any)=>r.id===id);if(!row){for(const key of ['clocks','support','lineage'])el(key).replaceChildren();el('selection').textContent=state?.staleSelection?'Selected record is unavailable at this cutoff.':'Select a record.';return;}
 el('selection').textContent=row.summary;
 el('clocks').replaceChildren();for(const [key,clock]of Object.entries(row.assertion.clocks) as any){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=clock.value??'Unknown';el('clocks').append(dt,dd);}
 el('support').replaceChildren();for(const s of row.assertion.support){const p=document.createElement('pre');p.className='support';p.textContent=s.exactText;el('support').append(p);const digest=document.createElement('small');digest.textContent=s.artifactDigest??s.digest;el('support').append(digest);}
 el('lineage').textContent=JSON.stringify({domainId:row.id,projectionId:projection.id,admissionRef:row.admissionRef??null,executionRef:projection.executionRef??null,cutoff:projection.cutoff,inputCutoff:projection.inputCutoff??null,limits:row.limitations??projection.limitations??['Synthetic fixture; no physical claim.']},null,2);
 for(const tr of el('rows').children)tr.setAttribute('aria-selected',String((tr as HTMLElement).dataset.id===id));
}
function renderFindings(id:string|null){
 const host=el('findings');host.replaceChildren();const row=projection?.rows.find((r:any)=>r.id===id);
 if(!findingsContext||!projection?.admissionRef||!row){host.textContent='No retained findings are bound to this selection. All unperformed checks remain unknown.';return;}
 try{const rows=findingRows(findingsContext,{product:state.product,projectionRef:projection.admissionRef,cutoff:projection.cutoff},row.admissionRef??row.id);
  if(!rows.length){host.textContent='No retained finding covers this record lineage. Checks remain unknown.';return;}
  for(const r of rows){const p=document.createElement('p');p.textContent=r.dimension+': '+r.outcome;p.className='finding-'+r.outcome;const detail=document.createElement('small');detail.textContent=r.basis+' · Verifier '+r.verifierId+' · '+r.verificationRef+' · Targets '+r.targets.join(', ');host.append(p,detail);}
 }catch{host.textContent='Findings binding failed; no check is implied.';}
}
async function loadFindings(generation:number){
 if(!projection?.admissionRef){findingsContext=null;renderFindings(state?.selectedId);return;}
 const binding=projection;
 try{const value=await api('/api/findings');if(generation!==requestGeneration||projection!==binding)return;findingsContext=value;renderFindings(state.selectedId);}
 catch{if(generation!==requestGeneration||projection!==binding)return;findingsContext=null;renderFindings(state?.selectedId);}
}
function syncCamera(){if(!map||!state?.camera)return;const c=state.camera;applyingCamera=true;try{map.jumpTo({center:[c.longitude,c.latitude],zoom:c.zoom});}finally{applyingCamera=false;}}
async function select(id:string){try{await event('select',{domainId:id,projectionId:projection.id});inspect(id);}catch(e){status(String(e));}}
function renderRows(){
 const search=(el('search') as HTMLInputElement).value.toLowerCase();el('rows').replaceChildren();
 for(const row of projection?.rows??[]){if(!(row.summary+' '+row.id).toLowerCase().includes(search))continue;
  const tr=document.createElement('tr');tr.dataset.id=row.id;const title=document.createElement('td'),button=document.createElement('button');button.textContent=row.summary;button.onclick=()=>select(row.id);title.append(button);
  const time=document.createElement('td'),mode=document.createElement('td');time.textContent=row.availableAt;mode.textContent=row.status??row.evidenceStatus??projection.dataMode;tr.append(title,time,mode);el('rows').append(tr);
 }
}
function features(rows:any[]){return {type:'FeatureCollection' as const,features:rows.filter(r=>typeof r.longitude==='number'&&typeof r.latitude==='number').map(r=>({type:'Feature' as const,properties:{domainId:r.id},geometry:{type:'Point' as const,coordinates:[r.longitude,r.latitude]}}))};}
function syncMap(){
 if(!map?.isStyleLoaded())return;
 const source=map.getSource('records') as maplibregl.GeoJSONSource;if(source)source.setData(features(projection.rows));
 const old=map.getSource('previous') as maplibregl.GeoJSONSource;if(old)old.setData(features(previous?.rows??[]));
}
async function load(){
 const generation=++requestGeneration;
 try{status('Loading requested revision; the previous view remains visible.');
  const product=(el('product') as HTMLSelectElement).value,cutoff=(el('cutoff') as HTMLInputElement).value;
  await event('set-cutoff',{cutoff,mode:'system-available-as-of'});
  const value=await api('/api/projection?'+new URLSearchParams({product,cutoff,limit:'100'}));if(generation!==requestGeneration)return;
  if(value.projection.nextCursor)throw Error('Projection exceeds this workbench page; use a narrower retained view.');
  previous=projection;projection=value.projection;state=value.state;findingsContext=null;
  el('mode').textContent=projection.dataMode==='recorded'?'RECORDED · DOCUMENT ADMISSION · PARTIAL COVERAGE':'SYNTHETIC · NO CANONICAL ADMISSION';
  el('coverage').textContent=projection.coverage?.reason??'Synthetic fixture coverage; no operational completeness claim.';
  renderRows();inspect(state.selectedId);syncMap();void loadFindings(generation);status(projection.rows.length+' records · '+projection.cutoff);
 }catch(e){status('View unavailable · '+String(e)+' · previous revision retained.');}
}
function startMap(){
 try{
  map=new maplibregl.Map({container:'map',center:[state.camera.longitude,state.camera.latitude],zoom:state.camera.zoom,style:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e0ebec'}}]},attributionControl:false});
  map.on('moveend',()=>{if(applyingCamera||!map)return;const c=map.getCenter();void event('camera',{longitude:((c.lng+180)%360+360)%360-180,latitude:c.lat,zoom:map.getZoom()}).catch(e=>status('Camera synchronization unavailable · '+String(e)));});
  map.on('error',()=>status('Map unavailable; use the results table and exact evidence inspector.'));
  map.on('load',()=>{
   for(const name of ['records','previous']){map!.addSource(name,{type:'geojson',data:features([])});map!.addLayer({id:name,type:'circle',source:name,paint:{'circle-radius':7,'circle-color':name==='records'?'#126b78':'#b36a2f','circle-opacity':.85}});}
   map!.addControl(new LayerControl({layers:['records','previous'],showStyleEditor:false,enableContextMenu:false,enableBackgroundPresets:false,enableDragAndDrop:false,collapsed:false}),'top-right');
   timeline=new TimeSliderControl({startDate:'2026-10-18T01:00:00Z',endDate:'2026-10-18T17:00:00Z',initialDate:'2026-10-18T17:00:00Z',granularity:'hour',granularities:['hour'],autoPlay:false,sources:[]});
   timeline.on('change',(e:{state:{currentDate:Date}})=>{(el('cutoff') as HTMLInputElement).value=e.state.currentDate.toISOString().replace('.000Z','Z');void load();});map!.addControl(timeline);
   map!.on('click','records',e=>{const id=e.features?.[0]?.properties?.domainId;if(typeof id==='string')void select(id);});syncMap();
  });
 }catch(e){status('Map unavailable · structured results remain available.');}
}
el('refresh').onclick=()=>void load();el('search').oninput=renderRows;
el('save').onclick=async()=>{try{await api('/api/saved-view',{projectionId:projection.id});status('Saved pinned investigation and selection.');}catch(e){status(String(e));}};
el('restore').onclick=async()=>{try{const saved=await api('/api/saved-view');(el('cutoff') as HTMLInputElement).value=saved.state.cutoff;(el('product') as HTMLSelectElement).value=saved.state.product;await load();if(projection.id!==saved.state.projectionId)throw Error('Saved projection is unavailable; evidence references changed.');if(saved.state.selectedId)await select(saved.state.selectedId);if(saved.state.camera){await event('camera',saved.state.camera);syncCamera();}status('Restored pinned investigation.');}catch(e){status(String(e));}};
el('compare').onclick=()=>{if(!previous){status('Load another revision before comparison.');return;}el('comparison').textContent=JSON.stringify({previousCutoff:previous.cutoff,currentCutoff:projection.cutoff,added:projection.rows.filter((r:any)=>!previous.rows.some((o:any)=>o.id===r.id)).map((r:any)=>r.id),removed:previous.rows.filter((r:any)=>!projection.rows.some((o:any)=>o.id===r.id)).map((r:any)=>r.id)},null,2);if(map){if(swipe){map.removeControl(swipe);swipe=undefined;}else{swipe=new SwipeControl({leftLayers:['previous'],rightLayers:['records'],showPanel:false,basemapLayerIds:['background']});map.addControl(swipe);}}};
el('annotate').onclick=async()=>{try{if(!map)throw Error('Map center unavailable');const c=map.getCenter();const result=await api('/api/annotation',{id:'draft:'+crypto.randomUUID(),parentRevision:null,author:'local-session-user',reason:(el('reason') as HTMLInputElement).value,geometry:{type:'Point',coordinates:[c.lng,c.lat]},frame:'EPSG:4326/lon-lat',evidenceRefs:state.selectedId?[state.selectedId]:[],status:'draft'});status('Saved draft annotation '+result.id+' · no source evidence changed.');}catch(e){status(String(e));}};
async function start(){
 try{const boot=new URLSearchParams(location.hash.slice(1)).get('bootstrap');history.replaceState(null,'',location.pathname);
  const response=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json','x-wls-bootstrap':boot??''},body:JSON.stringify({client:'map-workbench'})});
  const session=await response.json();if(!response.ok)throw Error(session.code);sessionToken=session.sessionToken;state=session.state;(el('cutoff') as HTMLInputElement).value=state.cutoff;startMap();await load();
  setInterval(async()=>{try{const current=await api('/api/state');if(current.state.generation>state.generation){const changed=current.state.cutoff!==state.cutoff;state=current.state;syncCamera();inspect(state.selectedId);if(changed){(el('cutoff') as HTMLInputElement).value=state.cutoff;await load();}}await loadFindings(requestGeneration);}catch(e){status('Session disconnected or expired; reopen from the local launcher.');}},1500);
 }catch(e){status('Session unavailable · reopen from the local launcher. '+String(e));}
}
void start();
