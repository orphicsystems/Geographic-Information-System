/** Display contracts for retained numerical receipts; never an execution capability. */
import {jsonWire} from '../json-wire.ts';

export type ScientificScope={product:string;projectionRef:string;cutoff:string;inputCutoff:string};
export type ScientificSummary={
 occurrenceRef:string;occurrenceDigest:string;profile:'wls.retained-bench.v1'|'wls.retained-affine.v1';
 inputRef:string;operationId:string;executionId:string;executionDigest:string;
 nativeStatus:'completed'|'refused';disposition:'completed'|'refused'|'failed'|'cancelled'|'time-limited';
 scientificStatus:'accepted'|'held'|'refused'|null;resultRef:string|null;resultDigest:string|null;
 nativeReceiptRef:string|null;createdAt:string;availableAt:string;admittedAt:string;
};
export type ScientificHistory={purpose:string;entries:ScientificSummary[];limitations:string[]};
export type ScientificDetail=ScientificSummary&{
 parameters:Record<string,any>;output:Record<string,any>|null;
 refusal:Record<string,any>|null;workerReceipt:Record<string,any>|null;physicalAcceptance:'not-established';
};
const summaryFields=['occurrenceRef','occurrenceDigest','profile','inputRef','operationId','executionId',
 'executionDigest','nativeStatus','disposition','scientificStatus','resultRef','resultDigest','nativeReceiptRef',
 'createdAt','availableAt','admittedAt'];
const detailFields=['parameters','output','refusal','workerReceipt','physicalAcceptance'];
const limits={pins:16,occurrencesPerPin:8,totalOccurrences:64,pinBytes:32768,readCalls:2048,records:256,
 inputBytes:16777216,inventoryRows:10000,outputBytes:1048576,wallMs:8000,concurrency:2};
