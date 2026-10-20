import {reviewAt} from '../../contracts/map-workbench/review-time.ts';
import type {ScientificScope} from '../../contracts/map-workbench/scientific.ts';
import type {GraphReviewSelection} from '../../contracts/map-workbench/saved-graph.ts';
const labels:Record<string,string>={
 'no-effective-pinned-review':'No pinned review is effective at this time.',
 'accepted-testimony':'One original accepted review remains after explicit supersession.',
 'rejected-testimony':'One original rejected review remains after explicit supersession.',
 'conflicting-pinned-reviews':'Conflicting pinned reviews remain; no single review is selected.',
 'active-scope-head-for-another-relation':'The current pinned review for this scope refers to another relationship.',
};
/** Local view intent over an already authorized original graph. No extra reads. */
export class GraphReviewControls{
 readonly host=document.createElement('section');
 private input=document.createElement('input');private apply=document.createElement('button');private clear=document.createElement('button');
 private status=document.createElement('p');private body=document.createElement('div');
 private graph:any=null;private scope?:ScientificScope;private effectiveAt:string|null=null;private dirty=false;private generation=0;
 private selected:string|null=null;
 constructor(private select:(ref:string)=>void,private current:()=>boolean){
  this.host.setAttribute('aria-label','Pinned reviewer testimony');
  this.host.className='graph-review-controls';
  const label=document.createElement('label');label.textContent='Review testimony effective at';
  this.input.setAttribute('aria-label','Review testimony effective at');this.input.maxLength=64;
  this.input.placeholder='YYYY-MM-DDTHH:mm:ss.sssZ';label.append(this.input);
  this.apply.textContent='Apply review time';this.clear.textContent='Clear review time';this.status.setAttribute('role','status');
  this.host.append(label,this.apply,this.clear,this.status,this.body);
  this.input.oninput=()=>{if(this.graph&&this.current()){this.dirty=true;this.show();}};
  this.apply.onclick=()=>{
   if(!this.graph||!this.current())return;
   try{
    const time=this.input.value===''?null:this.input.value;
    if(time!==null)reviewAt(this.graph,this.scope!,time);
    this.effectiveAt=time;this.dirty=false;this.show();
   }catch{this.dirty=true;this.show();this.status.textContent='Review time is unsupported. Enter an explicit RFC3339 time with at most three fractional digits, or clear it.';}
  };
  this.clear.onclick=()=>{if(this.graph&&this.current()){this.effectiveAt=null;this.dirty=false;this.input.value='';this.show();}};
  this.invalidate();
 }
 hasIntent(){return this.dirty||this.effectiveAt!==null;}
 invalidate(preserveIntent=false){
  const pending=preserveIntent&&this.hasIntent();this.generation++;this.graph=null;this.scope=undefined;
  this.effectiveAt=null;this.dirty=pending;this.selected=null;this.input.value='';this.body.replaceChildren();
  this.input.disabled=this.apply.disabled=this.clear.disabled=true;
  this.status.textContent=pending?'Review-time intent is unavailable. Reload the graph before saving.':'Review-time inspection awaits an authorized original graph.';
 }
 retainUnavailableIntent(){this.dirty=true;this.status.textContent='Review-time intent is unavailable. Reload the graph before saving.';}
 bind(graph:any,scope:ScientificScope,review?:GraphReviewSelection){
  if(review){if(review.schema!=='wls.original-review-time.v1')throw Error('review_time_profile');reviewAt(graph,scope,review.effectiveAt);}
  this.generation++;this.graph=graph;this.scope={...scope};this.effectiveAt=review?.effectiveAt??null;this.dirty=false;
  this.input.value=this.effectiveAt??'';this.input.disabled=this.apply.disabled=this.clear.disabled=false;this.show();
 }
 savedTime():string|null{
  if(this.dirty)throw Error('Apply or clear the pending review time before saving.');
  if(this.effectiveAt!==null&&(!this.graph||!this.current()))throw Error('Selected review time is unavailable.');
  return this.effectiveAt;
 }
 setSelected(ref:string|null){this.selected=ref;for(const button of this.body.querySelectorAll<HTMLButtonElement>('[data-review-ref]'))button.setAttribute('aria-pressed',String(button.dataset.reviewRef===ref));}
 private note(host:HTMLElement,text:string){const p=document.createElement('p');p.textContent=text;host.append(p);}
 private link(host:HTMLElement,ref:string,label:string){
  const button=document.createElement('button'),generation=this.generation,graph=this.graph;
  button.textContent=label;button.dataset.reviewRef=ref;
  button.setAttribute('aria-pressed',String(ref===this.selected));
  button.onclick=()=>{if(generation===this.generation&&graph===this.graph&&this.current())this.select(ref);};
  host.append(button);
 }
 private show(){
  this.generation++;this.body.replaceChildren();
  if(this.dirty){this.status.textContent='Review time has unapplied changes. Apply or clear it before saving.';return;}
  if(this.effectiveAt===null){this.status.textContent='No review time is selected. The availability cutoff stays separate.';return;}
  const slice=reviewAt(this.graph,this.scope!,this.effectiveAt),reviews=new Map<string,any>(this.graph.reviewHistory.map((r:any)=>[r.id,r]));
  this.status.textContent='Review testimony effective at: '+slice.effectiveAt+' · Availability cutoff: '+slice.scope.cutoff;
  this.note(this.body,'Only owner-pinned review roots are inspected. Missing history remains unknown. Review testimony does not establish a physical relationship, source independence or complete adjudication.');
  const table=document.createElement('table'),caption=document.createElement('caption');caption.textContent='Pinned review state by original relationship';table.append(caption);
  const header=document.createElement('tr');
  for(const title of ['Original relationship','Pinned reviewer testimony']){const th=document.createElement('th');th.scope='col';th.textContent=title;header.append(th);}table.append(header);
  for(const relation of slice.relations){
   const tr=document.createElement('tr'),identity=document.createElement('td'),states=document.createElement('td');
   tr.dataset.reviewRelation=relation.relationRef;
   this.link(identity,relation.relationRef,'Inspect original relationship '+relation.relationRef);
   if(!relation.scopes.length)this.note(states,'No pinned review is associated with this relationship.');
   for(const scope of relation.scopes)this.note(states,scope.scopeKey+' · '+labels[scope.status]);
   tr.append(identity,states);table.append(tr);
  }this.body.append(table);
  for(const scope of slice.scopes){
   const section=document.createElement('section'),heading=document.createElement('h4');section.dataset.reviewScope=scope.scopeKey;
   heading.textContent='Original review scope: '+scope.scopeKey;section.append(heading);
   this.note(section,labels[scope.status]);
   this.note(section,`Pinned reviews: ${scope.pinnedRefs.length} · Effective at this time: ${scope.eligibleRefs.length} · Remaining after explicit supersession: ${scope.headRefs.length}`);
   for(const id of scope.headRefs){
    const r=reviews.get(id);this.link(section,id,'Inspect original '+r.status+' review by '+r.authority);
    this.note(section,r.reason+' · Authored: '+r.authoredAt+' · Effective: '+r.effectiveFrom+' to '+(r.effectiveTo??'no declared end'));
   }
   for(const ref of scope.omittedPredecessorRefs){
    this.note(section,'Original predecessor outside the pinned review roots; its effective status was not evaluated.');
    this.link(section,ref,'Inspect original predecessor '+ref);
   }this.body.append(section);
  }
 }
 dispose(){this.invalidate();this.input.oninput=null;this.apply.onclick=null;this.clear.onclick=null;}
}
