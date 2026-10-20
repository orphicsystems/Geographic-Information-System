import {recordLabel,resultStatus,resultOrder,receiptAgeLabel,receiptGroups,type ResultSort} from '../../contracts/map-workbench/results.ts';
type Context={projection:any;access:number;selectedId:string|null};
/** Finite row windows preserve normal table/buttons and keyboard access to every result. */
export class ResultsPanel{
 private binding:any=null;private start=0;private readonly window=24;private indices:number[]=[];
 private sort=document.createElement('select');private descending=document.createElement('input');
 private previous=document.createElement('button');private next=document.createElement('button');
 private reveal=document.createElement('button');private summary=document.createElement('p');
 private ages=document.createElement('section');private caption=document.createElement('caption');
 private disposed=false;
 constructor(private host:HTMLElement,private rows:HTMLElement,private search:HTMLInputElement,
  private context:()=>Context,private select:(id:string)=>void){
  const toolbar=document.createElement('div');toolbar.className='results-controls';
  const label=document.createElement('label');label.textContent='Sort displayed results';
  for(const [value,text]of [['record','Record / version'],['status','Recorded status'],['usable','Available UTC'],['receipt-age','Receipt age']]){
   const option=document.createElement('option');option.value=value;option.textContent=text;this.sort.append(option);
  }label.append(this.sort);toolbar.append(label);this.sort.onchange=()=>{this.start=0;this.render();};
  this.descending.type='checkbox';const direction=document.createElement('label');direction.textContent='Descending';direction.append(this.descending);toolbar.append(direction);
  this.descending.onchange=()=>{this.start=0;this.render();};
  this.previous.textContent='Previous result rows';this.next.textContent='Next result rows';this.reveal.textContent='Show selected result';
  this.previous.onclick=()=>{this.start=Math.max(0,this.start-this.window);this.render();};
  this.next.onclick=()=>{this.start+=this.window;this.render();};
  this.reveal.onclick=()=>this.syncSelection(true);
  toolbar.append(this.previous,this.next,this.reveal);this.summary.id='results-summary';this.summary.setAttribute('role','status');
  const table=rows.closest('table')!;table.id='results-table';table.prepend(this.caption);
  const head=table.querySelector('thead tr')!;head.replaceChildren();
  for(const title of ['Record / version','Available UTC','Recorded status','Receipt age']){const th=document.createElement('th');th.scope='col';th.textContent=title;head.append(th);}
  const container=document.createElement('div');container.className='results-table-scroll';container.tabIndex=0;
  container.setAttribute('role','region');container.setAttribute('aria-label','Scrollable result columns');
  table.before(toolbar,this.summary,container);container.append(table);
  this.ages.setAttribute('aria-label','Receipt ages of displayed records');this.ages.id='receipt-ages';host.append(this.ages);
  this.search.maxLength=4096;this.render();
 }
 private matches(c:Context){const now=this.context();return !this.disposed&&now.projection===c.projection&&now.access===c.access;}
 resetWindow(){this.start=0;}
 render(){
  if(this.disposed)return;const c=this.context(),p=c.projection;
  if(this.binding!==p){this.binding=p;this.start=0;}
  this.rows.replaceChildren();this.ages.replaceChildren();this.indices=[];
  for(const control of [this.sort,this.descending,this.previous,this.next,this.reveal])control.disabled=true;
  this.caption.textContent='Results from the committed projection only.';
  if(!p){this.summary.textContent='No authorized result page is available.';this.rows.closest('table')!.removeAttribute('aria-rowcount');return;}
  try{
   const sort=this.sort.value as ResultSort;this.indices=resultOrder(p.rows,sort,this.descending.checked,p.cutoff,this.search.value);
   this.start=Math.min(this.start,Math.max(0,Math.floor((this.indices.length-1)/this.window)*this.window));
   const end=Math.min(this.start+this.window,this.indices.length),selected=c.selectedId;
   this.sort.disabled=false;this.descending.disabled=false;this.previous.disabled=this.start===0;this.next.disabled=end>=this.indices.length;
   this.rows.closest('table')!.setAttribute('aria-rowcount',String(this.indices.length+1));
   const keys=['record','usable','status','receipt-age'];
   for(const [i,head]of Array.from(this.rows.closest('table')!.querySelectorAll('th')).entries())
    head.setAttribute('aria-sort',keys[i]===sort?(this.descending.checked?'descending':'ascending'):'none');
   this.caption.textContent='Shown cutoff: '+p.cutoff+' · '+this.indices.length+' matching records from this '+p.rows.length+'-record page.';
   for(let position=this.start;position<end;position++){
    const row=p.rows[this.indices[position]],tr=document.createElement('tr');tr.dataset.id=row.id;
    tr.setAttribute('aria-rowindex',String(position+2));tr.setAttribute('aria-selected',String(row.id===selected));
    const title=document.createElement('td'),button=document.createElement('button');button.textContent=recordLabel(row);
    button.title=recordLabel(row);button.onclick=()=>{if(this.matches(c))this.select(row.id);};title.append(button);tr.append(title);
    for(const value of [row.availableAt??'Unknown',resultStatus(row),receiptAgeLabel(row,p.cutoff)]){
     const cell=document.createElement('td');cell.textContent=String(value);tr.append(cell);
    }this.rows.append(tr);
   }
   const scope=document.createElement('p');scope.textContent='Receipt age uses the original received clock and shown cutoff. It is not publisher age, freshness or source truth. Unknown, unsupported and after-cutoff clocks sort last in either direction.';
   this.ages.append(scope);
   const list=document.createElement('ul');
   for(const group of receiptGroups(p.rows,this.indices,p.cutoff)){
    const item=document.createElement('li');item.dataset.ageGroup=group.id;
    item.textContent=group.label+': '+group.recordIds.length+' records';list.append(item);
   }this.ages.append(list);
   const note=document.createElement('p');note.textContent='Counts include all matching records in this page, including rows outside the visible window. They do not count independent sources or recompute retained analytical denominators.'
    +(p.nextCursor?' More records exist outside this loaded page; their ages are not included.':'');this.ages.append(note);
   this.syncSelection(false);
  }catch(error){this.rows.replaceChildren();this.ages.replaceChildren();this.summary.textContent='Results unavailable · '+String(error);}
 }
 syncSelection(reveal=true){
  const c=this.context(),p=c.projection;if(!p||this.binding!==p||this.disposed)return;
  const position=this.indices.findIndex(i=>p.rows[i].id===c.selectedId);
  if(reveal&&position>=0&&(position<this.start||position>=this.start+this.window)){
   this.start=Math.floor(position/this.window)*this.window;this.render();return;
  }
  const end=Math.min(this.start+this.window,this.indices.length);
  this.summary.textContent=this.indices.length?`Rows ${this.start+1}–${end} of ${this.indices.length} matching records in the loaded page.`:'No matching records in the loaded page.';
  if(c.selectedId!==null){
   if(position<0)this.summary.textContent+=' The selected record is outside these filtered results; its identity is preserved.';
   else if(position<this.start||position>=end)this.summary.textContent+=' The selected record is outside this row window.';
  }
  this.reveal.disabled=position<0||position>=this.start&&position<end;
  for(const tr of this.rows.children)tr.setAttribute('aria-selected',String((tr as HTMLElement).dataset.id===c.selectedId));
 }
 dispose(){this.disposed=true;for(const button of [this.previous,this.next,this.reveal])button.onclick=null;this.sort.onchange=null;this.descending.onchange=null;this.rows.replaceChildren();this.ages.replaceChildren();}
}
