/** The canonical read/compute/write path. Setup is local and explicitly authorized.
 * These functions are not exposed to browser credentials or the read-only MCP.
 */
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha,documentRequest} from '../../adapters/persistent-ledger.mjs';
import {parseTime} from '../query-api/query.mjs';
import {permitsPurposes} from './access.mjs';
const root=resolve(import.meta.dirname,'../..');
const now=()=>new Date().toISOString();
const nativeWires=new WeakMap();
function nativeReopenWire(bytes,action='reopen-retained'){
 if(!['reopen-retained','inspect-product-occurrence','inspect-spatial-source-occurrence','inspect-bench-occurrence','inspect-affine-occurrence'].includes(action))throw Error('RETAINED_READ_ACTION');
 const wire=Buffer.concat([Buffer.from('{"action":"'+action+'","occurrence":'),bytes,Buffer.from('}')]);
 parseStrict(wire.toString('utf8'));return wire;
}
export function pipelineBytes(value){const wire=nativeWires.get(value);if(!wire)throw Error('NATIVE_PIPELINE_BYTES_UNAVAILABLE');return Buffer.from(wire);}
export function pipelineCall(request,{signal,timeoutMs=20000,retainedOccurrence=null}={}){
 let raw;
 if(retainedOccurrence!==null){
  if(!['reopen-retained','inspect-product-occurrence','inspect-spatial-source-occurrence','inspect-bench-occurrence','inspect-affine-occurrence'].includes(request.action)||Object.keys(request).join(',')!=='action'||!Buffer.isBuffer(retainedOccurrence))throw Error('RETAINED_REOPEN_ENVELOPE');
  parseStrict(retainedOccurrence.toString('utf8'));
  raw=nativeReopenWire(retainedOccurrence,request.action);
 }else raw=Buffer.from(jsonWire(request));
 if(raw.length>1048576)throw Error('PIPELINE_INPUT_LIMIT');
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('PIPELINE_TIME_LIMIT');
 return new Promise((resolve,reject)=>{
  const child=spawn(root+'/.venv/bin/python',['-m','wls.pipeline_worker','--owner-pid',String(process.pid)],{cwd:root,env:{PATH:process.env.PATH,PYTHONPATH:root+'/python',PYTHONHASHSEED:'0'},stdio:['pipe','pipe','pipe'],detached:true});
  let output=[],size=0,diagnostic=0,failure=null,requestedStop=null,grace=null,ready=false,stopSent=false,handshake='',exited=false;
  const hasExited=()=>exited||child.exitCode!==null||child.signalCode!==null;
  const stop=reason=>{failure??=reason;if(hasExited())return;try{process.kill(-child.pid,'SIGKILL');}catch{}};
  const sendStop=()=>{if(!hasExited()&&ready&&requestedStop&&!stopSent){stopSent=true;try{child.kill('SIGTERM');}catch{}}};
  const cooperative=reason=>{
   if(hasExited()||requestedStop)return;requestedStop=reason;
   if(!['analyze','analyze-scientific'].includes(request.action))return stop(reason);
   // Keep the native runner alive long enough to seal the cancelled outcome.
   // SIGTERM is handled by its process; its bounded host kills the worker group.
   sendStop();
   grace=setTimeout(()=>stop(reason+'_UNSEALED'),3000);
  };
  const abort=()=>cooperative('PIPELINE_CANCELLED');
  const timer=setTimeout(()=>cooperative('PIPELINE_TIME_LIMIT'),timeoutMs);
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  child.on('exit',()=>{exited=true;clearTimeout(timer);clearTimeout(grace);signal?.removeEventListener('abort',abort);});
  child.stdout.on('data',b=>{size+=b.length;if(size>1048576)stop('PIPELINE_OUTPUT_LIMIT');else output.push(b);});
  child.stderr.on('data',b=>{if(!ready){handshake=(handshake+b.toString('utf8')).slice(0,256);if(handshake.includes('WLS_PIPELINE_READY\n')){ready=true;sendStop();}}diagnostic+=b.length;if(diagnostic>65536)stop('PIPELINE_DIAGNOSTIC_LIMIT');});
  child.on('error',()=>{failure='PIPELINE_START_FAILED';});
  child.on('close',code=>{clearTimeout(timer);clearTimeout(grace);signal?.removeEventListener('abort',abort);
   if(failure||code!==0)return reject(Error(failure??(requestedStop?requestedStop+'_UNSEALED':'PIPELINE_FAILED')));
   try{const wire=Buffer.concat(output),value=parseStrict(wire.toString('utf8'));if(['analyze','analyze-scientific'].includes(request.action))nativeReopenWire(wire);if(value&&typeof value==='object')nativeWires.set(value,wire);resolve(value);}catch{reject(Error('PIPELINE_INVALID_OUTPUT'));}
  });
  child.stdin.on('error',()=>{});child.stdin.end(raw);
 });
}
export async function retainDocument(ledger,{id,kind,bytes,metadata,publishedAt,capturedAt,availableAt,authority,rightsDecision,conditions,ruledAt=now()}){
 const request=documentRequest({id,kind,bytes,metadata,publishedAt,capturedAt,availableAt,authority,rightsDecision,conditions,ruledAt});
 const receipt=await ledger.admit(request);
 if(!receipt.nativeResult.admitted.includes(id))throw Error('NATIVE_ADMISSION_REFUSED:'+receipt.nativeResult.refused.map(x=>x.because).join(';'));
 const retained=await ledger.read(id);return {id,receipt,row:retained.row,artifactDigest:sha(retained.bytes)};
}
export function eligible(qualification,sourceId,product,action,at){
 if(qualification.sourceId!==sourceId||!qualification.allowedProducts?.includes(product))return false;
 const gate=qualification.gates?.[action];if(gate?.state!=='allowed')return false;
 if(!['reviewedTermsRef','reviewer','rightsVersion','reviewedAt','effectiveFrom','expiresAt'].every(k=>typeof gate[k]==='string'&&gate[k]))return false;
 return parseTime(gate.reviewedAt)<=at&&parseTime(gate.effectiveFrom)<=at&&at<parseTime(gate.expiresAt);
}
export async function resolveSourceRows(ledger,inputRefs,{cutoff,product,purpose,qualificationAt=now(),signal,deadline}){
 const budget=()=>{if(signal?.aborted)throw Error('cancelled');if(deadline!==undefined&&performance.now()>=deadline)throw Error('source-read-time-budget');};budget();
 if(!Array.isArray(inputRefs)||!inputRefs.length||inputRefs.length>100||new Set(inputRefs).size!==inputRefs.length)throw Error('BOUNDED_UNIQUE_INPUT_REFS_REQUIRED');
 const boundary=parseTime(cutoff),current=parseTime(qualificationAt),rows=[];
 for(const id of inputRefs){
  budget();
  const retained=await ledger.read(id),candidate=retained.row.data.candidate,metadata=candidate.assertion.metadata;
  if(candidate.assertion.predicate!=='wls:normalized-source-rows'||!metadata?.rawRecordRef||!metadata?.qualificationRecordRef)throw Error('SOURCE_ROW_BINDING_REQUIRED');
  if(Math.max(parseTime(candidate.knownAt),parseTime(retained.row.data.ruling.ruledAt))>boundary)throw Error('INPUT_NOT_AVAILABLE_AT_CUTOFF');
  const raw=await ledger.read(metadata.rawRecordRef),q=await ledger.read(metadata.qualificationRecordRef);
  if(q.row.predicate!=='wls:rights-qualification')throw Error('RIGHTS_QUALIFICATION_RECORD_REQUIRED');
  const qualification=parseStrict(q.bytes.toString('utf8'));
  if(!permitsPurposes(qualification,purpose===undefined?[]:[purpose]))throw Error('SOURCE_RIGHTS_PURPOSE_BLOCKED');
  // Current policy is checked as well as historical policy: expiry/revocation
  // cannot be evaded with a historical cutoff.
  for(const action of ['retention','transformation','internal-display']){
   if(!eligible(qualification,metadata.sourceId,product,action,boundary))throw Error('SOURCE_RIGHTS_HISTORICAL_BLOCKED:'+action);
   if(!eligible(qualification,metadata.sourceId,product,action,current))throw Error('SOURCE_RIGHTS_BLOCKED:'+action);
  }
  const termRefs=new Set(['retention','transformation','internal-display'].map(action=>qualification.gates[action].reviewedTermsRef));
  for(const ref of termRefs){const terms=await ledger.read(ref);if(terms.row.predicate!=='wls:source-terms'||parseTime(terms.row.data.ruling.ruledAt)>boundary)throw Error('RETAINED_REVIEWED_TERMS_REQUIRED');}
  for(const policy of (await ledger.list()).filter(r=>r.kind==='wls:rights-revocation')){
   const revocation=parseStrict((await ledger.read(policy.id)).bytes.toString('utf8'));
   if(revocation.qualificationRef===metadata.qualificationRecordRef&&parseTime(policy.admittedAt)<=current)throw Error('SOURCE_RIGHTS_REVOKED');
  }
  for(const dependency of [raw,q])if(Math.max(parseTime(dependency.row.data.candidate.knownAt),parseTime(dependency.row.data.ruling.ruledAt))>boundary)throw Error('DEPENDENCY_AFTER_CUTOFF');
  const normalized=parseStrict(retained.bytes.toString('utf8'));
  if(normalized.schema!=='wls.normalized-candidates.v1'||normalized.rows.length>100)throw Error('NORMALIZED_ROW_CONTRACT');
  const capture=raw.row.data.candidate.assertion.metadata?.capture;
  if(!capture||capture.sourceId!==metadata.sourceId||capture.artifactDigest!==sha(raw.bytes))throw Error('RETAINED_CAPTURE_BINDING_REQUIRED');
  budget();
  const checked=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.bytes.toString('hex')},{signal,timeoutMs:deadline===undefined?20000:Math.max(1,Math.min(20000,Math.floor(deadline-performance.now())))});
  budget();
  if(digest(checked)!==digest(normalized))throw Error('SOURCE_NORMALIZATION_REPLAY_MISMATCH');
  for(const row of normalized.rows){
   if(row.sourceId!==metadata.sourceId||row.product!==product)throw Error('SOURCE_PRODUCT_BINDING');
   for(const support of row.support){
    const span=raw.bytes.subarray(support.byteStart,support.byteEnd);
    if(!Number.isSafeInteger(support.byteStart)||!Number.isSafeInteger(support.byteEnd)||support.byteStart<0||support.byteEnd>raw.bytes.length||support.byteStart>=support.byteEnd||sha(raw.bytes)!==support.artifactDigest||sha(span)!==support.spanDigest||span.toString('utf8')!==support.exactText)throw Error('EXACT_SOURCE_SUPPORT_FAILED');
   }
   rows.push({...row,canonicalAdmission:true,availableAt:candidate.knownAt,admittedAt:retained.row.data.ruling.ruledAt,
    dependencies:[{id:metadata.rawRecordRef,availableAt:raw.row.data.candidate.knownAt,admittedAt:raw.row.data.ruling.ruledAt},{id:metadata.qualificationRecordRef,availableAt:q.row.data.candidate.knownAt,admittedAt:q.row.data.ruling.ruledAt}],
    admissionRef:id,qualificationRef:metadata.qualificationRecordRef});
  }
 }
 budget();if(rows.length>100)throw Error('SOURCE_ROW_LIMIT');return rows;
}
export function requireExecutionAuthor(authority,conditions){
 if(typeof authority!=='string'||!authority.trim()||authority.length>256||authority.startsWith('notationsos.')||authority.startsWith('wls.')||!Array.isArray(conditions)||!conditions.length||conditions.length>32||conditions.some(c=>typeof c!=='string'||!c.trim()||c.length>4096))throw Error('EXPLICIT_EXECUTION_AUTHOR_SCOPE_REQUIRED');
}
export async function analyzeRetained(ledger,{inputRefs,product,operation,parameters,cutoff,purpose,authority,conditions,signal,reviewScopes=[]}){
 requireExecutionAuthor(authority,conditions);
 const operations={materials:'wls.material-exposure.v1',corridor:'wls.corridor-evidence.v1',procurement:'wls.procurement-revisions.v1'};
 if(!Array.isArray(reviewScopes))throw Error('REVIEW_OPERATION_SCOPE');
 if(operations[product]!==operation||Object.hasOwn(parameters,'records')||Object.hasOwn(parameters,'cutoff'))throw Error('DOMAIN_OPERATION_SCOPE');
 let records=await resolveSourceRows(ledger,inputRefs,{cutoff,product,purpose}),reviewDecisionRefs=[];
 if(reviewScopes.length){if(product!=='procurement')throw Error('REVIEW_OPERATION_SCOPE');const {resolveProcurementRevisions}=await import('./procurement.mjs');const reviewed=await resolveProcurementRevisions(ledger,records,{inputRefs,reviewScopes,cutoff});records=reviewed.rows;reviewDecisionRefs=reviewed.decisionRefs;}
 const executionInputs=[...inputRefs,...reviewDecisionRefs];
 const occurrence=await pipelineCall({action:'analyze',operation,inputRefs:executionInputs,payload:{...parameters,records,cutoff}},{signal});
 // Retain native sealed occurrence/refusal before interpreting completion.
 // Its publication clock is this document's packaging clock, not a fabricated
 // publisher clock on the external source observations.
 const at=now(),bytes=pipelineBytes(occurrence),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes,metadata:{inputRefs:executionInputs,...(reviewDecisionRefs.length?{sourceInputRefs:inputRefs,reviewDecisionRefs,reviewScopes}:{}),cutoff,product,operation,...(purpose===undefined?{}:{purpose}),nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},
  publishedAt:at,capturedAt:at,availableAt:at,authority,rightsDecision:'PERMITTED',conditions});
 return {...saved,status:occurrence.execution.status,disposition:occurrence.disposition??occurrence.execution.status,occurrence};
}
export async function reopenRetained(ledger,id,options={}){
 const retained=await ledger.read(id);
 if(retained.row.predicate!=='wls:ncp-occurrence')throw Error('NOT_NCP_OCCURRENCE');
 const occurrence=parseStrict(retained.bytes.toString('utf8'));
 const result=await pipelineCall({action:'reopen-retained'},{...options,retainedOccurrence:retained.bytes});
 return {status:occurrence.execution.status,execution:occurrence.execution,result};
}
