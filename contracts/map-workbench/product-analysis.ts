/** Presentation of original product results. No analytical calculation or admission. */
import {jsonWire} from '../json-wire.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';

const fail=():never=>{throw Error('product_analysis_contract');};
function object(v:any){if(!v||typeof v!=='object'||Array.isArray(v))fail();return v;}
function exact(v:any,keys:string[]){
 object(v);if(Reflect.ownKeys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)
   ||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();return v;
}
function string(v:any,max=256,empty=false):string{
 if(typeof v!=='string'||!empty&&!v.trim()||!v.isWellFormed()||v.includes('\0')
  ||new TextEncoder().encode(v).length>max)fail();return v;
}
function array(v:any,max=2048):any[]{if(!Array.isArray(v)||v.length>max)fail();return v;}
function strings(v:any,max=2048,unique=false){
 const a=array(v,max).map(x=>string(x));if(unique&&new Set(a).size!==a.length)fail();return a;
}
function rational(v:any,unit=false):[string,string]{
 const s=string(v),m=s.match(/^(0|[1-9][0-9]*)(?:\/([1-9][0-9]*))?$/);if(!m)fail();
 const n=m![1],d=m![2]??'1';if(unit&&(n.length>d.length||n.length===d.length&&n>d))fail();return[n,d];
}
/** Approximate drawing only; original exact text is always shown. */
export function shareBar(v:unknown):number|null{
 if(v===null)return null;const[n,d]=rational(v,true);
 return n.length>15||d.length>15?null:Number(n)/Number(d);
}
function support(v:any){
 for(const s of array(v,32)){object(s);string(s.exactText,16384,true);}
}
function version(v:any,cutoff:string,identity:any[]){
 object(v);string(v.id);string(v.status);
 for(const k of ['providerId','procedureId','lotId'])if(v[k]!==null)string(v[k],256,true);
 if(v.supersedes!==null)string(v.supersedes);
 if(v.specification!==null)string(v.specification,16384,true);
 if(v.deadline!==null)retainedInstant(v.deadline);
 strings(v.capabilities,64);support(v.support);
 if(retainedInstant(v.availableAt)>retainedInstant(cutoff))fail();
 if(v.providerId!==identity[0]||(v.procedureId||'')!==identity[1]||(v.lotId||'')!==identity[2])fail();
}
export function productAnalysis(value:unknown,scope:ScientificScope):any{
 jsonWire(value);
 const v=exact(value,['schema','product','projectionRef','cutoff','inputCutoff','executionRef',
  'resultRef','payload','coverage','physicalAcceptance']);
 if(v.schema!=='wls.analysis-context.v1'||Object.entries(scope).some(([k,w])=>v[k]!==w)
  ||!['materials','corridor','procurement'].includes(scope.product)||v.physicalAcceptance!=='not-established'
  ||retainedInstant(v.inputCutoff)>retainedInstant(v.cutoff)
  ||!/^wls:ncp:execution-[0-9a-f]{32}$/.test(string(v.executionRef))
  ||!/^result-[0-9a-f]{32}$/.test(string(v.resultRef)))fail();
 string(v.projectionRef);object(v.coverage);string(v.coverage.state);string(v.coverage.reason,4096);
 const p=object(v.payload);
 if(scope.product==='materials'){
  exact(p,['schema','material','classification','period','unit','observedTotal','coverage','denominator',
   'regions','hhi','unresolved','inputRefs','limitations']);
  if(p.schema!=='wls.material-exposure.v1'||p.denominator!=='sum of unsuppressed selected regional values'
   ||!['partial','unavailable','observed-selected-scope'].includes(p.coverage))fail();
  for(const k of ['material','classification','period','unit'])string(p[k]);
  if(p.observedTotal!==null)rational(p.observedTotal);
  if(p.hhi!==null)rational(p.hhi,true);
  const regions=array(p.regions,256),seen=new Set();
  for(const r of regions){
   exact(r,['region','value','share']);string(r.region);rational(r.value);
   if(r.share!==null)rational(r.share,true);
   if(seen.has(r.region))fail();seen.add(r.region);
  }
  const refs=strings(p.inputRefs,2048,true),unresolved=strings(p.unresolved,2048,true);
  if(unresolved.some(r=>!refs.includes(r)))fail();
  if(!regions.length&&(p.observedTotal!==null||p.hhi!==null||p.coverage!=='unavailable')
   ||regions.length&&(p.observedTotal===null||p.coverage==='unavailable')
   ||p.observedTotal==='0'&&(p.hhi!==null||regions.some(r=>r.share!==null))
   ||p.observedTotal!==null&&p.observedTotal!=='0'&&(p.hhi===null||regions.some(r=>r.share===null)))fail();
  array(p.limitations,16).forEach(x=>string(x,4096));
 }else if(scope.product==='procurement'){
  exact(p,['schema','cutoff','opportunities']);
  if(p.schema!=='wls.procurement-revisions.v1'||p.cutoff!==scope.inputCutoff)fail();
  const identities=new Set(),refs=new Set();let count=0;
  for(const o of array(p.opportunities,256)){
   const unresolved=['revision-gap','revision-conflict'].includes(o.status);
   exact(o,['identity','status','actionable','versions','diff',...(unresolved?[]:['matchedCapabilities','limitations'])]);
   const id=array(o.identity,3);if(id.length!==3)fail();
   if(id[0]!==null)string(id[0],256,true);string(id[1],256,true);string(id[2],256,true);
   if(identities.has(JSON.stringify(id)))fail();identities.add(JSON.stringify(id));
   string(o.status);if(typeof o.actionable!=='boolean'||unresolved&&o.actionable)fail();
   const versions=array(o.versions);if(!versions.length||(count+=versions.length)>2048)fail();
   for(const row of versions){version(row,scope.inputCutoff,id);if(refs.has(row.id))fail();refs.add(row.id);}
   const diffs=array(o.diff,3),fields=new Set();
   if(unresolved&&diffs.length)fail();
   for(const d of diffs){
    exact(d,['field','old','new','oldSupport','newSupport']);
    if(!['specification','deadline','status'].includes(d.field)||fields.has(d.field))fail();fields.add(d.field);
    for(const k of ['old','new'])if(d[k]!==null)string(d[k],16384,true);
    support(d.oldSupport);support(d.newSupport);
   }
   if(!unresolved){strings(o.matchedCapabilities,64);array(o.limitations,16).forEach(x=>string(x,4096));}
  }
 }else{
  if(p.schema!=='wls.corridor-evidence.v1'||p.cutoff!==scope.inputCutoff)fail();
  array(p.events);strings(p.applicableRefs,2048,true);strings(p.possibleMatchRefs,2048,true);
  array(p.limitations,16).forEach(x=>string(x,4096));
 }
 return v;
}
/** Link only exact retained input identities within the committed displayed rows. */
export function materialSelection(payload:any,region:string,rows:any[]):string[]{
 const refs=new Set(payload.inputRefs);
 return rows.filter(r=>refs.has(r.id)&&r.region===region&&r.material===payload.material
  &&r.classification===payload.classification&&r.period===payload.period&&r.unit===payload.unit).map(r=>r.id);
}
