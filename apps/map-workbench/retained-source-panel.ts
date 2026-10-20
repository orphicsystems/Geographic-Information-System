/** Ephemeral original-source metadata and bounded text inspection. */
import {validateAssetScope,validateAssetDescriptor,type AssetViewScope,type AssetDescriptor} from '../../contracts/map-workbench/assets.ts';
import {jsonWire} from '../../contracts/json-wire.ts';

type Context={projection:any;comparison:any;product:string;generation:number;access:number};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<unknown>;
type Bytes=(handle:string,expected:{byteLength:number;mediaType:string},signal:AbortSignal)=>Promise<Uint8Array>;
type Choice={choice:string;ordinal:number};
type Handle={schema:'wls.spatial-asset-handle.v1';handle:string;expiresAt:string;scope:AssetViewScope;descriptorDigest:string;descriptor:AssetDescriptor};
type Selected={value:Handle;context:Context;expiresMono:number;epoch:number};
const HASH=/^sha256:[0-9a-f]{64}$/;
const HANDLE=/^asset_[A-Za-z0-9_-]{43}$/;
const CHOICE=/^choice_[A-Za-z0-9_-]{43}$/;
function closed(value:unknown,keys:string[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!==[...keys].sort().join(','))throw Error('source-contract');
 return value as Record<string,unknown>;
}
function sameProjection(a:AssetViewScope['projection']|null,b:AssetViewScope['projection']|null){
 return a===null||b===null?a===b:a.product===b.product&&a.cutoff===b.cutoff&&a.projectionId===b.projectionId&&a.projectionRef===b.projectionRef&&a.dataMode===b.dataMode;
}
function sameScope(a:AssetViewScope,b:AssetViewScope){return a.purpose===b.purpose&&sameProjection(a.projection,b.projection)&&sameProjection(a.comparison,b.comparison);}
function boundScope(value:unknown,c:Context):AssetViewScope{
 const scope=validateAssetScope(value),bind=(p:any)=>p?{product:c.product,cutoff:p.cutoff,projectionId:p.id,projectionRef:p.admissionRef,dataMode:p.dataMode}:null;
 if(!sameProjection(scope.projection,bind(c.projection) as AssetViewScope['projection'])||!sameProjection(scope.comparison,bind(c.comparison) as AssetViewScope['comparison']))throw Error('source-view-changed');
 return scope;
}
export function sourceChoices(value:unknown,c:Context):{scope:AssetViewScope;expiresAt:string;choices:Choice[]}{
 const row=closed(value,['schema','scope','expiresAt','choices']);
 if(row.schema!=='wls.retained-spatial-asset-choices.v1'||!Array.isArray(row.choices)||row.choices.length>16
  ||typeof row.expiresAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.expiresAt)
  ||!Number.isFinite(Date.parse(row.expiresAt))||new Date(row.expiresAt).toISOString()!==row.expiresAt)throw Error('source-choice-contract');
 const scope=boundScope(row.scope,c),choices=row.choices.map((input,index)=>{
  const choice=closed(input,['choice','ordinal']);if(typeof choice.choice!=='string'||!CHOICE.test(choice.choice)||choice.ordinal!==index+1)throw Error('source-choice-reference');
  return {choice:choice.choice,ordinal:index+1};
 });
 if(new Set(choices.map(c=>c.choice)).size!==choices.length)throw Error('source-choice-duplicate');
 return {scope,expiresAt:row.expiresAt,choices};
}
export function sourceHandle(value:unknown,c:Context,scope:AssetViewScope):Handle{
 const row=closed(value,['schema','handle','expiresAt','scope','descriptorDigest','descriptor']);
 const checked=boundScope(row.scope,c);
 if(row.schema!=='wls.spatial-asset-handle.v1'||typeof row.handle!=='string'||!HANDLE.test(row.handle)
  ||typeof row.expiresAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.expiresAt)
  ||!Number.isFinite(Date.parse(row.expiresAt))||new Date(row.expiresAt).toISOString()!==row.expiresAt
  ||typeof row.descriptorDigest!=='string'||!HASH.test(row.descriptorDigest)||!sameScope(scope,checked))throw Error('source-handle-contract');
 const descriptor=validateAssetDescriptor(row.descriptor,checked);
 return {schema:'wls.spatial-asset-handle.v1',handle:row.handle,expiresAt:row.expiresAt,scope:checked,descriptorDigest:row.descriptorDigest,descriptor};
}
export function sourceStatus(value:unknown,selected:Handle):void{
 const row=closed(value,['schema','handle','expiresAt','scope','descriptorDigest']);
 if(row.schema!=='wls.spatial-asset-status.v1'||row.handle!==selected.handle||row.expiresAt!==selected.expiresAt
  ||row.descriptorDigest!==selected.descriptorDigest||!sameScope(validateAssetScope(row.scope),selected.scope))throw Error('source-status-binding');
}

