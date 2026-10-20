/** Read-only terminal inspection. These values never authorize execution. */
export type ExecutionScope={product:string;projectionRef:string;cutoff:string;inputCutoff:string};
export type ExecutionSummary={
 occurrenceRef:string;occurrenceDigest:string;operationId:string;executionId:string;executionDigest:string;
 nativeStatus:'completed'|'refused';disposition:'completed'|'refused'|'failed'|'cancelled'|'time-limited';
 createdAt:string;availableAt:string;admittedAt:string;inputRefs:string[];resultRef:string|null;resultDigest:string|null;currentProjection:boolean;
};
export type ExecutionDetail=ExecutionSummary&{
 parameters:Record<string,unknown>;runtime:Record<string,unknown>|null;refusal:{code:string;message:string}|null;
 resourcePolicy:Record<string,unknown>|null;workerReceipt:Record<string,unknown>|null;output:unknown;
 progress:{kind:'terminal';fraction:null};evidenceId:string;runId:string;physicalAcceptance:'not-established';
};
const object=(v:unknown):Record<string,any>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('execution_inspection_contract');return v as Record<string,any>;};
const text=(v:unknown,max=256):string=>{if(typeof v!=='string'||!v||v.length>max||v.includes('\0'))throw Error('execution_inspection_text');return v;};
const hash=(v:unknown)=>{if(!/^sha256:[a-f0-9]{64}$/.test(text(v)))throw Error('execution_inspection_digest');};
const time=(v:unknown)=>{const t=text(v,64);if(!/^\d{4}-\d\d-\d\dT.*(?:Z|\+00:00)$/.test(t)||!Number.isFinite(Date.parse(t)))throw Error('execution_inspection_time');};
const operations:Record<string,string>={corridor:'wls.corridor-evidence.v1',materials:'wls.material-exposure.v1',procurement:'wls.procurement-revisions.v1'};
function scope(value:unknown,expected:ExecutionScope,schema:string){
 const v=object(value);if(v.schema!==schema||Object.entries(expected).some(([k,x])=>v[k]!==x)||!operations[expected.product])throw Error('execution_inspection_view_binding');
 if(!Array.isArray(v.limitations)||v.limitations.length>8||v.limitations.some((s:unknown)=>typeof s!=='string'||s.length>1024))throw Error('execution_inspection_limitations');
 return v;
}
function summary(value:unknown,product:string):ExecutionSummary{
 const v=object(value);for(const key of ['occurrenceRef','executionId','operationId'])text(v[key]);
 for(const key of ['occurrenceDigest','executionDigest'])hash(v[key]);
 for(const key of ['createdAt','availableAt','admittedAt'])time(v[key]);
 if(v.operationId!==operations[product]||!/^execution-[a-f0-9]{32}$/.test(v.executionId)||v.occurrenceRef!=='wls:ncp:'+v.executionId
  ||typeof v.currentProjection!=='boolean'||!Array.isArray(v.inputRefs)||!v.inputRefs.length||v.inputRefs.length>132||new Set(v.inputRefs).size!==v.inputRefs.length)throw Error('execution_inspection_identity');
 v.inputRefs.forEach((s:unknown)=>text(s));
 if(v.nativeStatus==='completed'){
  if(v.disposition!=='completed'||!/^result-[a-f0-9]{32}$/.test(text(v.resultRef)))throw Error('execution_inspection_result');hash(v.resultDigest);
 }else if(v.nativeStatus!=='refused'||!['refused','failed','cancelled','time-limited'].includes(v.disposition)||v.resultRef!==null||v.resultDigest!==null)throw Error('execution_inspection_outcome');
 return Object.fromEntries(['occurrenceRef','occurrenceDigest','operationId','executionId','executionDigest','nativeStatus','disposition','createdAt','availableAt','admittedAt','inputRefs','resultRef','resultDigest','currentProjection'].map(k=>[k,v[k]])) as ExecutionSummary;
}
export function executionHistory(value:unknown,expected:ExecutionScope):{entries:ExecutionSummary[];limitations:string[]}{
 const v=scope(value,expected,'wls.product-execution-history.v1');
 if(!Array.isArray(v.entries)||!v.entries.length||v.entries.length>16)throw Error('execution_inspection_history_budget');
 const entries=v.entries.map((e:unknown)=>summary(e,expected.product));
 if(new Set(entries.map((e:ExecutionSummary)=>e.occurrenceRef)).size!==entries.length||entries.filter((e:ExecutionSummary)=>e.currentProjection).length!==1)throw Error('execution_inspection_history_binding');
 return {entries,limitations:v.limitations};
}
export function executionDetail(value:unknown,expected:ExecutionScope,selected:ExecutionSummary):ExecutionDetail{
 const v=scope(value,expected,'wls.product-execution-detail.v1'),e=object(v.entry),s=summary(e,expected.product);
 if(JSON.stringify(s)!==JSON.stringify(selected))throw Error('execution_inspection_history_changed');
 object(e.parameters);text(e.evidenceId);text(e.runId);
 if(e.runtime!==null)object(e.runtime);
 if(e.progress?.kind!=='terminal'||e.progress?.fraction!==null||e.physicalAcceptance!=='not-established')throw Error('execution_inspection_progress');
 if(s.nativeStatus==='refused'){
  const refusal=object(e.refusal);text(refusal.code);text(refusal.message,4096);
  if(e.workerReceipt!==null||e.resourcePolicy!==null||e.output!==null)throw Error('execution_inspection_absent_receipt');
 }else{if(e.refusal!==null)throw Error('execution_inspection_refusal');object(e.resourcePolicy);object(e.workerReceipt);}
 return {...s,parameters:e.parameters,runtime:e.runtime,refusal:e.refusal,resourcePolicy:e.resourcePolicy,workerReceipt:e.workerReceipt,output:e.output,progress:e.progress,evidenceId:e.evidenceId,runId:e.runId,physicalAcceptance:e.physicalAcceptance} as ExecutionDetail;
}
