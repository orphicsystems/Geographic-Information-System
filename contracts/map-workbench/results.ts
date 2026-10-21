/** Presentation over one original bounded page; never a freshness or coverage judgment. */
import {mapTime} from './time.ts';
import {semanticTextMatch} from './semantic-filter.ts';
export type ResultSort='record'|'status'|'usable'|'receipt-age';
export const resultSorts:ResultSort[]=['record','status','usable','receipt-age'];
export const ageGroups=['under-hour','hour-day','day-week','week-plus','unknown','unsupported','after-cutoff'] as const;
export type AgeGroup=typeof ageGroups[number];
export const ageLabels:Record<AgeGroup,string>={
 'under-hour':'Received less than 1 hour before cutoff','hour-day':'Received 1 hour to less than 1 day before cutoff',
 'day-week':'Received 1 day to less than 7 days before cutoff','week-plus':'Received 7 days or more before cutoff',
 unknown:'Receipt time unknown',unsupported:'Receipt time unsupported', 'after-cutoff':'Receipt time after cutoff',
};
export function utcMillis(value:unknown):number|null{
 try{return Date.parse(mapTime(value,true));}catch{return null;}
}
const known=(value:unknown):string|null=>typeof value==='string'&&value.trim()&&value!=='unknown'?value:null;
export function recordLabel(row:any):string{return known(row.title)??known(row.summary)??known(row.id)??'unknown';}
export function resultStatus(row:any):string{return known(row.status)??known(row.evidenceStatus)??'unknown';}
export function receiptAge(row:any,cutoff:string):{group:AgeGroup;milliseconds:number|null;received:string|null}{
 const value=row.assertion?.clocks?.received?.value,received=typeof value==='string'?value:null;
 if(value===null||value===undefined)return {group:'unknown',milliseconds:null,received};
 const at=utcMillis(value),boundary=utcMillis(cutoff);
 if(at===null||boundary===null)return {group:'unsupported',milliseconds:null,received};
 const milliseconds=boundary-at;
 const group=milliseconds<0?'after-cutoff':milliseconds<3600000?'under-hour':milliseconds<86400000?'hour-day':milliseconds<604800000?'day-week':'week-plus';
 return {group,milliseconds,received};
}
export function receiptAgeLabel(row:any,cutoff:string):string{
 const age=receiptAge(row,cutoff),n=age.milliseconds;
 if(n===null)return age.group==='unknown'?'unknown':'unsupported';
 if(n<0)return 'after cutoff';
 const seconds=Math.floor(n/1000)%60,fraction=n%1000;
 return `${Math.floor(n/3600000)}h ${Math.floor(n/60000)%60}m ${seconds}${fraction?'.'+String(fraction).padStart(3,'0'):''}s`;
}
/** Rust String ordering and this comparator both use original UTF-8 bytes. */
function compareText(a:string,b:string):number{
 const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);
 for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]-y[i];return x.length-y.length;
}
export function resultOrder(rows:any[],sort:ResultSort,descending:boolean,cutoff:string,query=''):number[]{
 if(!Array.isArray(rows)||rows.length>100||!resultSorts.includes(sort)||typeof descending!=='boolean'
  ||typeof query!=='string'||!query.isWellFormed()||new TextEncoder().encode(query).length>4096||utcMillis(cutoff)===null)
  throw Error('results-display-scope');
 const ids=new Set<string>();
 for(const row of rows){
  if(!row||typeof row.id!=='string'||!row.id.trim()||!row.id.isWellFormed()||row.id.includes('\0')
   ||new TextEncoder().encode(row.id).length>256||ids.has(row.id))throw Error('results-display-identity');
  ids.add(row.id);
 }
 const indices=rows.map((_,i)=>i).filter(i=>semanticTextMatch(recordLabel(rows[i]), rows[i].id, query));
 const key=(row:any):string|number|null=>{
  if(sort==='record')return known(recordLabel(row));
  if(sort==='status')return known(resultStatus(row));
  if(sort==='usable')return utcMillis(row.availableAt);
  const age=receiptAge(row,cutoff).milliseconds;return age!==null&&age>=0?age:null;
 };
 indices.sort((i,j)=>{
  const a=key(rows[i]),b=key(rows[j]);
  const order=a===null?(b===null?0:1):b===null?-1:(typeof a==='string'&&typeof b==='string'?compareText(a,b):Number(a)-Number(b))*(descending?-1:1);
  return order||compareText(rows[i].id,rows[j].id);
 });return indices;
}
export function receiptGroups(rows:any[],indices:number[],cutoff:string):Array<{id:AgeGroup;label:string;recordIds:string[]}>{
 if(rows.length>100||indices.length>rows.length||new Set(indices).size!==indices.length
  ||indices.some(i=>!Number.isSafeInteger(i)||i<0||i>=rows.length)||utcMillis(cutoff)===null)throw Error('receipt-age-display-scope');
 return ageGroups.map(id=>({id,label:ageLabels[id],recordIds:indices.filter(i=>receiptAge(rows[i],cutoff).group===id).map(i=>rows[i].id)}));
}
