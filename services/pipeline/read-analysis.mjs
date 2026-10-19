/** Owner-only preparation of fixed NCP read-analysis operations.
 * Observations, quantity basis and the denoted domain records resolve separately
 * from Ledger. This function is never exposed by the API/BFF/MCP read surfaces.
 */
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {compareBasis} from '../../contracts/measurement.ts';
import {parseStrict} from '../../contracts/codec.ts';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {parseTime} from '../query-api/query.mjs';
import {sha} from '../../adapters/persistent-ledger.mjs';
const basisSchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.quantity-basis.v2.json',import.meta.url),'utf8')));
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
export const analysisOperations={Aggregate:'wls.read.aggregate.v1',TemporalJoin:'wls.read.temporal-join.v1',Chronological:'wls.read.chronological-paths.v1'};
export async function resolveReadAnalysisInput(ledger,{inputRef,product,cutoff}){
 if(!['materials','corridor','procurement'].includes(product)||parseTime(cutoff)>Date.now())throw Error('READ_ANALYSIS_SCOPE');
 const closure=await recordClosure(ledger,[inputRef],cutoff),root=closure.records.get(inputRef);
 if(root?.row.predicate!=='wls:scientific-input')throw Error('READ_ANALYSIS_INPUT');
 const request=parseStrict(root.bytes.toString('utf8'));
 if(!fields(request,['schema','operation','purpose','cutoff','bindings','parameters','coverage'])||request.schema!=='wls.retained-read-analysis-request.v1'||!Object.values(analysisOperations).includes(request.operation)||request.cutoff!==cutoff||typeof request.purpose!=='string'||!request.purpose||request.purpose.length>256||!['complete','partial'].includes(request.coverage)||!fields(request.bindings,['observations','basis'])||!refs(request.bindings.observations,32))throw Error('READ_ANALYSIS_CONTRACT');
 const b=request.bindings,bindingRefs=[...b.observations,...(b.basis===null?[]:[b.basis])];
 if(!refs(bindingRefs,33)||JSON.stringify([...bindingRefs].sort())!==JSON.stringify([...(root.row.data.candidate.assertion.metadata.inputRefs??[])].sort()))throw Error('READ_ANALYSIS_BINDINGS');
 const guard=await closureGuard(ledger,closure,product,cutoff);
 for(const item of closure.records.values()){
  const m=item.row.data.candidate.assertion.metadata,policy=m?.accessBinding;
  // Every noninternal leaf must carry its own qualified scope. In particular,
  // copied source bytes cannot hide beneath a permitted observation record.
  const internal=['wls:rights-qualification','wls:source-terms'].includes(item.row.predicate);
  if(!internal&&!policy)throw Error('READ_ANALYSIS_UNBOUND_DEPENDENCY');
  if(item.row.predicate==='wls:collector-document'){
   const capture=m.capture;
   if(!capture||capture.sourceId!==policy?.sourceId||capture.artifactDigest!==sha(item.bytes)||parseTime(capture.receivedAt)>parseTime(cutoff))throw Error('READ_ANALYSIS_CAPTURE_BINDING');
  }
  if(policy){
   const q=closure.records.get(policy.qualificationRef);if(q?.row.predicate!=='wls:rights-qualification'||m.purpose!==request.purpose)throw Error('READ_ANALYSIS_PURPOSE');
   const permission=parseStrict(q.bytes.toString('utf8'));
   if(!permission.recordRefs?.includes(item.row.recordId)||!permission.allowedPurposes?.includes(request.purpose))throw Error('READ_ANALYSIS_RIGHTS_SCOPE');
   for(const action of ['access','retention','transformation','internal-display'])if(!eligible(permission,policy.sourceId,product,action,parseTime(cutoff)))throw Error('READ_ANALYSIS_HISTORICAL_RIGHTS');
  }
 }
 const records=b.observations.map(id=>{
  const item=closure.records.get(id),o=item&&parseStrict(item.bytes.toString('utf8'));
  if(request.operation===analysisOperations.Chronological){
   if(b.basis!==null||item?.row.predicate!=='wls:scientific-artifact'||!fields(o,['schema','record_ref','source_ref','target_ref','departure','arrival','event_status'])||o.schema!=='wls.read-analysis-event.v1')throw Error('READ_ANALYSIS_EVENT');
   const domain=closure.records.get(o.record_ref),source=closure.records.get(o.source_ref),target=closure.records.get(o.target_ref),inputs=item.row.data.candidate.assertion.metadata.inputRefs??[];
   if([domain,source,target].some(r=>r?.row.predicate!=='wls:retrieval-node')||[o.record_ref,o.source_ref,o.target_ref].some(ref=>!inputs.includes(ref)))throw Error('READ_ANALYSIS_EVENT_DOMAIN_BINDING');
   const reference=(ref,r)=>({id:ref,revision:r.row.data.candidate.provenance.artifactDigest});
   return {record:reference(o.record_ref,domain),source:reference(o.source_ref,source),target:reference(o.target_ref,target),departure:o.departure,arrival:o.arrival,event_status:o.event_status};
  }
  if(item?.row.predicate!=='wls:scientific-artifact'||!fields(o,['schema','record_ref','quantity','interval'])||o.schema!=='wls.read-analysis-observation.v1')throw Error('READ_ANALYSIS_OBSERVATION');
  const domain=closure.records.get(o.record_ref),m=item.row.data.candidate.assertion.metadata;
  if(domain?.row.predicate!=='wls:retrieval-node'||!m.inputRefs?.includes(o.record_ref))throw Error('READ_ANALYSIS_DOMAIN_BINDING');
  if(o.quantity!==null&&(b.basis===null||o.quantity.basis_ref!==b.basis||!m.inputRefs?.includes(b.basis)))throw Error('READ_ANALYSIS_QUANTITY_BINDING');
  return {record:{id:o.record_ref,revision:domain.row.data.candidate.provenance.artifactDigest},quantity:o.quantity,interval:o.interval};
 });
 if(new Set(records.map(r=>r.record.id)).size!==records.length)throw Error('READ_ANALYSIS_AMBIGUOUS_DOMAIN');
 if(b.basis!==null){
  const basis=closure.records.get(b.basis);if(basis?.row.predicate!=='wls:scientific-artifact')throw Error('READ_ANALYSIS_BASIS_REQUIRED');
  const value=basisSchema.parse(parseStrict(basis.bytes.toString('utf8'))),dimensions=['quantity','unit','classification','classificationEdition','reporter','partner','period','flow','massBasis','currency','valuation','boundaryVersion',...(value.kind==='supplier-measurement'?['method','equipment','installation','material','batch']:[])];
  if(Object.keys(value.dimensions).sort().join(',')!==dimensions.sort().join(',')||Object.values(value.dimensions).some(v=>typeof v!=='string'||!v.trim()||v.length>2048)||compareBasis(value,value).status!=='comparable')throw Error('READ_ANALYSIS_INCOMPLETE_BASIS');
  if(value.transformationEvidence.some(ref=>!basis.row.data.candidate.assertion.metadata.inputRefs?.includes(ref)||!closure.records.has(ref)))throw Error('READ_ANALYSIS_BASIS_EVIDENCE');
 }
 if(request.operation===analysisOperations.Aggregate&&request.parameters?.method==='sum'&&request.parameters.basis_ref!==b.basis)throw Error('READ_ANALYSIS_BASIS_REQUIRED');
 const payload={schema:request.operation===analysisOperations.Chronological?'wls.read-chronological-input.v1':'wls.read-analysis-input.v1',records,parameters:request.parameters,coverage:request.coverage};
 return {payload,request,bindingRefs,guard};
}
export async function prepareReadAnalysis(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 const {payload,request,bindingRefs,guard}=await resolveReadAnalysisInput(ledger,{inputRef,product,cutoff});
 await assertGuard(ledger,guard);
 const occurrence=await pipelineCall({action:'analyze',operation:request.operation,inputRefs:[inputRef,...bindingRefs],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,purpose:request.purpose,operation:request.operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
