import {GeoEditor} from 'maplibre-gl-geo-editor';
import {Geoman,SOURCES} from '@geoman-io/maplibre-geoman-free';
import {annotationGeometry,type Geometry} from '../../contracts/map-workbench/annotation-geometry.ts';
/** Own one temporary sketch. No persistence, source registry or plugin file tools. */
export class GeometryEditor{
 private map:any;private editor:any;private gm:any;private dead=false;private generation=0;private busy=false;
 private hidden=new Map<string,string>();private ready:Promise<void>;private tail:Promise<unknown>=Promise.resolve();private offs:Array<()=>void>=[];
 private changed:(g:Geometry|null)=>void;private report:(message:string)=>void;
 constructor(map:any,changed:(g:Geometry|null)=>void,report:(message:string)=>void){
  this.map=map;this.changed=changed;this.report=report;
  this.gm=new Geoman(map,{settings:{useControlsUi:false,useDefaultLayers:true}} as any);
  this.ready=this.initialize();void this.ready.catch(e=>{if(!this.dead)this.report('Map editor initialization unavailable · '+String(e));});
 }
 private async initialize(){
  let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([this.gm.waitForGeomanLoaded(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('editor-initialization-timeout')),8000))]);}finally{if(timer)clearTimeout(timer);}if(this.dead)return;
  this.editor=new GeoEditor({drawModes:[],editModes:[],fileModes:[],helperModes:[],snappingEnabled:false,topologyEnabled:false,measurementsEnabled:false,enableHistory:false,enableAttributeEditing:false,showFeatureProperties:false,fitBoundsOnLoad:false,hideGeomanControl:false});
  this.editor.setGeoman(this.gm);this.map.addControl(this.editor,'top-right');
  for(const event of ['gm:create','gm:editend','gm:dragend','gm:remove']){const handler=()=>this.observe();this.map.on(event,handler);this.offs.push(()=>this.map.off(event,handler));}
  // A sketch may not grow without bound before it reaches Save validation.
  const budget=(e:any)=>{const raw=e.geoJsonFeature??e.featureData?.getGeoJson?.();if(raw&&(JSON.stringify(raw).length>8192||this.positions(raw.geometry?.coordinates)>64)){this.cancel();this.report('Draft exceeded the coordinate budget; sketch discarded.');}};
  this.map.on('_gm:draw',budget);this.offs.push(()=>this.map.off('_gm:draw',budget));
 }
 private positions(value:any):number{return Array.isArray(value)?typeof value[0]==='number'?1:value.reduce((n:number,v:any)=>n+this.positions(v),0):0;}
 private current():Geometry|null{
  const features=this.editor.getFeatures().features;if(features.length===0)return null;if(features.length!==1)throw Error('Only one draft geometry is supported');
  let geometry=features[0].geometry;
  // Geoman emits polygons as MultiPolygon. No repair or component merge here.
  if(geometry.type==='MultiPolygon'&&geometry.coordinates.length===1)geometry={type:'Polygon',coordinates:geometry.coordinates[0]};
  return annotationGeometry(geometry);
 }
 private observe(){if(this.dead||this.busy)return;try{this.changed(this.current());}catch(e){this.report('Draft geometry refused · '+String(e));this.changed(null);}}
 private work(fn:()=>Promise<void>){const generation=++this.generation;const task=this.tail.then(async()=>{await this.ready;if(this.dead||generation!==this.generation)return;this.busy=true;try{await fn();if(!this.dead&&generation===this.generation){for(const [id,visibility]of this.hidden)if(this.map.getLayer(id))this.map.setLayoutProperty(id,'visibility',visibility);this.hidden.clear();}}finally{this.busy=false;}});this.tail=task.catch(e=>{if(!this.dead)this.report('Map editing unavailable · '+String(e));});return task;}
 async show(geometry:Geometry|null){const checked=geometry?annotationGeometry(geometry):null;return this.work(async()=>{await this.editor.disableAllModes();await this.editor.loadGeoJson({type:'FeatureCollection',features:checked?[{type:'Feature',properties:{},geometry:checked}]:[]},'private-draft');});}
 async draw(type:string){return this.work(async()=>{await this.editor.disableAllModes();await this.editor.loadGeoJson({type:'FeatureCollection',features:[]},'private-draft');await this.editor.enableDrawMode(type==='Point'?'marker':type==='LineString'?'line':'polygon');});}
 async edit(){return this.work(async()=>{await this.editor.enableEditMode('change');});}
 async finish(){await this.tail;await this.ready;if(this.dead)throw Error('editor-disposed');await this.editor.disableAllModes();const geometry=this.current();this.changed(geometry);return geometry;}
 cancel(){this.generation++;this.hide();if(this.editor)void this.editor.disableAllModes().catch(()=>{});return this.show(null);}
 private hide(){const owned=new Set(Object.values(SOURCES));try{for(const layer of this.map.getStyle()?.layers??[])if(owned.has(layer.source)||layer.id.startsWith('geo-editor-selection-')){if(!this.hidden.has(layer.id))this.hidden.set(layer.id,this.map.getLayoutProperty(layer.id,'visibility')??'visible');this.map.setLayoutProperty(layer.id,'visibility','none');}}catch{}}
 async dispose(){if(this.dead)return;this.dead=true;this.generation++;this.hide();for(const off of this.offs.splice(0))off();
  // Geoman supports destruction before readiness; cancel initialization first.
  if(!this.editor){await this.gm.destroy({removeSources:true});return;}
  await this.tail.catch(()=>{});await this.editor.disableAllModes().catch(()=>{});
  try{this.map.removeControl(this.editor);}catch{}await this.gm.destroy({removeSources:true});
  for(const id of ['geo-editor-selection-fill-layer','geo-editor-selection-line-layer','geo-editor-selection-circle-layer'])if(this.map.getLayer(id))this.map.removeLayer(id);
  if(this.map.getSource('geo-editor-selection-source'))this.map.removeSource('geo-editor-selection-source');
 }
}
