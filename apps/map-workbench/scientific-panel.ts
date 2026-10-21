import {scientificHistory,scientificDetail,scientificStatus,
 type ScientificScope,type ScientificHistory,type ScientificSummary} from '../../contracts/map-workbench/scientific.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {pinScientific,verifySavedScientific,type SavedScientific} from '../../contracts/map-workbench/saved-scientific.ts';
import {applySemanticVisibility,markSemantic} from './semantic-display.ts';
type Context={projection:any;product:string;generation:number;access:number;query?:string};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<any>;

/** Owner-linked retained receipts. All controls select or reload existing evidence. */
export class ScientificPanel{
 private enabled=false;private disposed=false;private epoch=0;private controller?:AbortController;
 private selectedRef:string|null=null;private selected?:SavedScientific;private selectedContext?:Context;
 private button=document.getElementById('scientific-refresh') as HTMLButtonElement;
 private status=document.getElementById('scientific-status')!;
 private list=document.getElementById('scientific-list')!;
 private detail=document.getElementById('scientific-detail')!;
 private limitations=document.getElementById('scientific-limits')!;
 constructor(private context:()=>Context,private api:Api){
  this.button.onclick=()=>void this.refresh();
 }
 setEnabled(enabled:boolean){this.enabled=enabled;}
 invalidate(message='Scientific results await a committed retained view.'){
  this.epoch++;this.controller?.abort();this.controller=undefined;
  this.selectedRef=null;this.selected=undefined;this.selectedContext=undefined;
  this.button.disabled=true;this.status.textContent=message;
  this.list.replaceChildren();this.detail.replaceChildren();this.limitations.replaceChildren();
 }
 unavailable(){
  const selected=this.selectedRef;
  this.invalidate('Current scientific access could not be checked. Reload to inspect the retained results.');
  this.selectedRef=selected;
  this.button.disabled=!this.enabled||!this.context().projection?.admissionRef||this.disposed;
 }
 private matches(c:Context,epoch:number){
  const now=this.context();
  return !this.disposed&&this.epoch===epoch&&c.projection===now.projection
   &&c.product===now.product&&c.generation===now.generation&&c.access===now.access;
 }
 savedReference():string|null{
  if(this.selectedRef===null)return null;
  if(!this.selected||!this.selectedContext||!this.matches(this.selectedContext,this.epoch))
   throw Error('Selected scientific receipt is still pending or unavailable.');
  return this.selectedRef;
 }
 async refresh(saved?:SavedScientific){
  this.invalidate('Reading owner-linked scientific results…');
  if(saved)this.selectedRef=saved.entry.occurrenceRef;
  const c=this.context(),epoch=this.epoch;
  if(!this.enabled){this.status.textContent='No owner-linked scientific read capability is configured.';return;}
  if(this.disposed||!c.projection?.admissionRef||!c.projection.inputCutoff){
   this.status.textContent='No admitted scientific read scope is available in this view.';return;
  }
  const scope:ScientificScope={product:c.product,projectionRef:c.projection.admissionRef,
   cutoff:c.projection.cutoff,inputCutoff:c.projection.inputCutoff};
  const controller=new AbortController();this.controller=controller;
  try{
   const response=await this.api('/api/scientific-results',undefined,10000,controller.signal);
   if(!this.matches(c,epoch))return;
   const history=scientificHistory(response,scope);
   this.status.textContent=history.entries.length
    ?history.entries.length+' owner-linked numerical results. Select a retained receipt.'
    :'No scientific results are pinned to this exact investigation.';
   for(const entry of history.entries){
    const li=document.createElement('li'),button=document.createElement('button');
    button.textContent=scientificStatus(entry)+' · '+entry.operationId+' · '+entry.occurrenceRef;
    button.dataset.occurrenceRef=entry.occurrenceRef;markSemantic(li,button.textContent??entry.occurrenceRef,entry.occurrenceRef);
    button.onclick=()=>void this.inspect(c,scope,history,response,entry);li.append(button);this.list.append(li);
   }
   this.syncFilter();
   this.limitations.textContent=history.limitations.join(' ');
   if(saved){
    const entry=history.entries.find(e=>e.occurrenceRef===saved.entry.occurrenceRef);
    if(!entry)throw Error('saved-scientific-unavailable');
    await this.inspect(c,scope,history,response,entry,saved);
   }
  }catch{
   if(this.matches(c,epoch))this.status.textContent='Scientific results are unavailable at this cutoff or permission scope.';
  }finally{if(this.matches(c,epoch)){this.controller=undefined;this.button.disabled=false;}}
 }
 private disclosure(label:string,value:unknown){
  const section=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
  summary.textContent=label;pre.textContent=jsonWire(value);section.append(summary,pre);this.detail.append(section);
 }
 private async inspect(c:Context,scope:ScientificScope,history:ScientificHistory,historyValue:unknown,selected:ScientificSummary,saved?:SavedScientific){
  if(c.projection!==this.context().projection||c.generation!==this.context().generation
   ||c.access!==this.context().access||this.disposed)return;
  this.controller?.abort();const controller=new AbortController();this.controller=controller;
  const epoch=++this.epoch;this.detail.replaceChildren();this.button.disabled=true;
  this.selectedRef=selected.occurrenceRef;this.selected=undefined;this.selectedContext=undefined;
  this.status.textContent='Reading the selected retained scientific receipt…';
  try{
   const response=await this.api('/api/scientific-result?'+new URLSearchParams({ref:selected.occurrenceRef}),
    undefined,10000,controller.signal);
   if(!this.matches(c,epoch))return;
   const entry=scientificDetail(response,scope,history.purpose,selected);
   this.selected=saved?verifySavedScientific(saved,historyValue,response,scope):pinScientific(historyValue,response,scope);
   this.selectedContext=c;
   this.status.textContent=scientificStatus(entry)+'. Physical acceptance is not established.';
   const dl=document.createElement('dl');
   for(const [label,value] of [
    ['Computation',entry.disposition],['Scientific receipt',entry.scientificStatus??'No accepted/held/refused scientific status applies'],
    ['Product',scope.product],['Projection',scope.projectionRef],['View cutoff',scope.cutoff],
    ['Input cutoff',scope.inputCutoff],['Available at',entry.availableAt],['Admitted at',entry.admittedAt],
    ['Association','Owner-configured link to this investigation'],['Occurrence',entry.occurrenceRef],
    ['Original occurrence hash',entry.occurrenceDigest],['Native result',entry.resultRef??'No result retained'],
    ['Native receipt',entry.nativeReceiptRef??'No separate native receipt identity'],['Request',entry.inputRef],
   ]){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;dl.append(dt,dd);
   }
   this.detail.append(dl);
   const output=entry.output;
   if(entry.profile==='wls.retained-affine.v1'&&output){
    const scopeNote=document.createElement('p');
    scopeNote.textContent='Source binding: caller assertion only. The original estimate is retained; no physical action is authorized.';
    this.detail.append(scopeNote);
    this.disclosure('Original and reconciled numerical state',{
     original:output.candidate,reconciled:output.reconciled,correction:output.correction,
     stateUnits:output.request.state_units,stateLabels:output.request.state_labels,
     frame:output.request.frame_ref,reason:output.reason,
    });
   }else if(entry.operationId==='bench.evaluate.v1'&&output){
    this.disclosure('Declared-reference metrics and unavailable checks',output);
   }else if(output){
    const scopeNote=document.createElement('p');
    scopeNote.textContent='Replay remains indeterminate and non-independent. Retained binding checks do not establish fresh numerical agreement.';
    this.detail.append(scopeNote);this.disclosure('Retained replay binding receipt',output);
   }
   this.disclosure('Declared numerical request',entry.parameters);
   this.disclosure(entry.refusal?'Retained computation refusal':'Original native receipt',entry.refusal??entry.output);
  }catch{
   if(this.matches(c,epoch)){this.detail.replaceChildren();this.status.textContent='Selected scientific result is unavailable. Reload history for the current view.';}
  }finally{if(this.matches(c,epoch)){this.controller=undefined;this.button.disabled=false;}}
 }
 syncFilter(){applySemanticVisibility(this.list,this.context().query??'');}
 dispose(){this.disposed=true;this.invalidate();this.button.onclick=null;}
}
