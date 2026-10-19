/** Owner-only baseline over independent Ledger-resolved prepared artifacts.
 * This does not activate GeoAI, download weights, or grant imagery rights.
 */
import {parseStrict} from '../../contracts/codec.ts';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
export async function analyzeImageryRetained(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 if(!['materials','corridor','procurement'].includes(product)||parseTime(cutoff)>Date.now())throw Error('IMAGERY_SCOPE');
 const closure=await recordClosure(ledger,[inputRef],cutoff),root=closure.records.get(inputRef);
 if(root.row.predicate!=='wls:scientific-input')throw Error('IMAGERY_INPUT_REQUIRED');
 const request=parseStrict(root.bytes.toString('utf8'));
 if(Object.keys(request).sort().join(',')!=='bindings,cutoff,operation,purpose,schema'||request.schema!=='wls.retained-imagery-request.v1'||request.operation!=='wls.imagery.absolute-difference.v1'||request.cutoff!==cutoff||typeof request.purpose!=='string'||!request.purpose||request.purpose.length>256||Object.keys(request.bindings??{}).sort().join(',')!=='after,before,model')throw Error('IMAGERY_REQUEST_CONTRACT');
 const ids=Object.values(request.bindings),meta=root.row.data.candidate.assertion.metadata;
 if(!refs(ids,3)||JSON.stringify([...ids].sort())!==JSON.stringify([...(meta.inputRefs??[])].sort()))throw Error('IMAGERY_INPUT_BINDING');
 const guard=await closureGuard(ledger,closure,product,cutoff),payload={cutoff};
 for(const item of closure.records.values())if(['wls:scientific-input','wls:scientific-artifact'].includes(item.row.predicate)){
  const m=item.row.data.candidate.assertion.metadata,b=m.accessBinding,q=closure.records.get(b?.qualificationRef);
  if(q?.row.predicate!=='wls:rights-qualification'||m.purpose!==request.purpose)throw Error('IMAGERY_RIGHTS_BINDING');
  const permission=parseStrict(q.bytes.toString('utf8'));
  if(!permission.recordRefs?.includes(item.row.recordId)||!permission.allowedPurposes?.includes(request.purpose))throw Error('IMAGERY_RIGHTS_SCOPE');
  for(const action of ['access','retention','transformation','internal-display'])if(!eligible(permission,b.sourceId,product,action,parseTime(cutoff)))throw Error('IMAGERY_HISTORICAL_RIGHTS');
 }
 for(const [role,id]of Object.entries(request.bindings)){
  const item=closure.records.get(id);if(item?.row.predicate!=='wls:scientific-artifact')throw Error('IMAGERY_ARTIFACT_REQUIRED');
  payload[role]=parseStrict(item.bytes.toString('utf8'));
  if(payload[role].metadata?.id!==id)throw Error('IMAGERY_ARTIFACT_ID_BINDING');
  const policyRef=item.row.data.candidate.assertion.metadata.accessBinding.qualificationRef;
  if(payload[role].metadata.licenseReviewRef!==policyRef)throw Error('IMAGERY_LICENSE_REVIEW_BINDING');
  if(role==='model'){if(payload[role].metadata.offlineBundleRef!==id)throw Error('IMAGERY_OFFLINE_CONFIG_BINDING');}
  else if(payload[role].preparationRef!==id||payload[role].metadata.cloudMaskRef!==id||payload[role].metadata.validPixelMaskRef!==id)throw Error('IMAGERY_INLINE_PREPARATION_MASK_BINDING');
 }
 await assertGuard(ledger,guard);
 const occurrence=await pipelineCall({action:'analyze',operation:request.operation,inputRefs:[inputRef,...ids],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,purpose:request.purpose,operation:request.operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
