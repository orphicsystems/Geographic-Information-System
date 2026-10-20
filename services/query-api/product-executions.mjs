/** Bounded projection of admitted terminal product occurrences, never a job store. */
import {performance} from 'node:perf_hooks';
import {digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {pipelineCall} from '../pipeline/runtime.mjs';
import {parseTime} from './query.mjs';
const operations={corridor:'wls.corridor-evidence.v1',materials:'wls.material-exposure.v1',procurement:'wls.procurement-revisions.v1'};
const limits=Object.freeze({inventory:256,occurrences:16,inputBytes:8388608,outputBytes:1048576,wallMs:3000});
const equal=(a,b)=>digest(a)===digest(b);
export async function productExecutions(ledger,{document,rows,product,projectionRef,cutoff,purpose},{ref=null,signal,deadline=performance.now()+limits.wallMs}={}){
 const boundary=parseTime(cutoff);
 const budget=()=>{if(signal?.aborted)throw Error('cancelled');if(performance.now()>=deadline)throw Error('execution-inspection-time-budget');};
 budget();
 const inventory=(await ledger.list()).filter(r=>r.kind==='wls:ncp-occurrence'&&Math.max(parseTime(r.availableAt),parseTime(r.admittedAt))<=boundary);
 if(inventory.length>limits.inventory)throw Error('execution-inspection-inventory-budget');
 const candidates=[];let bytes=0;
 for(const item of inventory){
  budget();const retained=await ledger.read(item.id);bytes+=retained.bytes.length;if(bytes>limits.inputBytes)throw Error('execution-inspection-byte-budget');
  const m=retained.row.data.candidate.assertion.metadata;
  if(m.product!==product||m.operation!==operations[product]||m.purpose!==purpose||m.cutoff!==document.inputCutoff)continue;
  const sourceRefs=m.sourceInputRefs??m.inputRefs;
  if(!equal(sourceRefs,document.inputRefs)||!equal(m.reviewDecisionRefs??[],document.reviewDecisionRefs??[])||!equal(m.reviewScopes??[],document.reviewScopes??[]))continue;
  if(!equal(m.inputRefs,[...document.inputRefs,...(document.reviewDecisionRefs??[])]))throw Error('execution-inspection-input-binding');
  candidates.push({retained,m});if(candidates.length>limits.occurrences)throw Error('execution-inspection-occurrence-budget');
 }
 if(!candidates.some(c=>c.retained.row.recordId===document.occurrenceRef))throw Error('execution-inspection-projection-binding');
 if(ref!==null&&!candidates.some(c=>c.retained.row.recordId===ref))throw Error('execution-inspection-reference-unavailable');
 const inspected=[];
 for(const {retained,m} of candidates){
  if(ref!==null&&retained.row.recordId!==ref&&retained.row.recordId!==document.occurrenceRef)continue;
  budget();
  const native=await pipelineCall({action:'inspect-product-occurrence'},{signal,timeoutMs:Math.max(1,Math.floor(deadline-performance.now())),retainedOccurrence:retained.bytes});
  const {execution,result,recording}=native,payload=execution.parameters.payload,c=retained.row.data.candidate;
  if(retained.row.recordId!=='wls:ncp:'+execution.execution_id||m.nativeExecutionId!==execution.execution_id||m.nativeResultId!==(result?.result_id??null)||m.operation!==execution.operation_id
   ||!equal(recording.metadata.provenance.artifactRefs,m.inputRefs)||payload.cutoff!==document.inputCutoff||!equal(payload.records,rows))throw Error('execution-inspection-native-binding');
  if(retained.row.recordId===document.occurrenceRef&&(execution.status!=='completed'||result.result_id!==document.nativeResultId||result.record_digest!==document.nativeRecordDigest||execution.execution_id!==document.nativeExecutionId))throw Error('execution-inspection-current-result-binding');
  const summary={occurrenceRef:retained.row.recordId,occurrenceDigest:c.provenance.artifactDigest,
   operationId:execution.operation_id,executionId:execution.execution_id,executionDigest:execution.record_digest,
   nativeStatus:execution.status,disposition:native.disposition,createdAt:execution.created_at,
   availableAt:c.knownAt,admittedAt:retained.row.data.ruling.ruledAt,inputRefs:[...m.inputRefs],
   resultRef:result?.result_id??null,resultDigest:result?.record_digest??null,currentProjection:retained.row.recordId===document.occurrenceRef};
  if(ref===null)inspected.push(summary);
  else if(retained.row.recordId===ref)inspected.push({...summary,parameters:execution.parameters,runtime:execution.runtime,refusal:execution.refusal??null,
   resourcePolicy:result?.data.worker?.resourcePolicy??null,workerReceipt:result?.data.worker??null,
   output:result?.data.nativeOutput??null,progress:{kind:'terminal',fraction:null},
   evidenceId:execution.evidence_id,runId:execution.run_id,physicalAcceptance:'not-established'});
 }
 budget();
 const scope={product,projectionRef,cutoff,inputCutoff:document.inputCutoff};
 const limitations=['Only admitted terminal occurrences with the exact current product, input cutoff, ordered inputs, review decisions and purpose are in this scope.',
  'Pre-admission failures, live progress and unsealed attempts are not retained history. No replay or cancellation is performed by inspection.',
  'A refused occurrence can lack a worker/resource receipt. Missing values remain unknown; completion does not establish physical truth.'];
 const value=ref===null?{schema:'wls.product-execution-history.v1',...scope,entries:inspected.sort((a,b)=>parseTime(b.admittedAt)-parseTime(a.admittedAt)||a.occurrenceRef.localeCompare(b.occurrenceRef)),limits,limitations}
  :{schema:'wls.product-execution-detail.v1',...scope,entry:inspected[0],limitations};
 if(Buffer.byteLength(jsonWire(value))>limits.outputBytes)throw Error('execution-inspection-output-budget');
 return value;
}