const fail=():never=>{throw Error('scientific_inspection_contract');};
function object(value:unknown):Record<string,any>{
 if(!value||typeof value!=='object'||Array.isArray(value)
  ||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();
 return value as Record<string,any>;
}
function exact(value:unknown,keys:string[]):Record<string,any>{
 const v=object(value);
 if(Reflect.ownKeys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)
   ||!('value' in Object.getOwnPropertyDescriptor(v,k)!)))fail();
 return v;
}
function text(v:unknown,max=256):string{
 if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')
  ||new TextEncoder().encode(v).length>max)fail();
 return v as string;
}
function hash(v:unknown){if(!/^sha256:[0-9a-f]{64}$/.test(text(v)))fail();}
export function retainedInstant(v:unknown,native=false):number{
 const s=text(v,64),match=s.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d:\d\d)$/);
 if(!match||Number(match[1].slice(0,4))<1||!Number.isFinite(Date.parse(s))||!native&&(match[5]?.length??0)>3
  ||Number(match[2])>23||Number(match[3])>59||Number(match[4])>59
  ||new Date(match[1]+'T00:00:00Z').toISOString().slice(0,10)!==match[1])fail();
 return Date.parse(s);
}
const instant=retainedInstant;
function envelope(value:unknown,scope:ScientificScope,detail:boolean){
 jsonWire(value); // Shared 1 MiB/depth/numeric/Unicode ingress bound.
 const v=exact(value,['schema','product','projectionRef','purpose','cutoff','inputCutoff',
  'association',detail?'entry':'entries','limitations','limits']);
 if(v.schema!==(detail?'wls.scientific-result-detail.v1':'wls.scientific-result-history.v1')
  ||!['materials','corridor','procurement'].includes(scope.product)
  ||Object.entries(scope).some(([key,want])=>v[key]!==want)||v.association!=='owner-configured'
  ||instant(v.inputCutoff)>instant(v.cutoff))fail();
 text(v.projectionRef);text(v.purpose);
 exact(v.limits,Object.keys(limits));
 if(Object.entries(limits).some(([key,want])=>v.limits[key]!==want)
  ||!Array.isArray(v.limitations)||v.limitations.length<1||v.limitations.length>8)fail();
 v.limitations.forEach((s:unknown)=>text(s,1024));
 return v;
}
function summary(value:unknown,cutoff:string,detail=false):ScientificSummary{
 const v=exact(value,[...summaryFields,...(detail?detailFields:[])]);
 for(const key of ['occurrenceRef','inputRef','operationId','executionId'])text(v[key]);
 for(const key of ['occurrenceDigest','executionDigest'])hash(v[key]);
 instant(v.createdAt,true);
 if(Math.max(instant(v.availableAt),instant(v.admittedAt))>instant(cutoff)
  ||!/^execution-[0-9a-f]{32}$/.test(v.executionId)||v.occurrenceRef!=='wls:ncp:'+v.executionId)fail();
 const affine=v.profile==='wls.retained-affine.v1';
 if(affine?v.operationId!=='cbsr.affine-exact.v1':
  v.profile!=='wls.retained-bench.v1'||!['bench.evaluate.v1','bench.verify-replay.v1'].includes(v.operationId))fail();
 if(v.nativeStatus==='completed'){
  if(v.disposition!=='completed'||!/^result-[0-9a-f]{32}$/.test(text(v.resultRef)))fail();
  hash(v.resultDigest);
  if(affine){
   if(!['accepted','held','refused'].includes(v.scientificStatus))fail();
   hash(v.nativeReceiptRef);
  }else{
   if(v.scientificStatus!==null)fail();
   if(v.operationId==='bench.evaluate.v1'){if(v.nativeReceiptRef!==null)fail();}
   else hash(v.nativeReceiptRef);
  }
 }else if(v.nativeStatus!=='refused'||!['refused','failed','cancelled','time-limited'].includes(v.disposition)
  ||v.resultRef!==null||v.resultDigest!==null||v.nativeReceiptRef!==null||v.scientificStatus!==null)fail();
 return Object.fromEntries(summaryFields.map(key=>[key,v[key]])) as ScientificSummary;
}
export function scientificSummary(value:unknown,cutoff:string):ScientificSummary{
 jsonWire(value);return summary(value,cutoff);
}
export function scientificHistory(value:unknown,scope:ScientificScope):ScientificHistory{
 const v=envelope(value,scope,false);
 if(!Array.isArray(v.entries)||v.entries.length>8)fail();
 const entries=v.entries.map((e:unknown)=>summary(e,scope.cutoff));
 if(new Set(entries.map((e:ScientificSummary)=>e.occurrenceRef)).size!==entries.length)fail();
 return {purpose:v.purpose,entries,limitations:[...v.limitations]};
}
export function scientificDetail(value:unknown,scope:ScientificScope,purpose:string,selected:ScientificSummary):ScientificDetail{
 const v=envelope(value,scope,true),s=summary(v.entry,scope.cutoff,true),e=v.entry;
 if(v.purpose!==purpose||summaryFields.some(key=>s[key as keyof ScientificSummary]!==selected[key as keyof ScientificSummary])
  ||e.physicalAcceptance!=='not-established')fail();
 object(e.parameters);
 if(s.nativeStatus==='refused'){
  object(e.refusal);text(e.refusal.code);text(e.refusal.message,4096);
  if(e.output!==null||e.workerReceipt!==null)fail();
 }else{
  const output=object(e.output);object(e.workerReceipt);
  if(e.refusal!==null)fail();
  if(s.profile==='wls.retained-affine.v1'){
   if(output.schema!=='cbsr.affine-exact-result.v1'||output.operation_id!==s.operationId
    ||output.status!==s.scientificStatus||output.result_id!==s.nativeReceiptRef
    ||output.source_binding_verification!=='caller_assertion_only')fail();
   const claims=exact(output.claims,['physical_validity','fault_isolation','evidence_admission','stability']);
   if(Object.values(claims).some(v=>v!==false))fail();
   object(output.request);object(output.candidate);
   for(const key of ['state_units','state_labels']){
    if(!Array.isArray(output.request[key])||output.request[key].length<1||output.request[key].length>16)fail();
    output.request[key].forEach((v:unknown)=>text(v));
   }
   text(output.request.frame_ref);
   if(s.scientificStatus==='accepted'){
    object(output.reconciled);
    if(!Array.isArray(output.correction)||output.correction.length<1||output.correction.length>16)fail();
   }
   if(s.scientificStatus!=='accepted'&&(output.correction!==null||output.reconciled!==null))fail();
  }else if(s.operationId==='bench.evaluate.v1'){
   if(output.claim_scope!=='declared-reference-numerical-evaluation-only')fail();
  }else if(output.verification_id!==s.nativeReceiptRef||output.outcome!=='indeterminate'
   ||output.independent!==false||!Array.isArray(output.checks)
   ||output.checks.find((c:any)=>c?.name==='numerical-replay')?.outcome!=='indeterminate')fail();
 }
 return {...s,parameters:e.parameters,output:e.output,refusal:e.refusal,
  workerReceipt:e.workerReceipt,physicalAcceptance:e.physicalAcceptance};
}
export function scientificStatus(entry:ScientificSummary):string{
 if(entry.nativeStatus!=='completed')return 'Computation '+entry.disposition+' · no scientific receipt';
 if(entry.profile==='wls.retained-affine.v1')return 'Computation completed · numerical receipt '+entry.scientificStatus;
 return entry.operationId==='bench.evaluate.v1'?'Computation completed · declared-reference evaluation':
  'Computation completed · replay binding check';
}
