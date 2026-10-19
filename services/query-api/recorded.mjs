/** Rights-aware projections read from native Ledger, never a second canonical store. */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {parseTime,QueryError} from './query.mjs';
import {resolveSourceRows,reopenRetained,retainDocument,eligible} from '../pipeline/runtime.mjs';
import {policyEpoch,checkServing} from '../pipeline/access.mjs';
const fail=(code,message)=>{throw new QueryError(code,message);};
export async function retainProjection(ledger,{id,occurrenceRef,inputRefs,product,inputCutoff,authority,conditions}){
 const occurrence=await reopenRetained(ledger,occurrenceRef);
 if(occurrence.status!=='completed')throw Error('COMPLETED_NCP_OCCURRENCE_REQUIRED');
 const native=occurrence.result;
 const retained=await ledger.read(occurrenceRef),metadata=retained.row.data.candidate.assertion.metadata;
 if(metadata.product!==product||metadata.cutoff!==inputCutoff||JSON.stringify(metadata.inputRefs)!==JSON.stringify(inputRefs))throw Error('PROJECTION_OCCURRENCE_BINDING');
 const purpose=metadata.purpose;
 const rows=await resolveSourceRows(ledger,inputRefs,{cutoff:inputCutoff,product,purpose});
 const at=new Date().toISOString();
 const document={schema:'wls.recorded-projection.v2',product,inputCutoff,inputRefs,occurrenceRef,
  nativeExecutionId:native.execution_id,nativeResultId:native.result_id,nativeRecordDigest:native.record_digest,
  sourceRowIds:rows.map(r=>r.id),coverage:{state:'partial',reason:'Only explicitly retained source captures are present; absent sources are gaps.'},
  scope:'Canonical admission of documented capture/normalization/execution records is not independent authentication or physical-truth acceptance.'};
 return retainDocument(ledger,{id,kind:'wls:recorded-projection',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:[...inputRefs,occurrenceRef],product,inputCutoff,...(purpose===undefined?{}:{purpose})},publishedAt:at,capturedAt:at,availableAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}
export function recordedReader(ledger,{projectionRefs,purpose}){
 if(!projectionRefs||Object.keys(projectionRefs).some(k=>!['corridor','materials','procurement'].includes(k)))throw Error('PINNED_PROJECTION_REFS_REQUIRED');
 if(purpose!==undefined&&(typeof purpose!=='string'||!purpose.trim()||purpose.length>256||purpose.includes('\0')))throw Error('EXPLICIT_READ_PURPOSE_REQUIRED');
 const deliveries=new WeakMap();
 async function fence(guard){try{await checkServing(ledger,guard.epoch,guard.rows,guard.product);}catch{fail('rights-blocked','Current access permission is unavailable or changed');}}
 async function deliver(value,guard){await fence(guard);deliveries.set(value,guard);return value;}
 async function load(product,viewCutoff,requestedPurpose=purpose){
  if(purpose!==undefined&&requestedPurpose!==purpose)fail('rights-blocked','Requested purpose is outside this reader scope');
  const epoch=await policyEpoch(ledger);
  const id=projectionRefs[product];if(!id)fail('unavailable','No admitted recorded projection for this product');
  const retained=await ledger.read(id);
  if(retained.row.predicate!=='wls:recorded-projection')fail('unavailable','Projection document binding failed');
  const boundPurpose=retained.row.data.candidate.assertion.metadata?.purpose;
  if(boundPurpose!==undefined&&boundPurpose!==requestedPurpose)fail('rights-blocked','Projection purpose does not match this read');
  if(Math.max(parseTime(retained.row.data.candidate.knownAt),parseTime(retained.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Projection result was unavailable at this view cutoff');
  const document=parseStrict(retained.bytes.toString('utf8'));
  if(document.schema!=='wls.recorded-projection.v2'||document.product!==product)fail('unavailable','Recorded projection contract failed');
  let rows;try{rows=await resolveSourceRows(ledger,document.inputRefs,{cutoff:document.inputCutoff,product,purpose:requestedPurpose});}catch(error){if(/SOURCE_RIGHTS|CURRENT_ACCESS/.test(error.message))fail('rights-blocked','Current access permission is unavailable or changed');throw error;}
  if(JSON.stringify(rows.map(r=>r.id))!==JSON.stringify(document.sourceRowIds))fail('unavailable','Pinned source membership changed');
  const occurrence=await ledger.read(document.occurrenceRef);
  if(Math.max(parseTime(occurrence.row.data.candidate.knownAt),parseTime(occurrence.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Execution result was unavailable at view cutoff');
  // Bind permissions even for an empty normalized document. A zero-row source
  // must not evade expiry checks on cached delivery.
  const accessRows=[];
  for(const ref of document.inputRefs){const item=await ledger.read(ref),m=item.row.data.candidate.assertion.metadata;accessRows.push({qualificationRef:m.qualificationRecordRef,sourceId:m.sourceId,...(requestedPurpose===undefined?{}:{requiredPurposes:[requestedPurpose]})});}
  const guard={epoch,rows:accessRows,product,purpose:requestedPurpose};await fence(guard);return {retained,document,rows,guard};
 }
 return {
  async frozenRetrieval(product,cutoff,registryRefs,scope){
   if(!scope||scope.product!==product||scope.action!=='internal-display'||typeof scope.purpose!=='string'||!scope.purpose.trim()||scope.purpose.length>256||scope.purpose.includes('\0'))fail('rights-blocked','Explicit retrieval purpose is required');
   const loaded=await load(product,cutoff,scope.purpose),{document,rows,guard}=loaded;
   const records=new Map(),edges=[],visiting=new Set();
   async function visit(id){
    if(records.has(id))return;if(visiting.has(id))throw Error('COMPUTATIONAL_DEPENDENCY_CYCLE');if(records.size+visiting.size>=5000)throw Error('RETRIEVAL_CLOSURE_BUDGET');visiting.add(id);
    const item=await ledger.read(id),candidate=item.row.data.candidate;
    if(Math.max(parseTime(candidate.knownAt),parseTime(item.row.data.ruling.ruledAt))>parseTime(cutoff))throw Error('RETRIEVAL_DEPENDENCY_AFTER_CUTOFF');
    const record={id,revision:candidate.provenance.artifactDigest},metadata=candidate.assertion.metadata??{},dependencies=[];
    const binding=metadata.accessBinding;
    if(binding){
     if(Object.keys(binding).sort().join(',')!=='qualificationRef,sourceId'||typeof binding.sourceId!=='string')fail('rights-blocked','Dependency access binding is unavailable');
     dependencies.push([binding.qualificationRef,'execution-input']);
    }
    if(item.row.predicate==='wls:normalized-source-rows'){dependencies.push([metadata.rawRecordRef,'extracted-from'],[metadata.qualificationRecordRef,'execution-input']);}
    if(item.row.predicate==='wls:rights-qualification'){const q=parseStrict(item.bytes.toString('utf8'));for(const gate of Object.values(q.gates))if(gate.reviewedTermsRef)dependencies.push([gate.reviewedTermsRef,'execution-input']);}
    for(const ref of metadata.inputRefs??[])dependencies.push([ref,'derived-from']);
    for(const [ref,role] of dependencies){if(!ref)throw Error('RETRIEVAL_DEPENDENCY_MISSING');await visit(ref);edges.push({source:record,role,target:records.get(ref).record});}
    if(binding){
     const retainedPolicy=await ledger.read(binding.qualificationRef),q=parseStrict(retainedPolicy.bytes.toString('utf8'));
     if(retainedPolicy.row.predicate!=='wls:rights-qualification'||!Array.isArray(q.recordRefs)||!q.recordRefs.includes(id))fail('rights-blocked','Dependency qualification scope is unavailable');
     for(const action of ['access','retention','transformation','internal-display'])if(!eligible(q,binding.sourceId,product,action,parseTime(cutoff)))fail('rights-blocked','Dependency historical permission is unavailable');
     guard.rows.push({qualificationRef:binding.qualificationRef,sourceId:binding.sourceId,requiredActions:['access'],requiredPurposes:[scope.purpose]});
    }
    visiting.delete(id);records.set(id,{record,kind:item.row.predicate,value:['wls:retrieval-ontology','wls:dependency-role-registry'].includes(item.row.predicate)?parseStrict(item.bytes.toString('utf8')):null});
   }
   // Original source documents can be non-JSON. Their bytes are verified by
   // native readback; only typed registry/metadata documents need parsing.
   await visit(projectionRefs[product]);for(const ref of registryRefs)await visit(ref);
   const documents=document.inputRefs.map(id=>({record:records.get(id).record,text:rows.filter(r=>r.admissionRef===id).map(r=>r.summary).join('\n'),embedding:null}));
   const uniqueEdges=[...new Map(edges.map(e=>[digest(e),e])).values()];await fence(guard);
   const value={documents,relations:[],records:[...records.values()],prerequisites:uniqueEdges,coverage:document.coverage,currentAccessEpoch:guard.epoch,guardProjectionRef:projectionRefs[product]};
   deliveries.set(value,guard);return value;
  },
  async authorizeDelivery(value){const guard=deliveries.get(value);if(!guard)fail('rights-blocked','Delivery is not bound to an authorized read');await fence(guard);},
  async analysisContext({product,projectionRef,cutoff}){
   if(projectionRefs[product]!==projectionRef)fail('unavailable','Analysis does not match the pinned product projection');
   const {document,guard}=await load(product,cutoff),native=await reopenRetained(ledger,document.occurrenceRef),result=native.result;
   if(native.status!=='completed'||!result||result.execution_id!==document.nativeExecutionId||result.result_id!==document.nativeResultId||result.record_digest!==document.nativeRecordDigest)fail('unavailable','Retained analysis binding failed');
   return deliver({schema:'wls.analysis-context.v1',product,projectionRef,cutoff,inputCutoff:document.inputCutoff,executionRef:document.occurrenceRef,resultRef:result.result_id,payload:result.data.nativeOutput,coverage:document.coverage,physicalAcceptance:'not-established'},guard);
  },
  async query(params){
   for(const key of params.keys())if(!['product','cutoff','mode','limit','cursor','snapshot'].includes(key)||params.getAll(key).length!==1)fail('malformed','Unknown or duplicate parameter');
   const product=params.get('product')??'corridor',cutoff=params.get('cutoff');
   if(!['corridor','materials','procurement'].includes(product)||!cutoff)fail('malformed','Product and explicit view cutoff required');
   const mode=params.get('mode')??'system-available-as-of';if(mode!=='system-available-as-of')fail('unsupported','Recorded view currently requires system-available-as-of');
   parseTime(cutoff);const limit=Number(params.get('limit')??100);if(!/^[1-9]\d{0,2}$/.test(params.get('limit')??'100')||limit>100)fail('limit-exceeded','Page limit 1..100');
   const {retained,document,rows,guard}=await load(product,cutoff);
   const binding=digest({projection:projectionRefs[product],digest:retained.row.data.candidate.provenance.artifactDigest,cutoff,product,limit});
   const snapshot='recorded-projection:'+binding.slice(7);let offset=0;
   if(params.has('snapshot')&&params.get('snapshot')!==snapshot)fail('stale','Pinned snapshot mismatch');
   if(params.has('cursor')){
    try{if(params.get('snapshot')!==snapshot)throw Error();const token=params.get('cursor');if(token.length>1024||!/^[\w-]+$/.test(token))throw Error();
     const c=parseStrict(Buffer.from(token,'base64url').toString());if(Object.keys(c).sort().join(',')!=='binding,offset'||c.binding!==binding||!Number.isSafeInteger(c.offset)||c.offset<0||c.offset>rows.length)throw Error();offset=c.offset;
    }catch{fail('stale','Recorded cursor binding failed');}
   }
   const selected=rows.slice(offset,offset+limit).map(row=>({...row,assertion:{value:row.summary,availableAt:row.availableAt,
    clocks:{usable:{value:row.availableAt},publication:{value:row.publisherPublishedAt??null},event:{value:row.eventAt},received:{value:row.receivedAt},admitted:{value:row.admittedAt},effectiveStart:{value:row.effectiveFrom??null},effectiveEnd:{value:row.effectiveTo??null},correctionLearned:{value:row.correctionLearnedAt??null},trustedTimestamp:{value:null}},
    support:row.support.map(s=>({...s,digest:s.spanDigest,artifactRef:row.admissionRef}))}}));
   return deliver({schemaId:'wls.ProjectionEnvelope.v2',schemaVersion:'2.0.0',id:snapshot,dataMode:'recorded',canonicalAdmission:true,
    admissionRef:projectionRefs[product],releaseRef:retained.row.data.releaseId,cutoff,inputCutoff:document.inputCutoff,queryMode:mode,
    availableAt:retained.row.data.candidate.knownAt,executionRef:document.occurrenceRef,inputRefs:document.inputRefs,coverage:document.coverage,limitations:[document.scope],rows:selected,
    parameters:[{name:'product',value:product}],
    nextCursor:offset+limit<rows.length?Buffer.from(JSON.stringify({binding,offset:offset+limit})).toString('base64url'):null,outputRefs:selected.map(r=>r.id)},guard);
  },
  async evidence(id){
   // Only source-row documents reachable through this reader's pinned products.
   for(const product of Object.keys(projectionRefs)){
    const {document,guard}=await load(product,new Date().toISOString());
    if(!document.inputRefs.includes(id))continue;
    const rows=await resolveSourceRows(ledger,[id],{cutoff:document.inputCutoff,product,purpose:guard.purpose});
    return deliver({id,kind:'exact-source-support',rows:rows.map(r=>({id:r.id,support:r.support,sourceUrl:r.sourceUrl})),internalDisplay:true,exportPermission:'not-granted-by-read-route'},guard);
   }
   fail('not-found','Evidence is not in the pinned projection');
  },
  async analysis(product){const {document,guard}=await load(product,new Date().toISOString());return deliver(await reopenRetained(ledger,document.occurrenceRef),guard);}
 };
}
