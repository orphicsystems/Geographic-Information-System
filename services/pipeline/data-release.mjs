/** Maintained industrial release projection over native Ledger packets.
 * No alternate store, identity heuristic, source collector, NCP execution or sender.
 */
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {retainDocument,eligible} from './runtime.mjs';
import {recordedPacketContext,reopenRecordedPacket} from './packets.mjs';
import {readDecision} from './decisions.mjs';
import {permitsPurposes} from './access.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
import {parseTime} from '../query-api/query.mjs';
import {previewExport} from '../query-api/control-policy.mjs';
const releaseSchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.industrial-data-release.v1.json',import.meta.url),'utf8')));
const products=['materials','corridor','procurement'];
const maxBytes=1048576;
const text=v=>typeof v==='string'&&v.trim()&&Buffer.byteLength(v)<=256&&!v.includes('\0');
const same=(a,b)=>digest(a)===digest(b);
function request(v){
 if(!v||Object.keys(v).sort().join(',')!=='cutoff,datasetId,materialProfileId,packetRefs,purpose,revision'
  ||![v.datasetId,v.revision,v.purpose].every(text)
  ||!['tradewind-polyethylene','polypropylene-historical'].includes(v.materialProfileId)
  ||!v.packetRefs||Object.keys(v.packetRefs).sort().join(',')!=='corridor,materials,procurement'
  ||Object.values(v.packetRefs).some(x=>x!==null&&!text(x)))throw Error('DATA_RELEASE_SCOPE');
 parseTime(v.cutoff);return structuredClone(v);
}
function bound(value){if(Buffer.byteLength(JSON.stringify(value))>maxBytes)throw Error('DATA_RELEASE_BYTE_BUDGET');return value;}
const ref=item=>({id:item.row.recordId,kind:item.row.predicate,digest:sha(item.bytes),recordedAt:item.row.data.candidate.knownAt,admittedAt:item.row.data.ruling.ruledAt});
async function compose(ledger,input){
 input=request(input);const slots={},contexts=[],records=new Map(),assertions=[],frames=[],reviews=[],findings=[],freshness=[];
 for(const product of products){
  const id=input.packetRefs[product];
  if(id===null){slots[product]={status:'missing',packetRef:null};continue;}
  const context=await recordedPacketContext(ledger,id),{packet,closure}=context;
  if(packet.product!==product||packet.purpose!==input.purpose||parseTime(packet.viewCutoff)>parseTime(input.cutoff)
   ||Math.max(parseTime(context.packetRecord.row.data.candidate.knownAt),parseTime(context.packetRecord.row.data.ruling.ruledAt))>parseTime(input.cutoff))throw Error('DATA_RELEASE_PACKET_SCOPE');
  await (await reopenRecordedPacket(ledger,id)).authorizeDelivery();contexts.push(context);
  slots[product]={status:'retained',packetRef:id,packetDigest:packet.packetDigest,inputCutoff:packet.inputCutoff,
   viewCutoff:packet.viewCutoff,omittedByteRefs:packet.manifest.filter(e=>!e.included).map(e=>e.id),lineage:packet.lineage};
  for(const entry of packet.manifest){
   const item=closure.records.get(entry.id),reference=ref(item),previous=records.get(entry.id);
   if(previous&&!same(previous,reference))throw Error('DATA_RELEASE_IMMUTABLE_ID_CONFLICT');
   records.set(entry.id,reference);if(records.size>128)throw Error('DATA_RELEASE_RECORD_BUDGET');
   if(product==='materials'&&item.row.predicate==='wls:normalized-source-rows'){
    for(const row of parseStrict(item.bytes.toString('utf8')).rows){
     const profile=row.productProfileId??(row.sourceId==='comtrade-preview'?'polypropylene-historical':null);
     if(profile!==input.materialProfileId)throw Error('DATA_RELEASE_MATERIAL_PROFILE');
    }
   }
   // Content-derived fields require the packet's explicit byte permission.
   if(!entry.included)continue;
   const m=item.row.data.candidate.assertion.metadata;
   if(item.row.predicate==='wls:normalized-source-rows'){
    const rows=parseStrict(item.bytes.toString('utf8')).rows;
    for(const row of rows){
     if(product==='materials'&&(row.productProfileId??'polypropylene-historical')!==input.materialProfileId)throw Error('DATA_RELEASE_MATERIAL_PROFILE');
     if(assertions.length>=512)throw Error('DATA_RELEASE_ASSERTION_BUDGET');
     const raw=closure.records.get(m.rawRecordRef)?.bytes;
     const support=Array.isArray(row.support)?row.support:[];
     const exact=support.length>0&&support.every(s=>raw&&s.artifactDigest===sha(raw)&&Number.isSafeInteger(s.byteStart)&&Number.isSafeInteger(s.byteEnd)&&s.byteStart>=0&&s.byteEnd>s.byteStart&&s.byteEnd<=raw.length&&sha(raw.subarray(s.byteStart,s.byteEnd))===s.spanDigest);
     assertions.push({product,sourceId:row.sourceId,assertionId:row.id,recordRef:entry.id,payloadDigest:digest(row),
      recordedAt:reference.recordedAt,validFrom:row.effectiveFrom??null,validTo:row.effectiveTo??null,
      sourceRecordRef:m.rawRecordRef,qualificationRef:m.qualificationRecordRef,exactByteSupport:exact});
    }
   }
   if(item.row.predicate==='wls:collector-document'){
    const captured=item.row.data.candidate.provenance.capturedAt;
    freshness.push({product,recordRef:entry.id,capturedAt:captured,ageAtCutoffSeconds:(parseTime(input.cutoff)-parseTime(captured))/1000,
     method:'cutoff-minus-recorded-capture',publisherFreshness:'not-established'});
   }
   if(item.row.predicate==='wls:frame-projection'&&packet.targetRefs.includes(entry.id)){
    const frame=parseStrict(item.bytes.toString('utf8'));
    if(frame.product!==product||frame.physicalTruthAttested!==false)throw Error('DATA_RELEASE_FRAME_SCOPE');
    frames.push({product,recordRef:entry.id,inputCutoff:frame.inputCutoff,effectiveAt:frame.effectiveAt,
     entities:frame.projection.entities,resolutions:frame.resolutions,coverageWarnings:frame.projection.coverageWarnings});
   }
   if(item.row.predicate==='wls:review-decision'){
    const decision=readDecision(item);reviews.push({recordRef:entry.id,...decision});
   }
   if(item.row.predicate==='wls:retained-verification')findings.push({recordRef:entry.id,report:parseStrict(item.bytes.toString('utf8'))});
  }
 }
 const unique=values=>[...new Map(values.map(v=>[digest(v),v])).values()].sort((a,b)=>digest(a).localeCompare(digest(b)));
 const sourceAssertions=unique(assertions),reviewedProjections=unique(frames),reviewHistory=unique(reviews);
 const checked=sourceAssertions.filter(a=>a.exactByteSupport).length;
 const snapshot=bound({schema:'wls.industrial-release-snapshot.v1',slots,
  records:[...records.values()].sort((a,b)=>a.id.localeCompare(b.id)),sourceAssertions,reviewedProjections,reviewHistory,
  verificationReports:unique(findings),freshness:unique(freshness),
  quality:{productCoverage:{present:contexts.length,expected:3},sourceAssertions:sourceAssertions.length,
   exactByteCitationCoverage:{numerator:checked,denominator:sourceAssertions.length,value:sourceAssertions.length?checked/sourceAssertions.length:null},
   entityConflictCount:reviewedProjections.reduce((sum,f)=>sum+f.entities.filter(e=>e.status==='conflict').length,0),
   unresolvedIdentityCount:reviewedProjections.reduce((sum,f)=>sum+f.entities.flatMap(e=>e.alternatives).filter(a=>a.identity?.status!=='adjudicated').length,0),
   identityReviewConflictCount:reviewedProjections.reduce((sum,f)=>sum+f.resolutions.filter(r=>r.status==='conflict').length,0),
   falseEntityLinkRate:null,analystValue:null,marketCoverage:null},
  verification:{method:'native-packet-digest-and-Ledger-readback; selected-source-span-byte-digest',
   targetRefs:Object.values(input.packetRefs).filter(Boolean),evidenceRefs:[...records.keys()].sort(),
   sourceTruth:'not-established',identityTruth:'reviewer-testimony',semanticCitationSupport:'not-adjudicated',execution:'reopen-only'},
  physicalTruthAttested:false});
 return {input,snapshot,contexts};
}
function changes(before,after){
 const old=new Map((before?.records??[]).map(r=>[r.id,r.digest])),next=new Map(after.records.map(r=>[r.id,r.digest]));
 for(const [id,d]of next)if(old.has(id)&&old.get(id)!==d)throw Error('DATA_RELEASE_IMMUTABLE_ID_CONFLICT');
 return {addedRefs:[...next.keys()].filter(id=>!old.has(id)),removedFromSelectionRefs:[...old.keys()].filter(id=>!next.has(id)),
  retainedRefs:[...next.keys()].filter(id=>old.has(id)),
  reviewTransitions:after.reviewHistory.filter(r=>!(before?.reviewHistory??[]).some(p=>p.recordRef===r.recordRef))
   .map(r=>({decisionRef:r.recordRef,kind:r.kind,scopeKey:r.scopeKey,status:r.status,supersedesRefs:r.supersedesRefs,evidenceRefs:r.evidenceRefs})),
  removalMeaning:'Not selected in this release; earlier Ledger history is not deleted.'};
}
async function load(ledger,id){
 const item=await ledger.read(id);if(item.row.predicate!=='wls:industrial-data-release')throw Error('DATA_RELEASE_RECORD');
 const release=parseStrict(item.bytes.toString('utf8')),{releaseDigest,...body}=release;
 if(release.schema!=='wls.industrial-data-release.v1'||release.physicalTruthAttested!==false||release.externalDelivery!==false
  ||releaseDigest!==digest(body)||id!=='wls:data-release:'+releaseDigest.slice(7))throw Error('DATA_RELEASE_INTEGRITY');
 releaseSchema.parse(release);
 const metadata=item.row.data.candidate.assertion.metadata;
 if(metadata.datasetId!==release.input.datasetId||metadata.revision!==release.input.revision||parseTime(release.createdAt)!==parseTime(item.row.data.candidate.knownAt)||parseTime(release.createdAt)!==parseTime(item.row.data.ruling.ruledAt)||parseTime(release.input.cutoff)>parseTime(release.createdAt))throw Error('DATA_RELEASE_RECORD_BINDING');
 const composed=await compose(ledger,release.input);
 if(!same(composed.snapshot,release.snapshot)||!same(item.row.data.candidate.assertion.metadata.inputRefs,
   [...Object.values(release.input.packetRefs).filter(Boolean),...(release.previousReleaseRef?[release.previousReleaseRef]:[])]))throw Error('DATA_RELEASE_RECOMPOSITION');
 return {...composed,release,item};
}
async function fence(contexts){const permits=[];for(const c of contexts)permits.push(await c.authorizeContext());return deliveryPermit(...permits);}
export async function retainIndustrialRelease(ledger,{input,previousReleaseRef=null,authority,conditions,at=new Date().toISOString()}){
 const composed=await compose(ledger,input),prior=previousReleaseRef?await load(ledger,previousReleaseRef):null;
 if(parseTime(input.cutoff)>parseTime(at)||prior&&(['datasetId','purpose','materialProfileId'].some(key=>prior.release.input[key]!==input[key])||prior.release.input.revision===input.revision||parseTime(prior.release.input.cutoff)>parseTime(input.cutoff)))throw Error('DATA_RELEASE_VERSION');
 const body=bound({schema:'wls.industrial-data-release.v1',input:composed.input,snapshot:composed.snapshot,previousReleaseRef,
  changeFeed:changes(prior?.snapshot,composed.snapshot),createdAt:at,physicalTruthAttested:false,externalDelivery:false,
  limitations:['Canonical means a maintained reviewed record, not absolute truth. Source assertions and reviewed projections remain separate.',
   'Exact byte support is not semantic truth. False-link rate and user value require independent adjudication.',
   'Recomposition reopens retained packets; it does not reexecute NCP analysis or acquire sources.']});
 const release=bound({...body,releaseDigest:digest(body)}),id='wls:data-release:'+release.releaseDigest.slice(7);
 releaseSchema.parse(release);
 await fence([...composed.contexts,...(prior?.contexts??[])]);
 const retained=await retainDocument(ledger,{id,kind:'wls:industrial-data-release',bytes:Buffer.from(JSON.stringify(release)),
  metadata:{inputRefs:[...Object.values(input.packetRefs).filter(Boolean),...(previousReleaseRef?[previousReleaseRef]:[])],datasetId:input.datasetId,revision:input.revision},
  publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 return {id:retained.id,release};
}
export async function reopenIndustrialRelease(ledger,id){
 const current=await load(ledger,id),prior=current.release.previousReleaseRef?await load(ledger,current.release.previousReleaseRef):null;
 if(!same(current.release.changeFeed,changes(prior?.snapshot,current.snapshot)))throw Error('DATA_RELEASE_DIFF_BINDING');
 const original=digest(current.release);
 const authorizeDelivery=async()=>{
  if(digest(current.release)!==original)throw Error('DATA_RELEASE_RESPONSE_CHANGED');
  // Reload native record/packet identities and policies, not a cached grant.
  const fresh=await load(ledger,id);
  if(!same(fresh.release,current.release))throw Error('DATA_RELEASE_RETAINED_CHANGED');
  const old=fresh.release.previousReleaseRef?await load(ledger,fresh.release.previousReleaseRef):null;
  return fence([...fresh.contexts,...(old?.contexts??[])]);
 };
 await authorizeDelivery();return {release:current.release,authorizeDelivery};
}
export async function prepareIndustrialExport(ledger,id,{recipient,actor,purpose}){
 const current=await load(ledger,id);
 if(purpose!==current.input.purpose)throw Error('DATA_RELEASE_EXPORT_PURPOSE');
 async function authorizeDelivery(){
  if(sha(bytes)!==contentDigest)throw Error('DATA_RELEASE_EXPORT_BYTES_CHANGED');
  const fresh=await load(ledger,id),permits=[];
  const prior=fresh.release.previousReleaseRef?await load(ledger,fresh.release.previousReleaseRef):null;
  for(const context of [...fresh.contexts,...(prior?.contexts??[])]){
   if(context.packet.manifest.some(e=>!e.included))throw Error('DATA_RELEASE_EXPORT_OMITTED_BYTES');
   for(const item of context.closure.records.values())if(item.row.predicate==='wls:rights-qualification'){
    const q=parseStrict(item.bytes.toString('utf8'));
    if(!permitsPurposes(q,[purpose])||!['redistribution','commercial-use'].every(action=>eligible(q,q.sourceId,context.packet.product,action,Date.now())))throw Error('DATA_RELEASE_EXPORT_RIGHTS');
    permits.push({validUntil:Math.min(parseTime(q.gates.redistribution.expiresAt),parseTime(q.gates['commercial-use'].expiresAt))});
   }
   permits.push(await (await reopenRecordedPacket(ledger,context.packetRecord.row.recordId)).authorizeDelivery());
  }
  if(fresh.contexts.length!==3)throw Error('DATA_RELEASE_EXPORT_MISSING_PRODUCT');
  // Diff data also requires the predecessor's current rights.
  permits.push(await (await reopenIndustrialRelease(ledger,id)).authorizeDelivery());
  if(sha(bytes)!==contentDigest)throw Error('DATA_RELEASE_EXPORT_BYTES_CHANGED');
  return deliveryPermit(...permits);
 }
 const bytes=Buffer.from(JSON.stringify(bound({schema:'wls.industrial-data-export.v1',release:current.release,packets:current.contexts.map(c=>c.packet)})));
 const contentDigest=sha(bytes);
 const preview=previewExport({actor,recipient,bytes,rightsAllowed:true});
 await authorizeDelivery();return {bytes,preview,authorizeDelivery};
}
