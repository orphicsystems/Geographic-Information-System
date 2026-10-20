/** Canonical admission of original native artifacts, with no dispatch capability. */
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {boundedRead} from './read-budget.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {nativeAttemptRetentionPlan,nativeAttemptOutcomeRetentionPlan} from './native-attempt-readback.mjs';
const equal=(a,b)=>digest(a)===digest(b),clone=v=>parseStrict(jsonWire(v));
const failure=code=>Object.assign(Error(code),{code});
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
function cancellation(signal){if(signal?.aborted)throw failure('NATIVE_ATTEMPT_CANCELLED');}
export async function verifyNativeDocument(ledger,request){
   const id=request.candidate.recordId;
   const budget=boundedRead(ledger,{deadline:performance.now()+5000});
   const retained=await budget.ledger.read(id),data=retained.row.data;
   if(retained.row.recordId!==id||retained.row.predicate!==request.candidate.assertion.predicate
    ||!Buffer.isBuffer(retained.bytes)||!retained.bytes.equals(request.bytes)
    ||!equal(data.candidate,request.candidate)||data.corpusId!==request.corpusId
    ||data.releaseId!==request.releaseId
    ||data.ruling?.candidateId!==request.candidate.candidateId
    ||data.ruling?.recordId!==id||data.ruling?.authority!==request.authority
    ||data.ruling?.ruledAt!==request.ruledAt
    ||data.ruling?.outcome!=='ADMITTED_WITH_CONDITIONS'||!Array.isArray(data.ruling.conditions)
    ||!equal(data.ruling.conditions,request.candidate.conditions))
    throw failure('NATIVE_ATTEMPT_LEDGER_READBACK');
   return {recordRef:id,byteDigest:sha(retained.bytes)};
}
export async function admitNativeDocument(ledger,request){
   let admitted;
   try{admitted=await ledger.admit(request);}
   catch{throw failure('NATIVE_ATTEMPT_LEDGER_ADMISSION_UNAVAILABLE');}
   const id=request.candidate.recordId,nativeResult=admitted?.nativeResult;
   if(!nativeResult||!Array.isArray(nativeResult.admitted)
    ||!Array.isArray(nativeResult.inserted)||!Array.isArray(nativeResult.existing)
    ||!equal(nativeResult.admitted,[id])
    ||!Array.isArray(nativeResult.refused)||nativeResult.refused.length!==0
    ||!(equal(nativeResult.inserted,[id])&&equal(nativeResult.existing,[])
      ||equal(nativeResult.inserted,[])&&equal(nativeResult.existing,[id])))
    throw failure('NATIVE_ATTEMPT_LEDGER_ADMISSION_REFUSED');
   // Do not race or cancel an admission transaction. Once it returns, verify its
   // readback before honoring cancellation at the next admission boundary.

   const verified=await verifyNativeDocument(ledger,request);
   return {...verified,existing:nativeResult.existing.length===1};
}
export async function retainNativeReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live}){
 return retainReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live},false);
}
export async function retainNativeOutcomeReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live}){
 return retainReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live},true);
}
async function retainReadback({ledger,readback,pinned,intent,fixed,attempt,signal,authorize,live},outcome){
  const plan=(outcome?nativeAttemptOutcomeRetentionPlan:nativeAttemptRetentionPlan)(readback,pinned,intent,fixed);
  const action=outcome?'retainOutcome':'retain';
  const admissions=[];
  for(const request of plan.records){
   const {permit}=await authorize(action,'ledger-admission',attempt,signal,intent);
   live();cancellation(signal);deliveryPermit(permit);
   admissions.push(await admitNativeDocument(ledger,request));
  }
  const {permit}=await authorize(action,'delivery',attempt,undefined,intent);
  const result=freeze({
   schema:outcome?'wls.native-attempt-outcome-retained.v1':'wls.native-attempt-retained.v1',
   ...(outcome?{nativeDisposition:readback.value.inspection.disposition,sourceInspection:'not-completed'}:{}),
   attempt,nativeExecutionId:readback.value.inspection.executionId,
   nativeResultId:readback.value.inspection.resultId,
   nativeSessionId:readback.value.inspection.sessionId,
   receiptRef:plan.receiptId,admissions,authorization:permit,
  });
  live();deliveryPermit(permit);return result;
}
