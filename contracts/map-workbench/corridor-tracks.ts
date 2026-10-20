/** Presentation for original corridor events; no analytical execution. */
import {jsonWire} from '../json-wire.ts';
import {retainedInstant} from './scientific.ts';
export const corridorAxes=['eventAt','availableAt','effectiveFrom'] as const;
export type CorridorAxis=typeof corridorAxes[number];
export type TrackClock={raw:string|null;state:'known'|'unknown'|'unsupported';instant:number|null};
const fail=():never=>{throw Error('corridor_track_contract');};
const bytes=(s:string)=>new TextEncoder().encode(s);
function text(v:any,max=256,blank=false):string{
 if(typeof v!=='string'||!v.isWellFormed()||v.includes('\0')||bytes(v).length>max||!blank&&!v.trim())fail();return v;
}
function list(v:any,max=2048):any[]{if(!Array.isArray(v)||v.length>max)fail();return v;}
function refs(v:any,max=2048):string[]{
 const a=list(v,max).map(s=>text(s));if(new Set(a).size!==a.length)fail();return a;
}
function exact(v:any,keys:string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Reflect.ownKeys(v).length!==keys.length
  ||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)
   ||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();
}
/** Never fill an unknown clock with another clock, or normalize the raw label. */
export function trackClock(row:any,key:CorridorAxis|'publisherPublishedAt'|'receivedAt'|'admittedAt'|'effectiveTo'):TrackClock{
 const raw=row[key];if(raw===undefined||raw===null)return {raw:null,state:'unknown',instant:null};
 text(raw,256,true);
 try{return {raw,state:'known',instant:retainedInstant(raw)};}
 catch{return {raw,state:'unsupported',instant:null};}
}
export function corridorPayload(payload:any,inputCutoff:string){
 jsonWire(payload);
 exact(payload,['schema','cutoff','dispatchAt','direction','mode','events','applicableRefs','possibleMatchRefs','limitations']);
 if(payload.schema!=='wls.corridor-evidence.v1'||payload.cutoff!==inputCutoff)fail();
 const boundary=retainedInstant(inputCutoff),dispatch=retainedInstant(payload.dispatchAt);
 text(payload.direction);text(payload.mode);
 const events=list(payload.events),ids=new Set<string>();
 for(const row of events){
  if(!row||typeof row!=='object'||Array.isArray(row))fail();
  const id=text(row.id);if(ids.has(id))fail();ids.add(id);
  if(retainedInstant(row.availableAt)>boundary||retainedInstant(row.effectiveFrom)>dispatch)fail();
  if(row.effectiveTo!==undefined&&row.effectiveTo!==null&&retainedInstant(row.effectiveTo)<=dispatch)fail();
  if(!refs(row.routeNodes,256).length||!refs(row.modes,64).includes(payload.mode)
   ||![payload.direction,'both'].includes(text(row.direction)))fail();
  for(const key of ['eventAt','publisherPublishedAt','receivedAt','admittedAt'] as const)trackClock(row,key);
  for(const key of ['sourceId','effectiveEndKind','projectedStatus','supersedes','evidenceStatus','status'])
   if(row[key]!==undefined&&row[key]!==null)text(row[key]);
  for(const key of ['summary','commercialWait','travellerWait'])
   if(row[key]!==undefined&&row[key]!==null)text(row[key],16384,true);
 }
 const applicable=refs(payload.applicableRefs),possible=refs(payload.possibleMatchRefs);
 if([...applicable,...possible].some(id=>!ids.has(id))||possible.some(id=>applicable.includes(id)))fail();
 // Validate the declared lists; do not reconstruct them from a partial page.
 for(const row of events){
  if(applicable.includes(row.id)&&row.effectiveEndKind==='unknown')fail();
  if(possible.includes(row.id)&&row.effectiveEndKind!=='unknown')fail();
  if((applicable.includes(row.id)||possible.includes(row.id))&&row.projectedStatus==='superseded')fail();
 }
 list(payload.limitations,16).forEach(s=>text(s,4096));
 return payload;
}
const compare=(a:string,b:string)=>{
 const x=bytes(a),y=bytes(b);
 for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]-y[i];
 return x.length-y.length;
};
/** Chronological presentation only; original source objects and lists stay intact. */
export function corridorTracks(payload:any,axis:CorridorAxis='eventAt'){
 if(!corridorAxes.includes(axis))fail();corridorPayload(payload,payload.cutoff);
 const applicable=new Set(payload.applicableRefs),possible=new Set(payload.possibleMatchRefs);
 return payload.events.map((original:any)=>({
  original,clock:trackClock(original,axis),
  classification:applicable.has(original.id)?'listed-applicable':possible.has(original.id)?'listed-possible':'not-listed',
 })).sort((a:any,b:any)=>{
  const x=a.clock.instant,y=b.clock.instant;
  return x===null&&y!==null?1:y===null&&x!==null?-1:x!==null&&y!==null&&x!==y?x-y:compare(a.original.id,b.original.id);
 });
}
