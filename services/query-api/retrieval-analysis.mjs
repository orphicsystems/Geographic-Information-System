/** Read an already executed NCP occurrence. Never invokes prepareReadAnalysis. */
import {performance} from 'node:perf_hooks';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {resolveReadAnalysisInput,analysisOperations} from '../pipeline/read-analysis.mjs';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {reopenRetained,eligible} from '../pipeline/runtime.mjs';
import {recordClosure} from '../pipeline/lineage.mjs';
import {parseTime} from './query.mjs';
function budget(options={}){if(options.signal?.aborted)throw Error('cancelled');const remaining=options.deadline===undefined?10000:Math.floor(options.deadline-performance.now());if(remaining<1)throw Error('deadline');return {signal:options.signal,timeoutMs:Math.min(10000,remaining)};}
export const spatialOperations=['wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1'];
export async function resolveSpatialAnalysis(ledger,record,{closureRecords,product,purpose,options}){
 const p=record.value.parameters;
 if(!p||Object.keys(p).join(',')!=='assessments'||!Array.isArray(p.assessments)||!p.assessments.length||p.assessments.length>16)throw Error('AST_SPATIAL_PROFILE');
 const input_records=[],record_refs=[],occurrence_refs=[],result_refs=[],assessments=[],seen=new Set();
 for(const a of p.assessments){
  budget(options);
  if(!a||Object.keys(a).sort().join(',')!=='occurrence_ref,record_ref'||seen.has(a.record_ref)||!record.inputRefs.includes(a.occurrence_ref)||!record.inputRefs.includes(a.record_ref))throw Error('AST_SPATIAL_MEMBERSHIP');seen.add(a.record_ref);
  const domain=closureRecords.get(a.record_ref),occurrence=closureRecords.get(a.occurrence_ref);
  if(domain?.kind!=='wls:retrieval-node'||occurrence?.kind!=='wls:ncp-occurrence')throw Error('AST_SPATIAL_BINDING');
  const retained=await ledger.read(a.occurrence_ref),m=retained.row.data.candidate.assertion.metadata;
  if(!spatialOperations.includes(m.operation)||m.product!==product||m.inputRefs?.length!==1)throw Error('AST_SPATIAL_OPERATION');
  const input=await ledger.read(m.inputRefs[0]),document=parseStrict(input.bytes.toString('utf8'));
  if(input.row.predicate!=='wls:geometry-input'||!input.row.data.candidate.assertion.metadata.inputRefs?.includes(a.record_ref)||document.schema!=='wls.retained-geometry-input.v1'||document.operation!==m.operation||document.crs!=='EPSG:4326'||document.verticalDatum!==null)throw Error('AST_SPATIAL_GEOMETRY_BINDING');
  const history=await recordClosure(ledger,[m.inputRefs[0]],m.cutoff);
  for(const item of history.records.values()){
   const meta=item.row.data.candidate.assertion.metadata,b=meta?.accessBinding;
   if(['wls:rights-qualification','wls:source-terms'].includes(item.row.predicate))continue;
   const policy=b&&history.records.get(b.qualificationRef),q=policy&&parseStrict(policy.bytes.toString('utf8'));
   if(policy?.row.predicate!=='wls:rights-qualification'||!q.recordRefs?.includes(item.row.recordId)||!q.allowedPurposes?.includes(purpose))throw Error('AST_SPATIAL_HISTORICAL_SCOPE');
   for(const action of ['access','retention','transformation','internal-display'])if(!eligible(q,b.sourceId,product,action,parseTime(m.cutoff)))throw Error('AST_SPATIAL_HISTORICAL_RIGHTS');
  }
  const reopened=await reopenRetained(ledger,a.occurrence_ref,budget(options)),native=reopened.result;
  const payload={inputRef:m.inputRefs[0],crs:document.crs,verticalDatum:document.verticalDatum,payload:document.payload};
  if(reopened.status!=='completed'||!native||native.operation_id!==m.operation||native.execution_id!==m.nativeExecutionId||native.result_id!==m.nativeResultId||digest(native.parameters.payload)!==digest(payload))throw Error('AST_SPATIAL_NATIVE_BINDING');
  const output=native.data.nativeOutput,bytes=Buffer.from(output.nativeOutputBytesHex??'','hex');
  if(output.retainedInputRef!==m.inputRefs[0]||sha(bytes)!==output.nativeOutputDigest||digest(parseStrict(bytes.toString('utf8')))!==digest(output.nativeResult))throw Error('AST_SPATIAL_OUTPUT_BINDING');
  const result=output.nativeResult.result;
  if(typeof result?.intersects!=='boolean'||result.geometryModel!=='wls:lonlat-linear-e7.v1'||result.boundary!=='inclusive'||result.units!=='degree')throw Error('AST_SPATIAL_SEMANTICS');
  input_records.push(domain.record);if(result.intersects)record_refs.push(domain.record);
  occurrence_refs.push(occurrence.record);result_refs.push(native.result_id);
  assessments.push({record:domain.record,operation:m.operation,occurrence_ref:a.occurrence_ref,result_ref:native.result_id,native_output_digest:output.nativeOutputDigest,predicate_result:result});
 }
 const order=(a,b)=>Buffer.compare(Buffer.from(a.id),Buffer.from(b.id))||Buffer.compare(Buffer.from(a.revision),Buffer.from(b.revision));input_records.sort(order);record_refs.sort(order);
 const output={schema:'wls.read-spatial-result.v1',coverage:'complete',input_record_refs:input_records,record_refs,assessments,
  scope:'Retained inclusive local E7 intersections only; no distance, survey, vertical transform, physical-disruption or source-truth claim.'};
 return {input_records,record_refs,coverage:'complete',occurrence_refs,result_refs,output_digest:digest(output),output};
}
export async function resolveRetainedAnalysis(ledger,record,{kind,product,purpose,closureRecords,options={}}){
 budget(options);
 if(kind==='SpatialFilter')return resolveSpatialAnalysis(ledger,record,{closureRecords,product,purpose,options});
 const parameters=record.value.parameters;
 if(!parameters||Object.keys(parameters).join(',')!=='occurrence_ref'||typeof parameters.occurrence_ref!=='string'||!record.inputRefs.includes(parameters.occurrence_ref))throw Error('AST_ANALYSIS_OCCURRENCE_BINDING');
 const ref=parameters.occurrence_ref,retained=await ledger.read(ref),m=retained.row.data.candidate.assertion.metadata;
 const allowed=kind==='TemporalJoin'?[analysisOperations.TemporalJoin,analysisOperations.Chronological]:[analysisOperations[kind]];
 if(retained.row.predicate!=='wls:ncp-occurrence'||!allowed.includes(m.operation)||m.product!==product||m.purpose!==purpose||m.inputRefs?.length!==1||!closureRecords.has(m.inputRefs[0]))throw Error('AST_ANALYSIS_SCOPE');
 const resolved=await resolveReadAnalysisInput(ledger,{inputRef:m.inputRefs[0],product,cutoff:m.cutoff});
 if(resolved.request.operation!==m.operation||resolved.request.purpose!==purpose)throw Error('AST_ANALYSIS_REQUEST');
 const reopened=await reopenRetained(ledger,ref,budget(options)),native=reopened.result,occurrence=parseStrict(retained.bytes.toString('utf8'));
 if(reopened.status!=='completed'||!native||m.nativeExecutionId!==native.execution_id||m.nativeResultId!==native.result_id||native.operation_id!==m.operation||native.execution_id!==occurrence.execution.execution_id||digest(native.parameters)!==digest(occurrence.execution.parameters)||digest(native.parameters.payload)!==digest(resolved.payload)||digest(native.data.nativeOutput)!==digest(native.data.worker.output))throw Error('AST_ANALYSIS_NATIVE_BINDING');
 if(digest(occurrence.recording.metadata.provenance.artifactRefs)!==digest([m.inputRefs[0],...resolved.bindingRefs])||occurrence.recording.metadata.wlsInputDigest!==digest(resolved.payload))throw Error('AST_ANALYSIS_RECORDING_BINDING');
 const output=native.data.nativeOutput,expected=resolved.payload.records.map(r=>r.record).sort((a,b)=>Buffer.compare(Buffer.from(a.id),Buffer.from(b.id))||Buffer.compare(Buffer.from(a.revision),Buffer.from(b.revision)));
 if(digest(output.input_record_refs)!==digest(expected)||!['complete','partial'].includes(output.coverage))throw Error('AST_ANALYSIS_MEMBERSHIP');
 if(expected.some(r=>closureRecords.get(r.id)?.record.revision!==r.revision))throw Error('AST_ANALYSIS_REVISION');
 return {input_records:expected,record_refs:output.record_refs,coverage:output.coverage,occurrence_refs:[{id:ref,revision:retained.row.data.candidate.provenance.artifactDigest}],result_refs:[native.result_id],output_digest:digest(output),output};
}
