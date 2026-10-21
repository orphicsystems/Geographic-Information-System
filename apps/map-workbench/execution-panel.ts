import {executionHistory,executionDetail,type ExecutionScope,type ExecutionSummary} from '../../contracts/map-workbench/executions.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {applySemanticVisibility,markSemantic} from './semantic-display.ts';
type Context={projection:any;product:string;generation:number;access:number;query?:string};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<any>;
/** Local selection and read cancellation only; no execution or replay capability. */
export class ExecutionPanel{
 private epoch=0;private controller:AbortController|undefined;private disposed=false;
 private button:HTMLButtonElement;private status:HTMLElement;private list:HTMLElement;private detail:HTMLElement;private limits:HTMLElement;
 constructor(private context:()=>Context,private api:Api){
  this.button=document.getElementById('execution-refresh') as HTMLButtonElement;
  this.status=document.getElementById('execution-status')!;
  this.list=document.getElementById('execution-list')!;
  this.detail=document.getElementById('execution-detail')!;
  this.limits=document.getElementById('execution-limits')!;
  this.button.onclick=()=>void this.refresh();
 }
 invalidate(message='Execution inspection awaits a committed retained view.'){
  this.epoch++;this.controller?.abort();this.controller=undefined;
  this.button.disabled=true;this.status.textContent=message;this.list.replaceChildren();this.detail.replaceChildren();this.limits.replaceChildren();
 }
 private matches(c:Context,epoch:number){
  const now=this.context();return !this.disposed&&epoch===this.epoch&&c.projection===now.projection&&c.product===now.product&&c.generation===now.generation&&c.access===now.access;
 }
 async refresh(){
  this.invalidate('Loading admitted terminal occurrences…');
  const c=this.context(),epoch=this.epoch;
  if(this.disposed||!c.projection?.admissionRef||!c.projection.inputCutoff){this.status.textContent='No admitted execution scope is available in this view.';return;}
  const scope:ExecutionScope={product:c.product,projectionRef:c.projection.admissionRef,cutoff:c.projection.cutoff,inputCutoff:c.projection.inputCutoff};
  const controller=new AbortController();this.controller=controller;
  try{
   const value=await this.api('/api/executions',undefined,8000,controller.signal);
   if(!this.matches(c,epoch))return;
   const history=executionHistory(value,scope);
   this.status.textContent=history.entries.length+' admitted terminal occurrences in this exact input scope. Completion does not establish physical truth.';
   for(const entry of history.entries){
    const li=document.createElement('li'),button=document.createElement('button');
    button.textContent=entry.disposition+' · '+entry.createdAt+(entry.currentProjection?' · displayed result':'');
    button.dataset.occurrenceRef=entry.occurrenceRef;markSemantic(li,button.textContent??entry.occurrenceRef,entry.occurrenceRef);
    button.onclick=()=>void this.inspect(c,scope,entry);li.append(button);this.list.append(li);
   }
   this.syncFilter();
   this.limits.textContent=history.limitations.join(' ');
  }catch{if(this.matches(c,epoch))this.status.textContent='Retained execution history is unavailable at this cutoff or permission scope.';}
  finally{if(this.matches(c,epoch)){this.button.disabled=false;this.controller=undefined;}}
 }
 private async inspect(c:Context,scope:ExecutionScope,selected:ExecutionSummary){
  if(this.disposed||c.projection!==this.context().projection||c.generation!==this.context().generation||c.access!==this.context().access)return;
  this.controller?.abort();const controller=new AbortController();this.controller=controller;const epoch=++this.epoch;
  this.detail.replaceChildren();this.button.disabled=true;this.status.textContent='Reading the selected immutable occurrence…';
  try{
   const value=await this.api('/api/execution?'+new URLSearchParams({ref:selected.occurrenceRef}),undefined,8000,controller.signal);
   if(!this.matches(c,epoch))return;
   const entry=executionDetail(value,scope,selected);
   this.status.textContent=entry.disposition+' · retained terminal outcome. Scientific acceptance remains unestablished.';
   const dl=document.createElement('dl');
   for(const [label,value] of [['Operation',entry.operationId],['Native status',entry.nativeStatus],['Occurrence',entry.occurrenceRef],['Execution seal',entry.executionDigest],['Result',entry.resultRef??'No result retained'],['Available at',entry.availableAt],['Admitted at',entry.admittedAt],['Progress','Terminal record; no progress fraction was retained']]){
    const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd);
   }
   this.detail.append(dl);
   for(const [label,value] of [
    ['Exact inputs and parameters',{inputRefs:entry.inputRefs,evidenceId:entry.evidenceId,runId:entry.runId,parameters:entry.parameters}],
    ['Runtime and resource receipt',{runtime:entry.runtime,resourcePolicy:entry.resourcePolicy,worker:entry.workerReceipt?{status:entry.workerReceipt.status,elapsedSeconds:entry.workerReceipt.elapsedSeconds,exitCode:entry.workerReceipt.exitCode,codeDigest:entry.workerReceipt.codeDigest,inputDigest:entry.workerReceipt.inputDigest,nativeOutputDigest:entry.workerReceipt.nativeOutputDigest}:null}],
    [entry.refusal?'Retained refusal':'Retained output',entry.refusal??entry.output]
   ] as Array<[string,unknown]>){
    const section=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
    summary.textContent=label;pre.textContent=jsonWire(value);section.append(summary,pre);this.detail.append(section);
   }
  }catch{if(this.matches(c,epoch)){this.detail.replaceChildren();this.status.textContent='Selected execution is unavailable; reload history for the current view.';}}
  finally{if(this.matches(c,epoch)){this.button.disabled=false;this.controller=undefined;}}
 }
 syncFilter(){applySemanticVisibility(this.list,this.context().query??'');}
 dispose(){this.disposed=true;this.invalidate();this.button.onclick=null;}
}
