/** Headless FrameMapper assembly from admitted source rows and explicit reviews.
 * This module imports no freight, carrier, spending, web or MCP command routes.
 */
import {economyProjection} from '../../adapters/framemapper/projection.ts';
import {digest} from '../../contracts/codec.ts';
import {decisionsAsOf} from './decisions.mjs';
import {retainDocument,resolveSourceRows,reopenRetained} from './runtime.mjs';
import {recordClosure,closureGuard,assertGuard,refs} from './lineage.mjs';
import {parseTime} from '../query-api/query.mjs';
export async function retainFrameProjection(ledger,{inputRefs,product,inputCutoff,effectiveAt,reviewScopes=[],sourceFailures=[],occurrenceRef=null,purpose,authority,conditions,at=new Date().toISOString()}){
 if(!['materials','corridor','procurement'].includes(product)||!refs(inputRefs,100)||!Array.isArray(reviewScopes)||reviewScopes.length>32||new Set(reviewScopes.map(s=>s.kind+'\0'+s.scopeKey)).size!==reviewScopes.length||!Array.isArray(sourceFailures)||sourceFailures.length>32||sourceFailures.some(s=>!s||Object.keys(s).sort().join(',')!=='reason,sourceId'||typeof s.sourceId!=='string'||!s.sourceId||s.sourceId.length>256||typeof s.reason!=='string'||!s.reason||s.reason.length>1024)||parseTime(inputCutoff)>parseTime(at))throw Error('FRAME_PROJECTION_CONTRACT');
 parseTime(effectiveAt);
 const resolutions=[];
 for(const scope of reviewScopes){
  if(!scope||Object.keys(scope).sort().join(',')!=='kind,scopeKey'||!['entity-identity','classification','relationship','procurement-revision'].includes(scope.kind))throw Error('FRAME_REVIEW_SCOPE');
  resolutions.push(await decisionsAsOf(ledger,{...scope,cutoff:inputCutoff,effectiveAt}));
 }
 const decisionRefs=[...new Set(resolutions.flatMap(r=>r.versions.map(v=>v.id)))];
 const closure=await recordClosure(ledger,[...inputRefs,...decisionRefs,...(occurrenceRef?[occurrenceRef]:[])],at),guard=await closureGuard(ledger,closure,product,inputCutoff);
 const rows=await resolveSourceRows(ledger,inputRefs,{cutoff:inputCutoff,product,purpose});
 let execution=null;
 if(occurrenceRef){
  const r=closure.records.get(occurrenceRef),m=r.row.data.candidate.assertion.metadata;
  if(r.row.predicate!=='wls:ncp-occurrence'||m.product!==product||(purpose!==undefined&&m.purpose!==purpose)||m.cutoff!==inputCutoff||digest(m.inputRefs)!==digest(inputRefs))throw Error('FRAME_OCCURRENCE_BINDING');
  const o=await reopenRetained(ledger,occurrenceRef);execution={occurrenceRef,status:o.status,executionId:o.execution.execution_id,resultId:o.result?.result_id??null};
 }
 const candidates=rows.map(row=>{
  const providerKey=row.identity?{namespace:row.identity.namespace,key:row.identity.providerKey}:{namespace:row.providerId??row.sourceId,key:row.id};
  const matches=resolutions.filter(r=>r.kind==='entity-identity'&&r.status==='accepted'&&r.resolution.providerKeys.some(p=>p.namespace===providerKey.namespace&&p.key===providerKey.key));
  const canonical=[...new Set(matches.map(r=>digest({namespace:r.resolution.namespace,id:r.resolution.canonicalId})))];
  // Encoding is injective; ':' in either namespace/key cannot alias another pair.
  const key=canonical.length===1?JSON.stringify([matches[0].resolution.namespace,matches[0].resolution.canonicalId]):JSON.stringify([providerKey.namespace,providerKey.key]);
  return {id:row.id,providerId:row.providerId??row.sourceId,sourceId:row.sourceId,entityId:key,availableAt:row.availableAt,admissionRef:row.admissionRef,
   value:row,evidenceRefs:[row.admissionRef],providerKey,
   identity:{status:canonical.length===1?'adjudicated':canonical.length>1?'conflict':'candidate',canonicalRef:canonical.length===1?{namespace:matches[0].resolution.namespace,id:matches[0].resolution.canonicalId}:null,decisionRefs:matches.flatMap(r=>r.decisionRefs)}};
 });
 const projection=economyProjection(candidates,inputCutoff,sourceFailures);
 const document={schema:'wls.retained-frame-projection.v1',product,inputRefs,inputCutoff,effectiveAt,authoredAt:at,projection,resolutions,execution,
  physicalTruthAttested:false,limitations:['Accepted identity reviews identify records; they do not establish manufacturing capability, shipments or geometric fusion. Scalar-weighted matrix compilation is not used.']};
 const id='wls:frame-projection:'+digest(document).slice(7);await assertGuard(ledger,guard);
 return retainDocument(ledger,{id,kind:'wls:frame-projection',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:[...inputRefs,...decisionRefs,...(occurrenceRef?[occurrenceRef]:[])],product,inputCutoff,...(purpose===undefined?{}:{purpose})},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}

/** Inspect an explicitly authored state snapshot; do not infer missing source fields. */
export async function inspectFrameStateRetained(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 const {pipelineCall,pipelineBytes,requireExecutionAuthor}=await import('./runtime.mjs');
 const {parseStrict}=await import('../../contracts/codec.ts');
 requireExecutionAuthor(authority,conditions);
 if(!['materials','corridor','procurement'].includes(product))throw Error('FRAME_STATE_PRODUCT');
 const closure=await recordClosure(ledger,[inputRef],cutoff),input=closure.records.get(inputRef),metadata=input.row.data.candidate.assertion.metadata;
 if(input.row.predicate!=='wls:framemapper-economy-input'||!metadata.accessBinding)throw Error('FRAME_STATE_ACCESS_BINDING');
 const q=closure.records.get(metadata.accessBinding.qualificationRef);
 if(q?.row.predicate!=='wls:rights-qualification'||!parseStrict(q.bytes.toString('utf8')).recordRefs?.includes(inputRef))throw Error('FRAME_STATE_QUALIFICATION_SCOPE');
 const guard=await closureGuard(ledger,closure,product,cutoff),d=parseStrict(input.bytes.toString('utf8'));
 if(Object.keys(d).sort().join(',')!=='bindings,schema,state'||d.schema!=='wls.retained-framemapper-economy-input.v1'||!Array.isArray(d.bindings)||d.bindings.length>512)throw Error('FRAME_STATE_CONTRACT');
 const recordIds=new Set(['entities','observations','flows','capacities','dependencies','events'].flatMap(k=>{if(!Array.isArray(d.state?.[k]))throw Error('FRAME_STATE_COLLECTION');return d.state[k].map(r=>r.id);})),seen=new Set();
 for(const b of d.bindings){if(!b||Object.keys(b).sort().join(',')!=='evidenceRefs,recordId'||!recordIds.has(b.recordId)||seen.has(b.recordId)||!refs(b.evidenceRefs,32)||b.evidenceRefs.some(ref=>ref===inputRef||!closure.records.has(ref)))throw Error('FRAME_STATE_EVIDENCE_BINDING');seen.add(b.recordId);}
 if(seen.size!==recordIds.size)throw Error('FRAME_STATE_EVIDENCE_BINDING');
 const operation='wls.framemapper.inspect-state.v1',payload={schema:'wls.framemapper-economy-request.v1',inputRef,state:d.state};
 await assertGuard(ledger,guard);const occurrence=await pipelineCall({action:'analyze',operation,inputRefs:[inputRef],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
