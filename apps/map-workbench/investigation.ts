/** Display-only joins. No arithmetic analysis, identity merge or job execution. */
export function contextRows(projection:any){
 if(!projection||!Array.isArray(projection.rows)||projection.rows.length>100)throw Error('bounded-projection-required');
 return projection.rows.map((r:any)=>({id:r.id,reported:r.summary??r.title??r.id,
  entity:r.identity?`${r.identity.namespace}:${r.identity.providerKey} · ${r.identity.resolution}`:'Unknown',
  material:r.material??null,classification:r.classification??null,region:r.region??null,period:r.period??null,
  value:r.value??r.assertion?.value??null,unit:r.unit??r.assertion?.unit??null,
  procedure:r.procedureId??null,lot:r.lotId??null,version:r.version??r.versionId??r.noticeVersion??null,
  specification:r.specification??null,deadline:r.deadline??null,language:r.language??r.originalLanguage??null,status:r.status??null,
  changedNotice:r.changedNoticeIdentifier??null,revisionReviews:r.revisionDecisionRefs??[],
  direction:r.direction??null,modes:r.modes??[],event:r.eventAt??r.assertion?.clocks?.event?.value??null,
  received:r.receivedAt??r.assertion?.clocks?.received?.value??null,available:r.availableAt??null,
  supports:(r.assertion?.support??r.support??[]).map((s:any)=>({ref:s.artifactRef??s.artifactDigest??s.digest,text:s.exactText})),
  limitations:r.limitations??[],supersedes:r.supersedes??null}));
}
export function compareProjections(before:any,after:any){
 const product=(p:any)=>p.parameters?.find((x:any)=>x.name==='product')?.value??p.product;
 if(product(before)!==product(after)||before.dataMode!==after.dataMode)throw Error('comparison-scope-mismatch');
 const old=contextRows(before),current=contextRows(after),changes:any[]=[];
 const fields=['reported','specification','deadline','status','version','changedNotice','revisionReviews','direction','modes','value','unit','period','classification'];
 for(const row of current){
  const prior=old.find((r:any)=>r.id===row.id)||old.find((r:any)=>r.id===row.supersedes);
  if(!prior){changes.push({kind:'added',id:row.id,previousId:null,fields:[],beforeSupport:[],afterSupport:row.supports});continue;}
  const changed=fields.filter(k=>JSON.stringify((row as any)[k])!==JSON.stringify((prior as any)[k])).map(k=>({field:k,before:(prior as any)[k],after:(row as any)[k]}));
  if(changed.length)changes.push({kind:'changed',id:row.id,previousId:prior.id,fields:changed,beforeSupport:prior.supports,afterSupport:row.supports});
 }
 for(const row of old)if(!current.some((r:any)=>r.id===row.id||r.supersedes===row.id))changes.push({kind:'removed',id:row.id,previousId:row.id,fields:[],beforeSupport:row.supports,afterSupport:[]});
 return {before:{projection:before.id,cutoff:before.cutoff,inputCutoff:before.inputCutoff??null},after:{projection:after.id,cutoff:after.cutoff,inputCutoff:after.inputCutoff??null},changes,
  limitation:'Only exact IDs and explicit predecessor links are paired. Equal names do not establish identity or scientific comparability.'};
}
export function renderInvestigation(host:HTMLElement,projection:any,onSelect:(id:string)=>void){
 host.replaceChildren();if(!projection)return;
 const rows=contextRows(projection),product=projection.parameters?.find((p:any)=>p.name==='product')?.value??projection.product;
 const title=document.createElement('h2');title.textContent='Linked '+product+' investigation';host.append(title);
 const note=document.createElement('p');note.textContent='Reported fields and exact evidence; missing fields remain unknown. No supplier or route relationship is inferred.';host.append(note);
 const table=document.createElement('table'),head=document.createElement('thead'),tr=document.createElement('tr'),body=document.createElement('tbody');
 const columns=product==='materials'?['material','classification','region','period','value','unit']:product==='procurement'?['procedure','lot','version','language','status','specification','deadline']:['direction','modes','event','received','available'];
 for(const label of ['Record',...columns]){const th=document.createElement('th');th.scope='col';th.textContent=label;tr.append(th);}head.append(tr);table.append(head,body);
 for(const r of rows){const line=document.createElement('tr'),cell=document.createElement('td'),button=document.createElement('button');button.textContent=r.reported;button.onclick=()=>onSelect(r.id);cell.append(button);line.append(cell);
  for(const key of columns){const td=document.createElement('td'),v=(r as any)[key];td.textContent=v===null||v===undefined||Array.isArray(v)&&!v.length?'Unknown':Array.isArray(v)?v.join(', '):String(v);line.append(td);}body.append(line);
 }
 host.append(table);
 const graph=document.createElement('details'),label=document.createElement('summary');label.textContent='Record → exact source evidence graph (table alternative)';graph.append(label);
 for(const r of rows){const p=document.createElement('p'),b=document.createElement('button');b.textContent=r.id;b.onclick=()=>onSelect(r.id);p.append(b,document.createTextNode(' → '+(r.supports.map((s:any)=>s.ref).join(', ')||'support unavailable')));graph.append(p);}host.append(graph);
}
