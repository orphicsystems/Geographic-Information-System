import {domainGraph,graphRecord,verifyGraphContent} from '../../contracts/map-workbench/domain-graph.ts';
import {recordedEffectiveInspection} from '../../contracts/map-workbench/recorded-effective-time.ts';
import {pinGraph,verifySavedGraph,savedGraph,type SavedGraph} from '../../contracts/map-workbench/saved-graph.ts';
import {browserDigest} from '../../contracts/browser-digest.ts';
import {applySemanticVisibility,markSemantic} from './semantic-display.ts';
import {GraphReviewControls} from './graph-review-controls.ts';
type Context={projection:any;product:string;generation:number;access:number;query?:string};
type Api=(path:string,body?:unknown,timeout?:number,signal?:AbortSignal)=>Promise<any>;
export class DomainGraphPanel{
 private enabled=false;private disposed=false;private epoch=0;private selection=0;
 private controller?:AbortController;private detailController?:AbortController;private graph:any=null;
 private button=document.createElement('button');private status=document.createElement('p');
 private body=document.createElement('div');private inspector=document.createElement('section');
 private selected:string|null=null;private links=new Map<HTMLButtonElement,string>();
 private selectedSaved?:SavedGraph;private selectedContext?:Context;
 private graphContext?:Context;private review:GraphReviewControls;
 constructor(private host:HTMLElement,private context:()=>Context,private api:Api){
  this.button.textContent='Reload domain graph';this.button.onclick=()=>void this.refresh();
  this.status.setAttribute('role','status');this.status.setAttribute('aria-live','polite');
  this.inspector.setAttribute('aria-label','Original graph record');this.inspector.tabIndex=-1;
  this.review=new GraphReviewControls(ref=>{const c=this.graphContext;if(c&&this.matches(c,this.epoch))void this.inspect(ref,c,this.epoch);},
   ()=>!!this.graphContext&&this.matches(this.graphContext,this.epoch));
  this.host.append(this.button,this.status,this.review.host,this.body,this.inspector);this.invalidate();
 }
 setEnabled(enabled:boolean){this.enabled=enabled;if(!enabled)this.invalidate('No retained graph is configured for this environment.');}
 invalidate(message='Graph awaits a committed retained view.'){
  this.epoch++;this.selection++;this.controller?.abort();this.detailController?.abort();this.controller=undefined;
  this.detailController=undefined;this.graph=null;this.selected=null;this.selectedSaved=undefined;this.selectedContext=undefined;this.links.clear();
  this.graphContext=undefined;this.review.invalidate();
  this.body.replaceChildren();this.clearInspector();this.status.textContent=message;this.button.disabled=true;
 }
 unavailable(){const selected=this.selected,reviewIntent=this.review.hasIntent();this.invalidate('Current graph access could not be checked. Reload to inspect it.');this.selected=selected;
  if(reviewIntent)this.review.retainUnavailableIntent();
  this.button.disabled=!this.enabled||this.disposed||!this.context().projection?.admissionRef;}
 private matches(c:Context,epoch:number){const now=this.context();return !this.disposed&&this.enabled&&epoch===this.epoch
  &&c.projection===now.projection&&c.product===now.product&&c.generation===now.generation&&c.access===now.access;}
 private scope(c:Context){return {product:c.product,projectionRef:c.projection.admissionRef,cutoff:c.projection.cutoff,inputCutoff:c.projection.inputCutoff};}
 savedReference():string|null{
  if(this.selected===null)return null;
  if(!this.selectedSaved||!this.selectedContext||this.selectedSaved.recordRef!==this.selected
   ||!this.matches(this.selectedContext,this.epoch))throw Error('Selected original graph record is pending or unavailable.');
  return this.selected;
 }
 savedIntent(){
  const graphReviewAt=this.review.savedTime(),graphRef=this.savedReference();
  if(graphReviewAt!==null&&graphRef===null)throw Error('Select an exact original graph record before saving the review time.');
  return {graphRef,graphReviewAt};
 }
 private note(host:HTMLElement,text:string){const p=document.createElement('p');p.textContent=text;host.append(p);}
 private link(host:HTMLElement,ref:string,label:string,c:Context,epoch:number){
  const b=document.createElement('button');b.textContent=label;b.dataset.graphRef=ref;b.setAttribute('aria-pressed',String(ref===this.selected));
  b.onclick=()=>{if(this.matches(c,epoch))void this.inspect(ref,c,epoch);};this.links.set(b,ref);host.append(b);
 }
 async refresh(saved?:SavedGraph){
  this.invalidate('Reading original graph records and current source permission…');const c=this.context(),epoch=this.epoch;
  this.selected=saved?.recordRef??null;
  if(!this.enabled||this.disposed||!c.projection?.admissionRef||!c.projection.inputCutoff){
   this.status.textContent='No admitted graph scope is configured for this view.';return;
  }
  const controller=new AbortController();this.controller=controller;
  try{
   const value=await this.api('/api/domain-graph',undefined,10000,controller.signal);
   if(!this.matches(c,epoch))return;const scope=this.scope(c),g=domainGraph(value,scope);
   const expected=saved?savedGraph(saved,c.product,c.projection.cutoff):undefined;
   if(expected&&(Object.keys(scope).some(k=>expected.scope[k as keyof typeof scope]!==scope[k as keyof typeof scope])
    ||expected.purpose!==g.purpose||await browserDigest(g)!==expected.graphDigest
    ||!g.records.some((r:any)=>r.id===expected.recordRef&&r.digest===expected.recordDigest)))throw Error('Original saved graph is unavailable.');
   if(!this.matches(c,epoch))return;this.graph=g;this.graphContext=c;this.review.bind(g,scope,expected?.review);this.review.setSelected(this.selected);
   this.status.textContent=`Retained ${g.product} graph · ${g.nodes.length} nodes · ${g.relations.length} relationships`;
   this.note(this.body,'Projection: '+g.projectionRef+' · Input cutoff: '+g.inputCutoff+' · Availability cutoff: '+g.cutoff);
   this.note(this.body,'Original graph: active adjudication is not evaluated. Relationship inference basis is not recorded. Review-time inspection keeps these original records intact.');
   const recorded=recordedEffectiveInspection(g,scope,null);
   this.note(this.body,`Recorded effective intervals are not a physical effective time. ${recorded.relations.filter((row:any)=>row.status==='effective-interval-not-recorded').length} of ${recorded.relations.length} relationships have no recorded interval. Availability cutoff ${recorded.availabilityCutoff} is not used as effective time.`);
   const heading=document.createElement('h3');heading.textContent='Nodes and relationships';this.body.append(heading);
   // Every drawn element also has an ordinary keyboard-operable control below.
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
   svg.setAttribute('viewBox','0 0 720 360');svg.setAttribute('aria-hidden','true');svg.classList.add('domain-graph-drawing');
   const positions=new Map<string,[number,number]>();
   g.nodes.forEach((n:any,i:number)=>{const a=2*Math.PI*i/Math.max(1,g.nodes.length);positions.set(n.id,[360+270*Math.cos(a),180+130*Math.sin(a)]);});
   for(const edge of g.relations){const [x1,y1]=positions.get(edge.sourceRef)!,[x2,y2]=positions.get(edge.targetRef)!;
    const line=document.createElementNS(ns,'line');for(const[k,v]of Object.entries({x1,y1,x2,y2}))line.setAttribute(k,String(v));
    line.setAttribute('stroke','#64748b');line.setAttribute('stroke-dasharray','5 4');svg.append(line);
   }
   for(const [i,n] of g.nodes.entries()){const [cx,cy]=positions.get(n.id)!;
    const group=document.createElementNS(ns,'g');markSemantic(group,n.nodeType+': '+n.text,n.id);
    const circle=document.createElementNS(ns,'circle');for(const[k,v]of Object.entries({cx,cy,r:16}))circle.setAttribute(k,String(v));
    circle.setAttribute('fill','#176b74');group.append(circle);
    const label=document.createElementNS(ns,'text');label.setAttribute('x',String(cx));label.setAttribute('y',String(cy+34));
    label.setAttribute('text-anchor','middle');label.textContent=String(i+1)+'. '+n.nodeType;group.append(label);svg.append(group);
   }this.body.append(svg);this.note(this.body,'Layout is for navigation only. Dashed lines have no recorded inference basis.');
   const list=document.createElement('ol');
   for(const n of g.nodes){const item=document.createElement('li');markSemantic(item,n.nodeType+': '+n.text,n.id);this.link(item,n.id,n.nodeType+': '+n.text,c,epoch);list.append(item);}this.body.append(list);
   const relations=document.createElement('ul');
   for(const edge of g.relations){const item=document.createElement('li');markSemantic(item,edge.sourceRef+' '+edge.relationType+' '+edge.targetRef,edge.id);
    this.link(item,edge.id,edge.sourceRef+' → '+edge.relationType+' → '+edge.targetRef,c,epoch);
    this.note(item,'Inference basis: not recorded · Review history: '+edge.reviewRefs.length+' · Active adjudication: not evaluated');
    for(const id of edge.reviewRefs){const r=g.reviewHistory.find((x:any)=>x.id===id);
     this.link(item,id,'Original '+r.status+' review by '+r.authority,c,epoch);
     this.note(item,'Effective interval: '+r.effectiveFrom+' to '+(r.effectiveTo??'open end')+' · Authored: '+r.authoredAt+' · '+r.reason);
    }relations.append(item);
   }this.body.append(relations);
   const disclosure=document.createElement('details'),summary=document.createElement('summary');
   summary.textContent='Original evidence and document dependencies';disclosure.append(summary);
   for(const r of g.records)this.link(disclosure,r.id,r.kind+' · '+r.id,c,epoch);
   this.body.append(disclosure);
   for(const s of g.limitations)this.note(this.body,s);
   this.syncFilter();
   if(expected)await this.inspect(expected.recordRef,c,epoch,expected);
  }catch(error){if(this.matches(c,epoch)){this.graph=null;this.graphContext=undefined;this.review.invalidate(true);this.body.replaceChildren();this.clearInspector();this.status.textContent='Graph unavailable · '+String(error);}}
  finally{if(this.matches(c,epoch))this.button.disabled=false;if(this.controller===controller)this.controller=undefined;}
 }
 syncFilter(){
  const c=this.context();
  if(this.graph&&c.projection&&this.graph.cutoff!==c.projection.cutoff){this.status.textContent='Graph as-of differs from the committed cutoff. Reload the graph.';return;}
  applySemanticVisibility(this.host,c.query??'');
 }
 private clearInspector(){for(const b of this.links.keys())if(this.inspector.contains(b))this.links.delete(b);this.inspector.replaceChildren();}
 private async inspect(ref:string,c:Context,epoch:number,saved?:SavedGraph){
  const graph=this.graph;if(!graph)return;const sequence=++this.selection;this.detailController?.abort();
  const controller=new AbortController();this.detailController=controller;this.selected=ref;this.selectedSaved=undefined;this.selectedContext=undefined;
  this.clearInspector();this.review.setSelected(ref);this.note(this.inspector,'Checking original record and current access…');
  for(const[b,id]of this.links)b.setAttribute('aria-pressed',String(id===ref));
  const initiatingFocus=document.activeElement;
  const current=()=>this.matches(c,epoch)&&sequence===this.selection&&this.graph===graph;
  try{
   const value=await this.api('/api/domain-record?ref='+encodeURIComponent(ref),undefined,10000,controller.signal);
   if(!current())return;const d=graphRecord(value,this.scope(c),graph,ref);await verifyGraphContent(d);if(!current())return;
   const pinned=saved?await verifySavedGraph(saved,graph,d,this.scope(c)):await pinGraph(graph,d,this.scope(c));
   if(!current())return;this.selectedSaved=pinned;this.selectedContext=c;
   this.clearInspector();const h=document.createElement('h3');h.textContent='Original record: '+ref;this.inspector.append(h);
   this.note(this.inspector,d.record.kind+' · '+d.record.digest);
   this.note(this.inspector,'Available: '+d.record.availableAt+' · Admitted: '+d.record.admittedAt+' · Source: '+(d.record.sourceId??'Not recorded'));
   const typed=[...graph.nodes,...graph.relations,...graph.reviewHistory].find((r:any)=>r.id===ref);
   if(typed)this.note(this.inspector,'Effective interval: '+(typed.effectiveFrom??'Unknown')+' to '+(typed.effectiveTo??'Unknown or open end'));
   this.note(this.inspector,'Original content: '+d.content.byteLength+' bytes · '+(d.content.encoding??'Unavailable'));
   if(d.content.complete){const pre=document.createElement('pre');pre.textContent=d.content.value;this.inspector.append(pre);}
   else this.note(this.inspector,d.content.reason);
   for(const edge of graph.dependencies.filter((d:any)=>d.from===ref))
    this.link(this.inspector,edge.to,'Inspect original input '+edge.to,c,epoch);
   // A completed read must not steal focus from newer keyboard work.
   if(document.activeElement===initiatingFocus)this.inspector.focus({preventScroll:true});
  }catch(error){if(current()){this.clearInspector();this.note(this.inspector,'Record unavailable · '+String(error));}}
  finally{if(this.detailController===controller)this.detailController=undefined;}
 }
 dispose(){this.disposed=true;this.invalidate('Graph view closed.');this.review.dispose();this.button.onclick=null;}
}
