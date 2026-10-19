/** Owner-only bridge to the existing optional scientific NCP registry.
 * Immutable native rows/bytes cross the process boundary; no Python SQL writes.
 */
import {parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
const operations=['tbrt.affine-clock-reconcile.v1','mcur.affine-first-order.v1','rci.calibrate.v1','rci.calibrate.v2','wls.surface-integrate.v1','wls.surface-inspect.v1','wls.surface-verify.v1','wls.uncertainty-budget.v1'];
const fields=['bindings','correctionId','cutoff','dependencyRefs','lineage','operational','operation','purpose','schema'];
export async function executeScientificRetained(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 if(!['materials','corridor','procurement'].includes(product))throw Error('SCIENTIFIC_PRODUCT');
 const closure=await recordClosure(ledger,[inputRef],cutoff),root=closure.records.get(inputRef);
 if(root?.row.predicate!=='wls:scientific-input')throw Error('SCIENTIFIC_INPUT_REQUIRED');
 const request=parseStrict(root.bytes.toString('utf8'));
 if(Object.keys(request).sort().join(',')!==[...fields].sort().join(',')||request.schema!=='wls.scientific-request.v1'||!operations.includes(request.operation)||request.cutoff!==cutoff||typeof request.purpose!=='string'||!request.purpose||request.purpose.length>256||typeof request.operational!=='boolean'||!request.bindings||typeof request.bindings!=='object'||Array.isArray(request.bindings)||Object.keys(request.bindings).length>16||!Array.isArray(request.dependencyRefs)||request.dependencyRefs.length>64||!Array.isArray(request.lineage))throw Error('SCIENTIFIC_RETAINED_CONTRACT');
 const roots=[...new Set([...Object.values(request.bindings),...request.dependencyRefs])],m=root.row.data.candidate.assertion.metadata;
 if(!refs(roots,64)||!Array.isArray(m.inputRefs)||m.inputRefs.length!==roots.length||JSON.stringify([...m.inputRefs].sort())!==JSON.stringify([...roots].sort()))throw Error('SCIENTIFIC_INPUT_BINDINGS');
 const guard=await closureGuard(ledger,closure,product,cutoff),documents=[];
 for(const item of closure.records.values())if(['wls:scientific-input','wls:scientific-artifact'].includes(item.row.predicate)){
  const meta=item.row.data.candidate.assertion.metadata,b=meta.accessBinding,q=closure.records.get(b?.qualificationRef);
  if(q?.row.predicate!=='wls:rights-qualification'||meta.purpose!==request.purpose)throw Error('SCIENTIFIC_PURPOSE_BINDING');
  const permission=parseStrict(q.bytes.toString('utf8'));
  if(!permission.recordRefs?.includes(item.row.recordId)||!permission.allowedPurposes?.includes(request.purpose))throw Error('SCIENTIFIC_QUALIFICATION_SCOPE');
  for(const action of ['access','retention','transformation','internal-display'])if(!eligible(permission,b.sourceId,product,action,parseTime(cutoff)))throw Error('SCIENTIFIC_HISTORICAL_RIGHTS');
  if(item.row.predicate==='wls:scientific-artifact')documents.push({row:item.row,bytesHex:item.bytes.toString('hex')});
 }
 // Required roles resolve to independently retained artifacts, never the request
 // root or an inline report-supplied expected request. Their dependencies too.
 const scientificIds=new Set(documents.map(d=>d.row.recordId));
 if(roots.some(id=>!scientificIds.has(id))||documents.some(d=>(d.row.data.candidate.assertion.metadata.inputRefs??[]).some(id=>!scientificIds.has(id))))throw Error('SCIENTIFIC_ARTIFACT_BINDING');
 const transport={action:'analyze-scientific',inputRef,request,documents};
 if(Buffer.byteLength(jsonWire(transport))>131072)throw Error('SCIENTIFIC_SNAPSHOT_LIMIT');
 await assertGuard(ledger,guard);
 const occurrence=await pipelineCall(transport,{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,operation:request.operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
