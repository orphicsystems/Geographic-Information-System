/** Owner-only inspection of already admitted bytes; no acquisition endpoint. */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {recordClosure,closureGuard,assertGuard} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,reopenRetained,requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
const operation='wls.attachment.inspect.v1';
const pdfOperation='wls.attachment.inspect-pdf.v1';

async function resolveInput(ledger,{inputRef,product,purpose,cutoff}){
 if(!['materials','corridor','procurement'].includes(product)||typeof purpose!=='string'||!purpose.trim()||purpose.length>256||purpose.includes('\0')||parseTime(cutoff)>Date.now())throw Error('ATTACHMENT_SCOPE');
 const closure=await recordClosure(ledger,[inputRef],cutoff),input=closure.records.get(inputRef),metadata=input.row.data.candidate.assertion.metadata;
 if(input.row.predicate!=='wls:source-attachment'||!['text/plain','application/zip','application/pdf'].includes(metadata.mediaType)||!input.bytes.length||input.bytes.length>32768)throw Error('ATTACHMENT_INPUT_CONTRACT');
 // Permission on a container cannot launder an unqualified dependency.
 for(const item of closure.records.values()){
  if(['wls:rights-qualification','wls:source-terms'].includes(item.row.predicate))continue;
  const m=item.row.data.candidate.assertion.metadata,b=m?.accessBinding;
  if(!b||m.purpose!==purpose)throw Error('ATTACHMENT_DEPENDENCY_SCOPE');
  const retained=closure.records.get(b.qualificationRef);
  if(retained?.row.predicate!=='wls:rights-qualification')throw Error('ATTACHMENT_QUALIFICATION');
  const q=parseStrict(retained.bytes.toString('utf8'));
  if(!Array.isArray(q.recordRefs)||!q.recordRefs.includes(item.row.recordId)||!q.allowedPurposes?.includes(purpose))throw Error('ATTACHMENT_QUALIFICATION_SCOPE');
  for(const action of ['access','retention','transformation','internal-display'])if(!eligible(q,b.sourceId,product,action,parseTime(cutoff)))throw Error('ATTACHMENT_HISTORICAL_RIGHTS');
 }
 const guard=await closureGuard(ledger,closure,product,cutoff);
 for(const item of closure.records.values()){
  const b=item.row.data.candidate.assertion.metadata?.accessBinding;
  if(b)guard.rows.push({qualificationRef:b.qualificationRef,sourceId:b.sourceId,requiredActions:['access'],requiredPurposes:[purpose]});
 }
 await assertGuard(ledger,guard);
 return {guard,payload:{inputRef,sourceDigest:sha(input.bytes),mediaType:metadata.mediaType,rawBytesHex:input.bytes.toString('hex')}};
}

export async function inspectAttachmentRetained(ledger,{inputRef,product,purpose,cutoff,authority,conditions,signal,profile=operation}){
 requireExecutionAuthor(authority,conditions);
 if(![operation,pdfOperation].includes(profile))throw Error('ATTACHMENT_PROFILE');
 const {payload,guard}=await resolveInput(ledger,{inputRef,product,purpose,cutoff});
 if(profile===pdfOperation&&payload.mediaType!=='application/pdf')throw Error('ATTACHMENT_PDF_MEDIA');
 const occurrence=await pipelineCall({action:'analyze',operation:profile,inputRefs:[inputRef],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,purpose,cutoff,operation:profile,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 // Retain the sealed outcome even if permission changes during execution, then
 // refuse delivery under the changed policy. Never rerun while reopening.
 await assertGuard(ledger,guard);
 return {...saved,status:occurrence.execution.status,disposition:occurrence.disposition??occurrence.execution.status,occurrence};
}

export async function reopenAttachmentRetained(ledger,{id,product,purpose}){
 const retained=await ledger.read(id),m=retained.row.data.candidate.assertion.metadata;
 if(retained.row.predicate!=='wls:ncp-occurrence'||![operation,pdfOperation].includes(m?.operation)||m.product!==product||m.purpose!==purpose||m.inputRefs?.length!==1)throw Error('ATTACHMENT_REOPEN_SCOPE');
 const {payload,guard}=await resolveInput(ledger,{inputRef:m.inputRefs[0],product,purpose,cutoff:m.cutoff});
 const result=await reopenRetained(ledger,id);
 if(result.execution.operation_id!==m.operation||digest(result.execution.parameters.payload)!==digest(payload))throw Error('ATTACHMENT_REOPEN_BINDING');
 await assertGuard(ledger,guard);
 return result;
}
