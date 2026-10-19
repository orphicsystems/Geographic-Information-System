/** Rights-aware projections read from native Ledger, never a second canonical store. */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {parseTime,QueryError} from './query.mjs';
import {resolveSourceRows,reopenRetained,retainDocument} from '../pipeline/runtime.mjs';
const fail=(code,message)=>{throw new QueryError(code,message);};
export async function retainProjection(ledger,{id,occurrenceRef,inputRefs,product,inputCutoff,authority,conditions}){
 const occurrence=await reopenRetained(ledger,occurrenceRef);
 if(occurrence.status!=='completed')throw Error('COMPLETED_NCP_OCCURRENCE_REQUIRED');
 const native=occurrence.result;
 const retained=await ledger.read(occurrenceRef),metadata=retained.row.data.candidate.assertion.metadata;
 if(metadata.product!==product||metadata.cutoff!==inputCutoff||JSON.stringify(metadata.inputRefs)!==JSON.stringify(inputRefs))throw Error('PROJECTION_OCCURRENCE_BINDING');
 const rows=await resolveSourceRows(ledger,inputRefs,{cutoff:inputCutoff,product});
 const at=new Date().toISOString();
 const document={schema:'wls.recorded-projection.v2',product,inputCutoff,inputRefs,occurrenceRef,
  nativeExecutionId:native.execution_id,nativeResultId:native.result_id,nativeRecordDigest:native.record_digest,
  sourceRowIds:rows.map(r=>r.id),coverage:{state:'partial',reason:'Only explicitly retained source captures are present; absent sources are gaps.'},
  scope:'Canonical admission of documented capture/normalization/execution records is not independent authentication or physical-truth acceptance.'};
 return retainDocument(ledger,{id,kind:'wls:recorded-projection',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:[...inputRefs,occurrenceRef],product,inputCutoff},publishedAt:at,capturedAt:at,availableAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}
export function recordedReader(ledger,{projectionRefs}){
 if(!projectionRefs||Object.keys(projectionRefs).some(k=>!['corridor','materials','procurement'].includes(k)))throw Error('PINNED_PROJECTION_REFS_REQUIRED');
 async function load(product,viewCutoff){
  const id=projectionRefs[product];if(!id)fail('unavailable','No admitted recorded projection for this product');
  const retained=await ledger.read(id);
  if(retained.row.predicate!=='wls:recorded-projection')fail('unavailable','Projection document binding failed');
  if(Math.max(parseTime(retained.row.data.candidate.knownAt),parseTime(retained.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Projection result was unavailable at this view cutoff');
  const document=parseStrict(retained.bytes.toString('utf8'));
  if(document.schema!=='wls.recorded-projection.v2'||document.product!==product)fail('unavailable','Recorded projection contract failed');
  const rows=await resolveSourceRows(ledger,document.inputRefs,{cutoff:document.inputCutoff,product});
  if(JSON.stringify(rows.map(r=>r.id))!==JSON.stringify(document.sourceRowIds))fail('unavailable','Pinned source membership changed');
  const occurrence=await ledger.read(document.occurrenceRef);
  if(Math.max(parseTime(occurrence.row.data.candidate.knownAt),parseTime(occurrence.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Execution result was unavailable at view cutoff');
  return {retained,document,rows};
 }
 return {
  async query(params){
   for(const key of params.keys())if(!['product','cutoff','mode','limit','cursor','snapshot'].includes(key)||params.getAll(key).length!==1)fail('malformed','Unknown or duplicate parameter');
   const product=params.get('product')??'corridor',cutoff=params.get('cutoff');
   if(!['corridor','materials','procurement'].includes(product)||!cutoff)fail('malformed','Product and explicit view cutoff required');
   const mode=params.get('mode')??'system-available-as-of';if(mode!=='system-available-as-of')fail('unsupported','Recorded view currently requires system-available-as-of');
   parseTime(cutoff);const limit=Number(params.get('limit')??100);if(!/^[1-9]\d{0,2}$/.test(params.get('limit')??'100')||limit>100)fail('limit-exceeded','Page limit 1..100');
   const {retained,document,rows}=await load(product,cutoff);
   const binding=digest({projection:projectionRefs[product],digest:retained.row.data.candidate.provenance.artifactDigest,cutoff,product,limit});
   const snapshot='recorded-projection:'+binding.slice(7);let offset=0;
   if(params.has('snapshot')&&params.get('snapshot')!==snapshot)fail('stale','Pinned snapshot mismatch');
   if(params.has('cursor')){
    try{if(params.get('snapshot')!==snapshot)throw Error();const token=params.get('cursor');if(token.length>1024||!/^[\w-]+$/.test(token))throw Error();
     const c=parseStrict(Buffer.from(token,'base64url').toString());if(Object.keys(c).sort().join(',')!=='binding,offset'||c.binding!==binding||!Number.isSafeInteger(c.offset)||c.offset<0||c.offset>rows.length)throw Error();offset=c.offset;
    }catch{fail('stale','Recorded cursor binding failed');}
   }
   const selected=rows.slice(offset,offset+limit).map(row=>({...row,assertion:{value:row.summary,availableAt:row.availableAt,
    clocks:{usable:{value:row.availableAt},published:{value:row.publisherPublishedAt},event:{value:row.eventAt},received:{value:row.receivedAt},admitted:{value:row.admittedAt},effectiveEnd:{value:row.effectiveTo??null}},
    support:row.support.map(s=>({...s,digest:s.spanDigest,artifactRef:row.admissionRef}))}}));
   return {schemaId:'wls.ProjectionEnvelope.v2',schemaVersion:'2.0.0',id:snapshot,dataMode:'recorded',canonicalAdmission:true,
    admissionRef:projectionRefs[product],releaseRef:retained.row.data.releaseId,cutoff,inputCutoff:document.inputCutoff,queryMode:mode,
    availableAt:retained.row.data.candidate.knownAt,executionRef:document.occurrenceRef,inputRefs:document.inputRefs,coverage:document.coverage,limitations:[document.scope],rows:selected,
    parameters:[{name:'product',value:product}],
    nextCursor:offset+limit<rows.length?Buffer.from(JSON.stringify({binding,offset:offset+limit})).toString('base64url'):null,outputRefs:selected.map(r=>r.id)};
  },
  async evidence(id){
   // Only source-row documents reachable through this reader's pinned products.
   for(const product of Object.keys(projectionRefs)){
    const {document}=await load(product,new Date().toISOString());
    if(!document.inputRefs.includes(id))continue;
    const rows=await resolveSourceRows(ledger,[id],{cutoff:document.inputCutoff,product});
    return {id,kind:'exact-source-support',rows:rows.map(r=>({id:r.id,support:r.support,sourceUrl:r.sourceUrl})),internalDisplay:true,exportPermission:'not-granted-by-read-route'};
   }
   fail('not-found','Evidence is not in the pinned projection');
  },
  async analysis(product){const {document}=await load(product,new Date().toISOString());return reopenRetained(ledger,document.occurrenceRef);}
 };
}
