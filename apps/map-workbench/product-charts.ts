import {productAnalysis,shareBar,materialSelection} from '../../contracts/map-workbench/product-analysis.ts';
import {corridorTracks,trackClock,corridorAxes,type CorridorAxis,type TrackClock} from '../../contracts/map-workbench/corridor-tracks.ts';
import {applySemanticVisibility,markSemantic} from './semantic-display.ts';
type Context={projection:any;product:string;generation:number;access:number;selectedId:string|null;query?:string};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<any>;
export class ProductCharts{
 private epoch=0;private disposed=false;private controller?:AbortController;
 private button=document.createElement('button');private status=document.createElement('p');
 private body=document.createElement('div');private links=new Map<HTMLButtonElement,string>();
 private corridorSync?:()=>void;
 constructor(private host:HTMLElement,private raw:HTMLElement,private context:()=>Context,
  private api:Api,private select:(id:string)=>void){
  this.button.textContent='Reload retained analysis';this.button.onclick=()=>void this.refresh();
  this.status.setAttribute('role','status');this.host.append(this.button,this.status,this.body);this.invalidate();
 }
 invalidate(message='Analysis awaits a committed retained view.'){
  this.epoch++;this.controller?.abort();this.controller=undefined;this.links.clear();this.corridorSync=undefined;
  this.body.replaceChildren();this.raw.replaceChildren();this.status.textContent=message;this.button.disabled=true;
 }
 unavailable(){this.invalidate('Current analysis access could not be checked. Reload to inspect it.');
  this.button.disabled=this.disposed||!this.context().projection?.admissionRef;}
 private matches(c:Context,epoch:number){const now=this.context();return !this.disposed&&epoch===this.epoch
  &&c.projection===now.projection&&c.product===now.product&&c.generation===now.generation&&c.access===now.access;}
 syncSelection(){const id=this.context().selectedId;for(const[b,ref]of this.links)b.setAttribute('aria-pressed',String(ref===id));this.corridorSync?.();}
 private note(host:HTMLElement,value:string){const p=document.createElement('p');p.textContent=value;host.append(p);}
 private link(host:HTMLElement,ref:string,c:Context,epoch:number){
  const button=document.createElement('button');button.textContent='Inspect evidence '+ref;
  button.dataset.analysisRef=ref;button.onclick=()=>{if(this.matches(c,epoch))this.select(ref);};
  this.links.set(button,ref);host.append(button);
 }
 private corridor(p:any,c:Context,epoch:number){
  const clockLabel=(clock:TrackClock)=>clock.state==='unknown'?'Unknown (not recorded)'
   :clock.state==='unsupported'?'Unsupported clock; original text: '+JSON.stringify(clock.raw):clock.raw!;
  const classification=(kind:string)=>kind==='listed-applicable'?'Listed by original analysis'
   :kind==='listed-possible'?'Original possible match':'Not in original applicability lists';
  this.note(this.body,'Original dispatch time: '+p.dispatchAt+' · Direction: '+p.direction+' · Mode: '+p.mode);
  this.note(this.body,'Original applicability lists are retained. An unknown end does not establish an ongoing event or physical clearance.');
  this.note(this.body,'Clock order changes presentation only. Missing or unsupported clocks follow known clocks; no other clock fills a gap.');
  const controls=document.createElement('div'),axis=document.createElement('select'),label=document.createElement('label');
  controls.className='corridor-controls';
  label.textContent='Order corridor records by ';axis.setAttribute('aria-label','Order corridor records by');
  for(const [i,title]of ['Event time','Available at','Effective start'].entries()){
   const option=document.createElement('option');option.value=corridorAxes[i];option.textContent=title;axis.append(option);
  }label.append(axis);controls.append(label);
  const previous=document.createElement('button'),next=document.createElement('button'),reveal=document.createElement('button');
  previous.textContent='Previous corridor records';next.textContent='Next corridor records';reveal.textContent='Reveal selected corridor record';
  const count=document.createElement('p'),selection=document.createElement('p'),table=document.createElement('table');
  count.setAttribute('role','status');selection.setAttribute('role','status');table.dataset.corridorTracks='';
  const caption=document.createElement('caption');caption.textContent='Original corridor reports in the retained analysis';table.append(caption);
  const head=document.createElement('thead'),titles=document.createElement('tr');
  for(const title of ['Ordering clock','Exact original record','Original classification','Clocks and source report','Evidence']){
   const th=document.createElement('th');th.scope='col';th.textContent=title;titles.append(th);
  }head.append(titles);const body=document.createElement('tbody');table.append(head,body);
  const scroll=document.createElement('div');scroll.className='corridor-table-scroll';scroll.tabIndex=0;
  scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Scrollable corridor columns');scroll.append(table);
  controls.append(previous,next,reveal);this.body.append(controls,count,selection,scroll);
  let page=0,ordered=corridorTracks(p);const size=24;
  const present=new Set(c.projection.rows.map((r:any)=>r.id));
  const sync=()=>{
   const selected=this.context().selectedId,index=ordered.findIndex((t:any)=>t.original.id===selected);
   reveal.disabled=index<0||Math.floor(index/size)===page;
   selection.textContent=selected===null?'No record is selected.':index<0
    ?'The selected record is absent from this original corridor analysis; selection is retained.'
    :Math.floor(index/size)!==page?'The selected corridor record is outside this window; selection is retained.'
    :'Selected exact corridor record: '+selected;
  };
  const render=()=>{
   if(!this.matches(c,epoch))return;
   this.links.clear();body.replaceChildren();
   const start=page*size,end=Math.min(start+size,ordered.length);
   count.textContent=ordered.length?`Corridor records ${start+1}–${end} of ${ordered.length}. Only this window is rendered.`
    :'No corridor reports occur in this retained analysis.';
   previous.disabled=page===0;next.disabled=end===ordered.length;
   for(const t of ordered.slice(start,end)){
    const row=t.original,tr=document.createElement('tr');tr.dataset.corridorRef=row.id;markSemantic(tr,row.summary??row.id,row.id);
    for(const value of [clockLabel(t.clock),row.id,classification(t.classification)]){
     const td=document.createElement('td');td.textContent=value;tr.append(td);
    }
    const clocks=document.createElement('td'),details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Original clocks and reported values';details.append(summary);
    for(const [key,title]of [
     ['eventAt','Event time'],['publisherPublishedAt','Publisher publication'],['receivedAt','Received at'],
     ['availableAt','Available at'],['admittedAt','Admitted at'],['effectiveFrom','Effective start'],['effectiveTo','Effective end'],
    ] as const)this.note(details,title+': '+clockLabel(trackClock(row,key)));
    for(const [key,title]of [
     ['sourceId','Original source'],['effectiveEndKind','Original end kind'],['projectedStatus','Original projected status'],
     ['status','Original reported status'],['evidenceStatus','Original evidence status'],['supersedes','Explicit predecessor'],
     ['summary','Original summary'],['commercialWait','Original commercial wait'],['travellerWait','Original traveller wait'],
    ])this.note(details,title+': '+(row[key]??'Not recorded'));
    clocks.append(details);const evidence=document.createElement('td');
    if(present.has(row.id))this.link(evidence,row.id,c,epoch);
    else this.note(evidence,'This exact record is absent from the displayed input page.');
    tr.append(clocks,evidence);body.append(tr);
   }this.syncSelection();this.syncFilter();
  };
  this.corridorSync=sync;
  axis.onchange=()=>{if(this.matches(c,epoch)){ordered=corridorTracks(p,axis.value as CorridorAxis);page=0;render();}};
  previous.onclick=()=>{if(this.matches(c,epoch)&&page>0){page--;render();}};
  next.onclick=()=>{if(this.matches(c,epoch)&&(page+1)*size<ordered.length){page++;render();}};
  reveal.onclick=()=>{if(this.matches(c,epoch)){
   const index=ordered.findIndex((t:any)=>t.original.id===this.context().selectedId);
   if(index>=0){page=Math.floor(index/size);render();}
  }};
  render();p.limitations.forEach((s:string)=>this.note(this.body,s));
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
     const tr=document.createElement('tr');markSemantic(tr,r.region,r.region);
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
     markSemantic(section,o.identity.map((s:string|null)=>s||'').join(' '),o.identity.join('|')||'opportunity');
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
   }else this.corridor(p,c,epoch);
   this.raw.textContent=JSON.stringify(v,null,2);this.syncSelection();this.syncFilter();
  }catch{if(this.matches(c,epoch)){this.body.replaceChildren();this.raw.replaceChildren();
   this.status.textContent='Pinned analysis is unavailable at this cutoff or permission scope.';}}
  finally{if(this.matches(c,epoch)){this.controller=undefined;this.button.disabled=false;}}
 }
 syncFilter(){applySemanticVisibility(this.host,this.context().query??'');}
 dispose(){this.disposed=true;this.invalidate();this.button.onclick=null;}
}
