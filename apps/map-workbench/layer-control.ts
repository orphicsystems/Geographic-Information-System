import {LayerControl} from 'maplibre-gl-layer-control';

/** Adapter for pinned 0.18.2's fixed local-layer profile. Its default anonymous
 * layer listeners and delayed callbacks are not removed by onRemove. Keep those
 * subscriptions and one debounce timer owned here; no custom registry or fetch. */
export function localLayerControl(report:(message:string)=>void){
 const control:any=new LayerControl({layers:['records','previous'],showStyleEditor:false,
  enableContextMenu:false,enableBackgroundPresets:false,enableDragAndDrop:false,collapsed:false});
 for(const name of ['setupLayerChangeListeners','updateLayerStatesFromMap','checkForNewLayers','onRemove']){
  if(typeof control[name]!=='function')throw Error('layer-control-adapter-version');
 }
 let disposed=false,timer:ReturnType<typeof setTimeout>|undefined;
 const subscriptions:Array<()=>void>=[];
 control.setupLayerChangeListeners=()=>{
  if(disposed||subscriptions.length)throw Error('layer-control-lifecycle');
  const schedule=()=>{
   if(disposed)return;if(timer!==undefined)clearTimeout(timer);
   timer=setTimeout(()=>{timer=undefined;if(disposed)return;
    try{control.updateLayerStatesFromMap();control.checkForNewLayers();}
    catch{report('Layer controls unavailable; the results table remains available.');}
   },100);
  };
  for(const [name,handler] of [
   ['styledata',schedule],
   ['data',(e:any)=>{if(e.sourceDataType==='content')schedule();}],
   ['sourcedata',(e:any)=>{if(e.sourceDataType==='metadata')schedule();}]
  ] as const){control.map.on(name,handler);subscriptions.push(()=>control.map.off(name,handler));}
 };
 const remove=control.onRemove.bind(control);
 control.onRemove=()=>{
  if(disposed)return;disposed=true;if(timer!==undefined)clearTimeout(timer);timer=undefined;
  for(const off of subscriptions.splice(0))off();remove();
 };
 return control as LayerControl;
}
