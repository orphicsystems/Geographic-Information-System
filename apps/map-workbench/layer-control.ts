import {LayerControl} from 'maplibre-gl-layer-control';
export type LayerPatch={visible?:boolean;opacity?:number;direction?:-1|1};
type Binding={intent:(id:string,patch:LayerPatch)=>void;describe:(id:string)=>{order:number;available:boolean;text:string}|null};

/** Adapter for pinned 0.18.2's fixed local-layer profile. Its default anonymous
 * layer listeners and delayed callbacks are not removed by onRemove. Keep those
 * subscriptions and one debounce timer owned here; no custom registry or fetch. */
export function localLayerControl(report:(message:string)=>void,binding?:Binding){
 const control:any=new LayerControl({layers:['records','previous'],showStyleEditor:false,
  enableContextMenu:false,enableBackgroundPresets:false,enableDragAndDrop:false,collapsed:false});
 for(const name of ['setupLayerChangeListeners','updateLayerStatesFromMap','checkForNewLayers','onRemove']){
  if(typeof control[name]!=='function')throw Error('layer-control-adapter-version');
 }
 let disposed=false,timer:ReturnType<typeof setTimeout>|undefined;
 const subscriptions:Array<()=>void>=[];
 for(const name of ['expand','collapse']){
  if(typeof control[name]!=='function')throw Error('layer-control-adapter-version');
  const original=control[name].bind(control);control[name]=()=>{original();control.button?.setAttribute('aria-expanded',String(!control.state.collapsed));};
 }
 const mount=control.onAdd.bind(control);
 control.onAdd=(map:any)=>{
  const element=mount(map);control.button?.setAttribute('aria-expanded',String(!control.state.collapsed));
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();control.collapse();control.button?.focus();}};
  control.panel.addEventListener('keydown',key);subscriptions.push(()=>control.panel.removeEventListener('keydown',key));return element;
 };
 if(binding){
  for(const method of ['toggleLayerVisibility','changeLayerOpacity','addLayerItem','setAllLayersVisibility'])if(typeof control[method]!=='function')throw Error('layer-control-adapter-version');
  const intent=(id:string,patch:LayerPatch)=>{if(disposed)return;if(!['records','previous'].includes(id)){report('This control changes only the two retained evidence layers.');return;}binding.intent(id,patch);};
  control.toggleLayerVisibility=(id:string,visible:boolean)=>intent(id,{visible});
  control.changeLayerOpacity=(id:string,opacity:number)=>intent(id,{opacity});
  control.setAllLayersVisibility=(visible:boolean)=>{for(const id of ['records','previous'])if(binding.describe(id)?.available)intent(id,{visible});};
  control.checkForNewLayers=()=>{}; // Fixed host registry; no plugin discovery.
  const update=(item:HTMLElement,id:string)=>{
   const description=binding.describe(id),available=description?.available??false;
   for(const input of item.querySelectorAll('input'))(input as HTMLInputElement).disabled=!available;
   for(const button of item.querySelectorAll<HTMLButtonElement>('button[data-wls-layer-direction]')){
    const direction=Number(button.dataset.wlsLayerDirection);
    button.disabled=!available||!description||description.order+direction<0||description.order+direction>1;
   }
   const text=item.querySelector<HTMLElement>('[data-wls-layer-provenance]');if(text)text.textContent=description?.text??'Layer unavailable; no retained projection is bound.';
  };
  const add=control.addLayerItem.bind(control);
  control.addLayerItem=(id:string,state:any,container?:HTMLElement)=>{
   if(!['records','previous'].includes(id))return;add(id,state,container);
   const item=(container??control.panel).querySelector('[data-layer-id="'+id+'"]') as HTMLElement|null;if(!item)return;
   const label=id==='records'?'Current evidence':'Comparison evidence';
   item.querySelector('input[type="checkbox"]')?.setAttribute('aria-label','Show '+label.toLowerCase());
   item.querySelector('input[type="range"]')?.setAttribute('aria-label',label+' opacity');
   const actions=document.createElement('div');
   for(const [direction,name]of [[1,'Raise'],[-1,'Lower']] as const){const button=document.createElement('button');button.type='button';button.textContent=name;button.setAttribute('aria-label',name+' '+label.toLowerCase());button.dataset.wlsLayerDirection=String(direction);button.onclick=()=>intent(id,{direction});actions.append(button);}
   const detail=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('pre');summary.textContent='Source and access';text.dataset.wlsLayerProvenance='';detail.append(summary,text);item.append(actions,detail);update(item,id);
  };
  const updateStates=control.updateLayerStatesFromMap.bind(control);
  control.updateLayerStatesFromMap=()=>{
   updateStates();const items:HTMLElement[]=[];
   for(const id of ['records','previous']){const item=control.panel?.querySelector('[data-layer-id="'+id+'"]');if(item){update(item,id);items.push(item);}}
   items.sort((a,b)=>(binding.describe(b.dataset.layerId!)?.order??0)-(binding.describe(a.dataset.layerId!)?.order??0));
   if(items.length===2&&items[0].parentElement===items[1].parentElement
    &&(items[0].compareDocumentPosition(items[1])&Node.DOCUMENT_POSITION_PRECEDING)){
    const active=document.activeElement as HTMLElement|null;
    items[1].parentElement!.insertBefore(items[0],items[1]);
    if(active&&items.some(item=>item.contains(active)))active.focus({preventScroll:true});
   }
  };
  control.refreshBoundState=()=>{if(!disposed)control.updateLayerStatesFromMap();};
 }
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
