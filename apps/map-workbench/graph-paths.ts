import type {GraphPaths} from '../../contracts/retrieval/graph-paths.ts';
/** Fixed-size pages of literal paths; every visible relationship has a table row. */
export function renderGraphPaths(host:HTMLElement,graph:GraphPaths|null){
 const section=document.createElement('section');section.className='graph-paths';section.setAttribute('aria-label','Retained graph paths');
 const title=document.createElement('h3');title.textContent='Retained graph paths';section.append(title);host.append(section);
 const note=document.createElement('p');
 if(!graph){note.textContent='Graph paths are not included in this delivered artifact. No relationship absence can be inferred.';section.append(note);return;}
 note.textContent='Returned traversal paths only. Relation type, original direction and inferred/adjudicated status are not included here. A path does not establish ownership, a shipment or physical causation.';section.append(note);
 const scope=document.createElement('p');scope.textContent=`Snapshot: ${graph.snapshot} · Artifact: ${graph.artifact} · ${graph.total} returned paths across ${graph.groups.length} stages.`;section.append(scope);
 const label=document.createElement('label');label.textContent='Path stage';const select=document.createElement('select');label.append(select);
 graph.groups.forEach((g,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=`${g.stage} · ${g.status} · ${g.paths.length} paths`;select.append(option);});
 const controls=document.createElement('div'),previous=document.createElement('button'),next=document.createElement('button'),summary=document.createElement('p'),body=document.createElement('div');
 previous.textContent='Previous path page';next.textContent='Next path page';summary.setAttribute('role','status');
 controls.append(previous,next);section.append(label,controls,summary,body);let page=0;
 function render(){
  const focused=document.activeElement;
  const group=graph!.groups[Number(select.value)],start=page*16,end=Math.min(start+16,group.paths.length);
  previous.disabled=page===0;next.disabled=end>=group.paths.length;body.replaceChildren();
  summary.textContent=`${group.stage} · ${group.status} · ${group.paths.length?`Paths ${start+1}–${end} of ${group.paths.length}`:'No returned paths in this stage; this does not establish absence of relationships.'}`;
  for(let i=start;i<end;i++){
   const path=group.paths[i],detail=document.createElement('details'),heading=document.createElement('summary');
   heading.textContent=`Path ${i+1} · ${path.edges.length} traversed edges · state ${path.state}`;detail.append(heading);
   const table=document.createElement('table'),caption=document.createElement('caption');caption.textContent='Traversal order; exact record and edge revisions';table.append(caption);
   const head=document.createElement('thead'),line=document.createElement('tr'),rows=document.createElement('tbody');
   for(const text of ['Step','Record','Revision','Edge to next step','Edge revision']){const cell=document.createElement('th');cell.scope='col';cell.textContent=text;line.append(cell);}head.append(line);table.append(head,rows);
   path.records.forEach((r,j)=>{const row=document.createElement('tr');for(const text of [String(j+1),r.id,r.revision,path.edges[j]?.id??'End of path',path.edges[j]?.revision??'—']){const cell=document.createElement('td');cell.textContent=text;row.append(cell);}rows.append(row);});
   detail.append(table);
   const steps=document.createElement('ol');steps.className='graph-path-steps';steps.setAttribute('aria-label','Traversal order; exact record and edge revisions');
   path.records.forEach((r,j)=>{
    const step=document.createElement('li'),values=document.createElement('dl');
    for(const [label,value] of [['Record',r.id],['Revision',r.revision],['Edge to next step',path.edges[j]?.id??'End of path'],['Edge revision',path.edges[j]?.revision??'—']]){
     const name=document.createElement('dt'),text=document.createElement('dd');name.textContent=label;text.textContent=value;values.append(name,text);
    }
    step.append(values);steps.append(step);
   });
   detail.append(steps);body.append(detail);
  }
  if(focused===next&&next.disabled&&!previous.disabled)previous.focus();
  if(focused===previous&&previous.disabled&&!next.disabled)next.focus();
 }
 select.onchange=()=>{page=0;render();};previous.onclick=()=>{if(page>0){page--;render();}};next.onclick=()=>{if((page+1)*16<graph!.groups[Number(select.value)].paths.length){page++;render();}};render();
}