/** Ephemeral inspection state. Handles and original bytes are never persisted. */
export class RetainedSourcePanel{
 private enabled=false;private disposed=false;private epoch=0;private controller:AbortController|undefined;
 private selected:Selected|undefined;private expiryTimer:ReturnType<typeof setTimeout>|undefined;
 private statusTimer:ReturnType<typeof setTimeout>|undefined;private choiceTimer:ReturnType<typeof setTimeout>|undefined;
 private refreshButton=document.getElementById('source-refresh') as HTMLButtonElement;
 private inspectButton=document.getElementById('source-inspect-text') as HTMLButtonElement;
 private status=document.getElementById('source-status')!;
 private choices=document.getElementById('source-choices')!;
 private metadata=document.getElementById('source-metadata')!;
 private sourceText=document.getElementById('source-text')!;
 constructor(private context:()=>Context,private api:Api,private bytes:Bytes){
  this.refreshButton.onclick=()=>void this.refresh();
  this.inspectButton.onclick=()=>void this.inspectText();
 }
 setEnabled(value:boolean){this.enabled=value;this.invalidate(value?'Load a recorded view to inspect its retained sources.':'Retained source inspection is unavailable in this session.');}
 private timers(){if(this.expiryTimer)clearTimeout(this.expiryTimer);if(this.statusTimer)clearTimeout(this.statusTimer);this.expiryTimer=undefined;this.statusTimer=undefined;}
 invalidate(message='Retained source inspection awaits a committed view.'){
  this.epoch++;this.controller?.abort();this.controller=undefined;this.timers();if(this.choiceTimer)clearTimeout(this.choiceTimer);this.choiceTimer=undefined;this.selected=undefined;
  this.refreshButton.disabled=true;this.inspectButton.disabled=true;this.inspectButton.hidden=true;
  this.choices.replaceChildren();this.metadata.replaceChildren();this.sourceText.replaceChildren();this.status.textContent=message;
 }
 private matches(c:Context,epoch:number){
  const now=this.context();return !this.disposed&&epoch===this.epoch&&c.projection===now.projection&&c.comparison===now.comparison&&c.product===now.product&&c.generation===now.generation&&c.access===now.access;
 }
 private available(selected:Selected){
  return this.matches(selected.context,selected.epoch)&&Date.now()<Date.parse(selected.value.expiresAt)&&performance.now()<selected.expiresMono;
 }
 private clearSelected(message:string){
  this.controller?.abort();this.controller=undefined;this.timers();this.selected=undefined;
  this.metadata.replaceChildren();this.sourceText.replaceChildren();this.inspectButton.disabled=true;this.inspectButton.hidden=true;this.status.textContent=message;
 }
 async refresh(){
  this.invalidate('Loading retained sources for this view…');const c=this.context(),epoch=this.epoch;
  if(!this.enabled||this.disposed||c.projection?.dataMode!=='recorded'||!c.projection?.admissionRef){this.status.textContent='No retained source inspection is available for this view.';return;}
  const controller=new AbortController();this.controller=controller;
  try{
   const list=sourceChoices(await this.api('/api/spatial-assets',undefined,4000,controller.signal),c);
   if(!this.matches(c,epoch))return;
   const remaining=Math.min(60000,Date.parse(list.expiresAt)-Date.now()),expiresMono=performance.now()+remaining;
   if(remaining<=0)throw Error('source-choice-expired');
   list.choices.forEach(choice=>{
    const item=document.createElement('li'),button=document.createElement('button');
    button.textContent='Configured source '+choice.ordinal;button.dataset.sourceOrdinal=String(choice.ordinal);
    button.onclick=()=>{if(Date.now()>=Date.parse(list.expiresAt)||performance.now()>=expiresMono){this.choices.replaceChildren();return;}void this.inspect(c,list.scope,choice.choice);};item.append(button);this.choices.append(item);
   });
   this.choiceTimer=setTimeout(()=>{this.choices.replaceChildren();this.choiceTimer=undefined;if(!this.selected)this.status.textContent='Source choices expired. Reload sources for current access.';},remaining);
   this.status.textContent=list.choices.length?'Choose a configured source to request its original metadata. Availability is checked separately for each selection.':'No retained sources are configured for this view.';
  }catch{if(this.matches(c,epoch))this.status.textContent='Retained sources are unavailable at this cutoff or permission scope.';}
  finally{if(this.matches(c,epoch)){this.refreshButton.disabled=false;this.controller=undefined;}}
 }
 private async inspect(c:Context,scope:AssetViewScope,choice:string){
  if(this.disposed||c.projection!==this.context().projection||c.comparison!==this.context().comparison||c.generation!==this.context().generation||c.access!==this.context().access)return;
  this.clearSelected('Reading original retained source metadata…');const epoch=++this.epoch;
  const controller=new AbortController();this.controller=controller;this.refreshButton.disabled=true;
  try{
   const value=sourceHandle(await this.api('/api/spatial-asset?'+new URLSearchParams({choice}),undefined,4000,controller.signal),c,scope);
   if(!this.matches(c,epoch))return;
   const remaining=Math.min(60000,Date.parse(value.expiresAt)-Date.now());if(remaining<=0)throw Error('source-window-expired');
   const selected={value,context:c,epoch,expiresMono:performance.now()+remaining};this.selected=selected;
   this.render(value.descriptor);if(!this.available(selected))throw Error('source-window-expired');this.status.textContent='Original retained metadata. Retention and computation do not establish conditions on the ground.';
   this.expiryTimer=setTimeout(()=>{if(this.selected===selected)this.clearSelected('Access window expired. Inspect the source again to request current access.');},remaining);
   this.scheduleStatus(selected);
  }catch{if(this.matches(c,epoch))this.clearSelected('This source is unavailable at the selected cutoff or permission scope.');}
  finally{if(this.matches(c,epoch)){this.refreshButton.disabled=false;this.controller=undefined;}}
 }
 private render(d:AssetDescriptor){
  const dl=document.createElement('dl'),rows:Array<[string,string]>=[
   ['Original source',d.spatial.kind==='points'?'Point collection · '+d.spatial.sourceFeatureCount+' features':'Grayscale image · '+d.spatial.dimensions.join(' × ')+' pixels'],
   ['Retained size',d.source.byteLength+' bytes'],['Format',d.source.mediaType],
   ['Coordinate frame','EPSG:4326 · longitude, latitude · degrees'],['Vertical datum','Not provided'],['Transformation','None applied'],
   ['Observed at','Unknown; no observation time is qualified for this source.'],
   ['Published at',d.source.clocks.publishedAt],['Captured at',d.source.clocks.capturedAt],
   ['Available to WLS at',d.source.clocks.availableAt],['Admitted at',d.source.clocks.admittedAt],
  ];
  if(d.spatial.kind==='raster')rows.push(['Source pixel size',jsonWire([d.spatial.sourceTransform.pixelWidth,d.spatial.sourceTransform.pixelHeight])+' degrees'],['Overview','Original level 0; no downsampling'],['Image preview','Unavailable for this source profile.']);
  for(const [label,value] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd);}
  const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
  summary.textContent='Original source references, selection and computation';pre.textContent=jsonWire(d);details.append(summary,pre);this.metadata.replaceChildren(dl,details);
  this.inspectButton.hidden=d.spatial.kind!=='points';this.inspectButton.disabled=d.spatial.kind!=='points';
 }
 private scheduleStatus(selected:Selected){
  if(this.statusTimer)clearTimeout(this.statusTimer);
  this.statusTimer=setTimeout(()=>void this.checkStatus(selected),Math.max(1,Math.min(5000,selected.expiresMono-performance.now())));
 }
 private async checkStatus(selected:Selected){
  if(this.selected!==selected)return;
  if(!this.available(selected)){this.clearSelected('Access window expired. Inspect the source again.');return;}
  if(this.controller){this.scheduleStatus(selected);return;}
  const controller=new AbortController();this.controller=controller;this.inspectButton.disabled=true;
  try{
   const value=await this.api('/api/spatial-asset-status?'+new URLSearchParams({handle:selected.value.handle}),undefined,4000,controller.signal);
   if(this.selected!==selected)return;sourceStatus(value,selected.value);
   if(!this.available(selected))throw Error('source-window-expired');
  }catch{if(this.selected===selected)this.clearSelected('Current access to this source is unavailable. Source metadata and text have been removed from this view.');}
  finally{if(this.selected===selected){this.controller=undefined;this.inspectButton.disabled=selected.value.descriptor.spatial.kind!=='points';this.scheduleStatus(selected);}}
 }
 private async inspectText(){
  const selected=this.selected;if(!selected)return;
  if(!this.available(selected)){this.clearSelected('Access window expired. Inspect the source again.');return;}
  if(this.controller||selected.value.descriptor.spatial.kind!=='points')return;
  const controller=new AbortController();this.controller=controller;this.inspectButton.disabled=true;this.sourceText.replaceChildren();
  this.status.textContent='Reading the original retained Point source…';
  try{
   const d=selected.value.descriptor,data=await this.bytes(selected.value.handle,{byteLength:d.source.byteLength,mediaType:d.source.mediaType},controller.signal);
   if(this.selected!==selected)return;
   if(!this.available(selected)){this.clearSelected('Access window expired or the current view changed. Inspect the source again.');return;}
   const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(data)));
   if(this.selected!==selected)return;
   if(!this.available(selected)){this.clearSelected('Access window expired or the current view changed. Inspect the source again.');return;}
   const digest='sha256:'+Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==d.source.digest)throw Error('source-byte-binding');
   const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);
   if(text.charCodeAt(0)===0xfeff)throw Error('source-text-profile');
   const status=await this.api('/api/spatial-asset-status?'+new URLSearchParams({handle:selected.value.handle}),undefined,4000,controller.signal);
   if(this.selected!==selected)return;sourceStatus(status,selected.value);
   if(!this.available(selected))throw Error('source-window-expired');
   this.sourceText.textContent=text;
   this.status.textContent='Original source text · '+data.byteLength+' bytes · matches the retained byte digest. This does not establish physical truth or grant redistribution.';
  }catch{if(this.selected===selected)this.clearSelected('The original source is unavailable or its retained byte binding failed.');}
  finally{if(this.selected===selected){this.controller=undefined;this.inspectButton.disabled=false;this.scheduleStatus(selected);}}
 }
 dispose(){this.disposed=true;this.invalidate('Retained source inspection closed.');this.refreshButton.onclick=null;this.inspectButton.onclick=null;}
}
