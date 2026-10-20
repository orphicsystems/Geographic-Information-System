import {productAnalysis,shareBar,materialSelection} from '../../contracts/map-workbench/product-analysis.ts';
type Context={projection:any;product:string;generation:number;access:number;selectedId:string|null};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<any>;
export class ProductCharts{
 private epoch=0;private disposed=false;private controller?:AbortController;
 private button=document.createElement('button');private status=document.createElement('p');
 private body=document.createElement('div');private links=new Map<HTMLButtonElement,string>();
 constructor(private host:HTMLElement,private raw:HTMLElement,private context:()=>Context,
  private api:Api,private select:(id:string)=>void){
  this.button.textContent='Reload retained analysis';this.button.onclick=()=>void this.refresh();
  this.status.setAttribute('role','status');this.host.append(this.button,this.status,this.body);this.invalidate();
 }
 invalidate(message='Analysis awaits a committed retained view.'){
  this.epoch++;this.controller?.abort();this.controller=undefined;this.links.clear();
  this.body.replaceChildren();this.raw.replaceChildren();this.status.textContent=message;this.button.disabled=true;
 }
 unavailable(){this.invalidate('Current analysis access could not be checked. Reload to inspect it.');
  this.button.disabled=this.disposed||!this.context().projection?.admissionRef;}
 private matches(c:Context,epoch:number){const now=this.context();return !this.disposed&&epoch===this.epoch
  &&c.projection===now.projection&&c.product===now.product&&c.generation===now.generation&&c.access===now.access;}
 syncSelection(){const id=this.context().selectedId;for(const[b,ref]of this.links)b.setAttribute('aria-pressed',String(ref===id));}
 private note(host:HTMLElement,value:string){const p=document.createElement('p');p.textContent=value;host.append(p);}
 private link(host:HTMLElement,ref:string,c:Context,epoch:number){
  const button=document.createElement('button');button.textContent='Inspect evidence '+ref;
  button.dataset.analysisRef=ref;button.onclick=()=>{if(this.matches(c,epoch))this.select(ref);};
  this.links.set(button,ref);host.append(button);
 }
 async refresh(){
  this.invalidate('Reading the original retained product result…');const c=this.context(),epoch=this.epoch;
  if(this.disposed||!c.projection?.admissionRef||!c.projection.inputCutoff){
   this.status.textContent='No admitted analysis scope is available in this view.';return;
  }
  const controller=new AbortController();this.controller=controller;
  try{
   const value=await this.api('/api/analysis',undefined,10000,controller.signal);
   if(!this.matches(c,epoch))return;
   const v=productAnalysis(value,{product:c.product,projectionRef:c.projection.admissionRef,
    cutoff:c.projection.cutoff,inputCutoff:c.projection.inputCutoff}),p=v.payload;
   this.status.textContent='Retained '+c.product+' analysis · physical acceptance is not established.';
   this.note(this.body,'Input cutoff: '+v.inputCutoff+' · View cutoff: '+v.cutoff);
   this.note(this.body,'Projection: '+v.projectionRef+' · Result: '+v.resultRef);
   this.note(this.body,'Coverage: '+v.coverage.state+' · '+v.coverage.reason);
   this.note(this.body,'Evidence controls link exact rows in this displayed page. Table text search does not change the retained analysis denominator.');
   if(c.product==='materials'){
    this.note(this.body,[p.material,p.classification,p.period,p.unit].join(' · '));
    this.note(this.body,'Observed total: '+(p.observedTotal??'Unavailable')+' '+p.unit
     +' · HHI: '+(p.hhi??'Unavailable')+' · Analysis coverage: '+p.coverage);
    this.note(this.body,'Denominator: '+p.denominator+'. Bars are approximate; adjacent fraction labels are exact retained values.');
    const table=document.createElement('table'),caption=document.createElement('caption');
    caption.textContent='Regional concentration in the retained selected scope';table.append(caption);
    const head=document.createElement('tr');for(const title of ['Region','Exact value','Exact share','Approximate bar','Evidence']){
     const th=document.createElement('th');th.textContent=title;head.append(th);
    }table.append(head);
    for(const r of p.regions){
     const tr=document.createElement('tr');
     for(const value of [r.region,r.value+' '+p.unit,r.share??'Unavailable']){
      const td=document.createElement('td');td.textContent=value;tr.append(td);
     }
     const bar=document.createElement('td'),ratio=shareBar(r.share);
     if(ratio===null)bar.textContent='Bar unavailable';
     else{const meter=document.createElement('meter');meter.min=0;meter.max=1;meter.value=ratio;
      meter.setAttribute('aria-label','Approximate share for '+r.region+'; exact '+r.share);bar.append(meter);}
     const evidence=document.createElement('td'),refs=materialSelection(p,r.region,c.projection.rows);
     for(const ref of refs)this.link(evidence,ref,c,epoch);
     if(!refs.length)evidence.textContent='No exact input row is present in this displayed page.';
     tr.append(bar,evidence);table.append(tr);
    }this.body.append(table);
    this.note(this.body,'Unresolved input rows: '+(p.unresolved.length?p.unresolved.join(', '):'None reported'));
    p.limitations.forEach((s:string)=>this.note(this.body,s));
   }else if(c.product==='procurement'){
    for(const o of p.opportunities){
     const section=document.createElement('section'),title=document.createElement('h3');
     title.textContent=o.identity.map((s:string|null)=>s||'Unknown identity').join(' · ');section.append(title);
     this.note(section,'Recorded status: '+o.status+' · Recorded actionable: '+String(o.actionable)
      +' · Matched capabilities: '+(o.matchedCapabilities?.join(', ')||'None reported'));
     const list=document.createElement('ol');
     for(const row of o.versions){
      const li=document.createElement('li');
      this.note(li,row.id+' · Status: '+row.status+' · Available at: '+row.availableAt
       +' · Deadline: '+(row.deadline??'Unknown')+' · Explicit predecessor: '+(row.supersedes??'None recorded'));
      this.note(li,'Original specification: '+(row.specification??'Unknown'));
      if(c.projection.rows.some((r:any)=>r.id===row.id))this.link(li,row.id,c,epoch);
      else this.note(li,'This exact revision is absent from the displayed page.');
      list.append(li);
     }section.append(list);
     for(const change of o.diff){
      const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
      summary.textContent='Recorded '+change.field+' change and exact support';pre.textContent=JSON.stringify(change,null,2);
      details.append(summary,pre);section.append(details);
     }
     (o.limitations??['Revision identity is unresolved; no actionable opportunity is established.'])
      .forEach((s:string)=>this.note(section,s));
     this.body.append(section);
    }
    if(!p.opportunities.length)this.note(this.body,'No opportunities occur in this retained analysis.');
   }else this.note(this.body,'The retained corridor result is available in the original analysis disclosure below.');
   this.raw.textContent=JSON.stringify(v,null,2);this.syncSelection();
  }catch{if(this.matches(c,epoch)){this.body.replaceChildren();this.raw.replaceChildren();
   this.status.textContent='Pinned analysis is unavailable at this cutoff or permission scope.';}}
  finally{if(this.matches(c,epoch)){this.controller=undefined;this.button.disabled=false;}}
 }
 dispose(){this.disposed=true;this.invalidate();this.button.onclick=null;}
}
