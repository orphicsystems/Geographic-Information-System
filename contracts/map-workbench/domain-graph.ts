/** Display original, scoped graph records. No graph inference or time adjudication. */
import {jsonWire} from '../json-wire.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';
export const graphLimits={pins:16,nodes:32,relations:64,reviews:32,totalRoots:256,pinBytes:65536,
 readCalls:8192,records:512,inputBytes:16777216,inventoryRows:10000,outputBytes:1048576,
 detailBytes:32768,depth:32,wallMs:8000,concurrency:2} as const;
const descriptorKeys=['id','kind','digest','availableAt','admittedAt','inputRefs','sourceId'];
const common=['schema','product','projectionRef','purpose','inputCutoff','cutoff','association','limitations','limits'];
const fail=():never=>{throw Error('domain-graph-contract');};
function exact(v:any,keys:string[]):any{
 if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))
  ||Reflect.ownKeys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();
 return v;
}
function text(v:any,max=256,empty=false):string{
 if(typeof v!=='string'||!empty&&!v.trim()||!v.isWellFormed()||v.includes('\0')
  ||new TextEncoder().encode(v).length>max)fail();return v;
}
function array(v:any,max:number):any[]{if(!Array.isArray(v)||v.length>max)fail();return v;}
function refs(v:any,max=128):string[]{const a=array(v,max).map(x=>text(x));if(new Set(a).size!==a.length)fail();return a;}
function interval(v:any,required=false){
 if(v.effectiveFrom===null){if(required||v.effectiveTo!==null)fail();}
 else if(v.effectiveTo!==null&&retainedInstant(v.effectiveTo)<=retainedInstant(v.effectiveFrom))fail();
 else retainedInstant(v.effectiveFrom);
}
function descriptor(v:any,cutoff:string,extra:string[]=[]){
 exact(v,[...descriptorKeys,...extra]);for(const k of ['id','kind'])text(v[k]);
 if(!/^sha256:[a-f0-9]{64}$/.test(text(v.digest)))fail();
 for(const k of ['availableAt','admittedAt'])if(retainedInstant(v[k])>retainedInstant(cutoff))fail();
 refs(v.inputRefs);if(v.sourceId!==null)text(v.sourceId);return v;
}
function sameDescriptor(a:any,b:any){
 if(!b||descriptorKeys.some(k=>jsonWire(a[k])!==jsonWire(b[k])))fail();
}
function envelope(v:any,s:ScientificScope){
 jsonWire(v);
 if(Object.entries(s).some(([k,w])=>v[k]!==w)||!['materials','corridor','procurement'].includes(s.product)
  ||v.association!=='owner-configured'||retainedInstant(v.inputCutoff)>retainedInstant(v.cutoff))fail();
 text(v.projectionRef);text(v.purpose);array(v.limitations,16).forEach(x=>text(x,4096));
 exact(v.limits,Object.keys(graphLimits));
 if(Object.entries(graphLimits).some(([k,w])=>v.limits[k]!==w))fail();
}
export function domainGraph(value:unknown,scope:ScientificScope):any{
 const v=exact(value,[...common,'timeMode','effectiveAt','activeAdjudication','nodes','relations','reviewHistory','records','dependencies']);
 envelope(v,scope);
 if(v.schema!=='wls.domain-graph.v1'||v.timeMode!=='system-available-as-of'||v.effectiveAt!==null||v.activeAdjudication!=='not-evaluated')fail();
 const records=new Map<string,any>();
 for(const r of array(v.records,512)){descriptor(r,v.cutoff);if(records.has(r.id))fail();records.set(r.id,r);}
 for(const r of records.values())if(r.inputRefs.some((id:string)=>!records.has(id)))fail();
 const roots=new Set<string>(),nodes=new Map<string,any>(),edges=new Map<string,any>(),reviews=new Map<string,any>();
 const root=(r:any,kind:string,extra:string[])=>{
  descriptor(r,v.cutoff,extra);sameDescriptor(r,records.get(r.id));
  if(r.kind!==kind||roots.has(r.id))fail();roots.add(r.id);
 };
 for(const n of array(v.nodes,32)){
  root(n,'wls:retrieval-node',['nodeType','text','effectiveFrom','effectiveTo']);
  text(n.nodeType);text(n.text,4096);interval(n);if(!n.inputRefs.length)fail();nodes.set(n.id,n);
 }
 for(const e of array(v.relations,64)){
  root(e,'wls:retrieval-relation',['sourceRef','targetRef','relationType','effectiveFrom','effectiveTo','inferenceBasis','reviewRefs']);
  for(const r of [e.sourceRef,e.targetRef])if(!nodes.has(r)||!e.inputRefs.includes(r))fail();
  text(e.relationType);interval(e);refs(e.reviewRefs,32);if(e.inferenceBasis!=='not-recorded')fail();edges.set(e.id,e);
 }
 for(const r of array(v.reviewHistory,32)){
  root(r,'wls:review-decision',['scopeKey','status','authority','reason','authoredAt','inputCutoff','effectiveFrom','effectiveTo','evidenceRefs','supersedesRefs','relationRefs','physicalTruthAttested']);
  for(const k of ['scopeKey','authority'])text(r[k]);text(r.reason,4096);interval(r,true);
  if(!['accepted','rejected'].includes(r.status)||r.physicalTruthAttested!==false
   ||retainedInstant(r.authoredAt)!==retainedInstant(r.availableAt)||retainedInstant(r.authoredAt)!==retainedInstant(r.admittedAt)
   ||retainedInstant(r.inputCutoff)>retainedInstant(r.authoredAt))fail();
  refs(r.evidenceRefs,32);refs(r.supersedesRefs,32);refs(r.relationRefs,64);
  if(!r.evidenceRefs.length||!r.relationRefs.length||jsonWire(r.inputRefs)!==jsonWire([...r.evidenceRefs,...r.supersedesRefs]))fail();
  for(const id of [...r.evidenceRefs,...r.supersedesRefs]){
   const record=records.get(id);if(!record||Math.max(retainedInstant(record.availableAt),retainedInstant(record.admittedAt))>retainedInstant(r.inputCutoff))fail();
  }
  if(r.relationRefs.some((id:string)=>!edges.has(id)||!r.evidenceRefs.includes(id)||!edges.get(id).reviewRefs.includes(r.id)))fail();
  reviews.set(r.id,r);
 }
 for(const e of edges.values())if(e.reviewRefs.some((id:string)=>!reviews.has(id)||!reviews.get(id).relationRefs.includes(e.id)))fail();
 for(const r of reviews.values())for(const id of r.supersedesRefs){
  if(records.get(id)?.kind!=='wls:review-decision'||reviews.has(id)&&reviews.get(id).scopeKey!==r.scopeKey)fail();
 }
 const dependencies=new Map<string,Set<string>>();
 for(const d of array(v.dependencies,8192)){
  exact(d,['from','to','role']);
  if(d.role!=='document-input'||!records.has(d.from)||!records.has(d.to)||d.from===d.to)fail();
  const seen=dependencies.get(d.from)??new Set();if(seen.has(d.to))fail();seen.add(d.to);dependencies.set(d.from,seen);
 }
 for(const r of records.values())if(r.inputRefs.some((id:string)=>!dependencies.get(r.id)?.has(id)))fail();
 const done=new Set<string>(),active=new Set<string>();
 const visit=(id:string,depth:number)=>{if(depth>32||active.has(id))fail();if(done.has(id))return;
  active.add(id);for(const to of dependencies.get(id)??[])visit(to,depth+1);active.delete(id);done.add(id);};
 for(const id of roots)visit(id,0);
 if(done.size!==records.size)fail();
 return v;
}
export function graphRecord(value:unknown,scope:ScientificScope,graph:any,ref:string):any{
 domainGraph(graph,scope);
 const v=exact(value,[...common,'record','content']);envelope(v,scope);
 if(v.schema!=='wls.domain-graph-record.v1'||v.purpose!==graph.purpose)fail();
 descriptor(v.record,v.cutoff);if(v.record.id!==ref)fail();
 sameDescriptor(v.record,graph.records.find((r:any)=>r.id===ref));
 const c=exact(v.content,['encoding','value','complete','byteLength','reason']);
 if(!Number.isSafeInteger(c.byteLength)||Object.is(c.byteLength,-0)||c.byteLength<0||c.byteLength>1048576)fail();
 if(c.complete===true){
  if(c.byteLength>32768||c.reason!==null)fail();
  if(c.encoding==='utf-8'){
   text(c.value,32768,true);
   if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(c.value)||new TextEncoder().encode(c.value).length!==c.byteLength)fail();
  }else if(c.encoding!=='hex'||typeof c.value!=='string'||!/^(?:[0-9a-f]{2})*$/.test(c.value)||c.value.length!==2*c.byteLength)fail();
 }else if(c.complete!==false||c.byteLength<=32768||c.encoding!==null||c.value!==null)fail();
 else text(c.reason,4096);
 return v;
}
/** Called before rendering complete original content, including its retained byte digest. */
export async function verifyGraphContent(detail:any):Promise<void>{
 const c=detail.content;if(!c.complete)return;
 const bytes=c.encoding==='utf-8'?new TextEncoder().encode(c.value):Uint8Array.from(c.value.match(/../g)??[],(x:string)=>parseInt(x,16));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(detail.record.digest!=='sha256:'+digest)fail();
}
