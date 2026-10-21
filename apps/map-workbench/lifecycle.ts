/** Own one map's fixed local sources, controls and listeners through replacement. */
import {layerPresentation,type LayerPresentation} from '../../contracts/map-workbench/layer-presentation.ts';
import {partageDecision} from '../../contracts/map-workbench/partage.ts';
export class MapLifecycle {
 private disposed=false;
 private listeners:Array<()=>void>=[];
 private controls=new Map<string,any>();
 private sources=new Set<string>();
 private layers=new Set<string>();
 private capturePresentation:(()=>void)|undefined;
 private map:any;
 private report:(message:string)=>void;
 readonly controller=new AbortController();
 constructor(map:any,report:(message:string)=>void){this.map=map;this.report=report;}
 listen(event:string,handler:(...args:any[])=>void,layer?:string){
  if(this.disposed)throw Error('map-lifecycle-disposed');
  const guarded=(...args:any[])=>{if(!this.disposed)try{handler(...args);}catch{this.report('Map interaction unavailable; the results table remains available.');}};
  if(layer===undefined)this.map.on(event,guarded);else this.map.on(event,layer,guarded);
  const off=()=>{if(layer===undefined)this.map.off(event,guarded);else this.map.off(event,layer,guarded);};
  this.listeners.push(off);return off;
 }
 control(key:string,control:any,position?:string){
  if(this.disposed)throw Error('map-lifecycle-disposed');
  if(key==='legend'){const decision=partageDecision({id:'MREF-01',export:'legend',label:'Retained coverage'});if(!decision.mounted)throw Error('partage-unmounted');}
  if(['html-widget','react','components','extend'].includes(key))throw Error('partage-excluded');
  if(this.controls.has(key))return;
  try{this.map.addControl(control,position);this.controls.set(key,control);}
  catch{try{control.onRemove?.(this.map);}catch{}this.report('A map control is unavailable; other investigation controls remain available.');}
 }
 removeControl(key:string){const control=this.controls.get(key);if(!control)return;this.controls.delete(key);try{this.map.removeControl(control);}catch{try{control.onRemove?.(this.map);}catch{}}}
 hasControl(key:string){return this.controls.has(key);}
 replaceStyle(style:any){
  if(this.disposed)throw Error('map-lifecycle-disposed');
  // MapLibre batches styledata until rendering. Snapshot before replacing the
  // style, including a visibility/opacity change made in the same frame.
  this.capturePresentation?.();this.map.setStyle(style,{diff:false});
 }
 localPointLayers(data:(name:string)=>any,hostPresentation?:()=>LayerPresentation[]){
  if(this.capturePresentation)throw Error('map-layers-already-owned');
  let rebuilding=false;
  const presentation=new Map<string,{visible:string;opacity:number;order:number}>();
  const capture=()=>{
   if(hostPresentation)return; // The host registry owns this profile's state.
   if(rebuilding||this.disposed||!['records','previous'].every(id=>this.map.getLayer(id)))return;
   const order=this.map.getStyle?.()?.layers?.map((l:any)=>l.id)??[];
   for(const id of ['records','previous']){
    const opacity=this.map.getPaintProperty(id,'circle-opacity'),visible=this.map.getLayoutProperty(id,'visibility')??'visible';
    if(typeof opacity==='number'&&Number.isFinite(opacity)&&opacity>=0&&opacity<=1&&['none','visible'].includes(visible))presentation.set(id,{visible,opacity,order:order.indexOf(id)});
   }
  };
  this.capturePresentation=capture;this.listen('styledata',capture);
  const refresh=()=>{
   if(this.disposed||!this.map.isStyleLoaded())return;
   if(hostPresentation){
    presentation.clear();
    for(const row of layerPresentation(hostPresentation()))presentation.set(row.id,{visible:row.visible?'visible':'none',opacity:row.opacity,order:row.order});
   }
   rebuilding=true;
   try{for(const name of ['records','previous'])try{
    if(!this.map.getSource(name)){this.map.addSource(name,{type:'geojson',data:data(name)});this.sources.add(name);}
    if(!this.map.getLayer(name)){this.map.addLayer({id:name,type:'circle',source:name,paint:{'circle-radius':7,'circle-color':name==='records'?'#126b78':'#b36a2f','circle-opacity':.85}});this.layers.add(name);}
    this.map.getSource(name).setData(data(name));
    const saved=presentation.get(name);
    if(saved){this.map.setLayoutProperty(name,'visibility',saved.visible);this.map.setPaintProperty(name,'circle-opacity',saved.opacity);}
   }catch{this.report('A map layer is unavailable; use the results table and evidence inspector.');}
   for(const [id] of [...presentation].sort((a,b)=>a[1].order-b[1].order))if(this.map.getLayer(id))this.map.moveLayer(id);
   }finally{rebuilding=false;}
  };
  this.listen('style.load',refresh);refresh();return refresh;
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;this.controller.abort();
  for(const off of this.listeners.splice(0).reverse())try{off();}catch{}
  for(const key of [...this.controls.keys()].reverse())this.removeControl(key);
  for(const id of [...this.layers].reverse())try{if(this.map.getLayer(id))this.map.removeLayer(id);}catch{}
  for(const id of this.sources)try{if(this.map.getSource(id))this.map.removeSource(id);}catch{}
  this.layers.clear();this.sources.clear();this.capturePresentation=undefined;
 }
}
