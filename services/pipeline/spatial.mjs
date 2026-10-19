/** Privileged retained geometry execution; never attached to a read server. */
import {parseStrict} from '../../contracts/codec.ts';
import {recordClosure,closureGuard,assertGuard} from './lineage.mjs';
import {pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
const operations=['wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1','wls.geo.distance.v1'];
export async function analyzeGeometryRetained(ledger,{inputRef,operation,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 if(!operations.includes(operation)||!['materials','corridor','procurement'].includes(product)||parseTime(cutoff)>Date.now())throw Error('GEOMETRY_OPERATION_SCOPE');
 const closure=await recordClosure(ledger,[inputRef],cutoff),input=closure.records.get(inputRef),m=input.row.data.candidate.assertion.metadata;
 if(input.row.predicate!=='wls:geometry-input'||!m.accessBinding)throw Error('RETAINED_GEOMETRY_ACCESS_REQUIRED');
 const q=closure.records.get(m.accessBinding.qualificationRef);
 if(q?.row.predicate!=='wls:rights-qualification')throw Error('GEOMETRY_QUALIFICATION_REQUIRED');
 const rights=parseStrict(q.bytes.toString('utf8'));
 if(rights.sourceId!==m.accessBinding.sourceId||!Array.isArray(rights.recordRefs)||!rights.recordRefs.includes(inputRef))throw Error('GEOMETRY_QUALIFICATION_SCOPE');
 const guard=await closureGuard(ledger,closure,product,cutoff),document=parseStrict(input.bytes.toString('utf8'));
 if(Object.keys(document).sort().join(',')!=='crs,operation,payload,schema,verticalDatum'||document.schema!=='wls.retained-geometry-input.v1'||document.operation!==operation)throw Error('RETAINED_GEOMETRY_CONTRACT');
 const payload={inputRef,crs:document.crs,verticalDatum:document.verticalDatum,payload:document.payload};
 await assertGuard(ledger,guard);
 const occurrence=await pipelineCall({action:'analyze',operation,inputRefs:[inputRef],payload},{signal});
 // Once accepted by NCP, retain the sealed outcome even if permission changes
 // during execution; subsequent delivery is separately guarded. No result is
 // returned when the current access fence fails after this durable retention.
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);
 return {...saved,status:occurrence.execution.status,disposition:occurrence.disposition??occurrence.execution.status,occurrence};
}
