/** Canonical retained packet composition. There is deliberately no sender here. */
import {digest,parseStrict} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {retainDocument,reopenRetained,eligible} from './runtime.mjs';
import {recordClosure,closureGuard,assertGuard,describeLineage,refs} from './lineage.mjs';
import {policyEpoch,permitsPurposes} from './access.mjs';
import {parseTime} from '../query-api/query.mjs';
import {deliveryPermit} from './delivery-permit.mjs';
const maxWire=1048576;
function qualification(item){if(item?.row.predicate!=='wls:rights-qualification')throw Error('PACKET_QUALIFICATION_REQUIRED');return parseStrict(item.bytes.toString('utf8'));}
async function packetScope(ledger,closure,ref,product,at,purpose){
 const q=qualification(closure.records.get(ref));
 if(!permitsPurposes(q,purpose===undefined?[]:[purpose])||q.sourceId!=='wls:authored-documents'||!refs(q.recordRefs)||!refs(q.referenceRefs)||[...closure.records.keys()].some(id=>!q.referenceRefs.includes(id))||!eligible(q,q.sourceId,product,'internal-display',parseTime(at)))throw Error('PACKET_AUTHORED_SCOPE_REQUIRED');
 const g={epoch:await policyEpoch(ledger),rows:[{qualificationRef:ref,sourceId:q.sourceId,...(purpose===undefined?{}:{requiredPurposes:[purpose]})}],product};await assertGuard(ledger,g);return {q,guard:g};
}
function sourceBindings(closure){
 const direct=new Map(),sourceRaw=new Set();
 const add=(id,q)=>{const s=direct.get(id)??new Set();s.add(q);direct.set(id,s);};
 for(const [id,r] of closure.records)if(r.row.predicate==='wls:normalized-source-rows'){
  const m=r.row.data.candidate.assertion.metadata,q=qualification(closure.records.get(m.qualificationRecordRef));
  if(q.sourceId!==m.sourceId)throw Error('PACKET_SOURCE_SCOPE');sourceRaw.add(m.rawRecordRef);
  for(const ref of [id,m.rawRecordRef,m.qualificationRecordRef,...closure.records.get(m.qualificationRecordRef).inputs])add(ref,m.qualificationRecordRef);
 }
 for(const [id,r] of closure.records){const b=r.row.data.candidate.assertion.metadata?.accessBinding;if(b){const q=qualification(closure.records.get(b.qualificationRef));if(q.sourceId!==b.sourceId)throw Error('PACKET_SOURCE_SCOPE');
  if(r.row.predicate==='wls:collector-document'){if(!q.recordRefs?.includes(id))throw Error('PACKET_SOURCE_SCOPE');sourceRaw.add(id);}
  for(const ref of [id,b.qualificationRef,...closure.records.get(b.qualificationRef).inputs])add(ref,b.qualificationRef);}}
 for(const [id,r] of closure.records)if(r.row.predicate==='wls:collector-document'&&!sourceRaw.has(id))throw Error('PACKET_UNBOUND_SOURCE_QUALIFICATION');
 const memo=new Map();function all(id){if(memo.has(id))return memo.get(id);const s=new Set(direct.get(id)??[]);for(const input of closure.records.get(id).inputs)for(const q of all(input))s.add(q);memo.set(id,s);return s;}
 for(const id of closure.records.keys())all(id);return memo;
}
export function verifyRecordedPacket(packet){
 if(!packet||packet.schema!=='wls.recorded-evidence-packet.v1'||Buffer.byteLength(JSON.stringify(packet))>maxWire)throw Error('PACKET_CONTRACT');
 const {packetDigest,...body}=packet;if(packetDigest!==digest(body))throw Error('PACKET_INTEGRITY');
 if(!refs(packet.targetRefs)||!Array.isArray(packet.manifest)||!packet.manifest.length||packet.manifest.length>128||packet.externalDelivery!==false||packet.physicalTruthAttested!==false)throw Error('PACKET_MANIFEST_CONTRACT');
 const included=[],ids=new Set();
 for(const e of packet.manifest){
  if(ids.has(e.id)||typeof e.id!=='string'||typeof e.included!=='boolean'||!/^sha256:[0-9a-f]{64}$/.test(e.digest)||!Number.isSafeInteger(e.sizeBytes)||e.sizeBytes<0||e.sizeBytes>maxWire)throw Error('PACKET_MANIFEST_CONTRACT');ids.add(e.id);
  if(e.included){const hex=packet.artifactsHex[e.id];if(typeof hex!=='string'||!/^(?:[0-9a-f]{2})*$/.test(hex))throw Error('PACKET_ARTIFACT_ENCODING');const raw=Buffer.from(hex,'hex');if(raw.length!==e.sizeBytes||sha(raw)!==e.digest)throw Error('PACKET_ARTIFACT_INTEGRITY');included.push(e.id);}
  else if(Object.hasOwn(packet.artifactsHex,e.id))throw Error('PACKET_EXCLUDED_ARTIFACT_PRESENT');
 }
 if(Object.keys(packet.artifactsHex).sort().join('\0')!==included.sort().join('\0')||packet.targetRefs.some(id=>!ids.has(id)))throw Error('PACKET_MEMBERSHIP');
 const lineIds=packet.lineage.records.map(r=>r.id);
 for(const e of packet.manifest)if(packet.lineage.records.find(r=>r.id===e.id)?.digest!==e.digest)throw Error('PACKET_LINEAGE_DIGEST_BINDING');
 if(new Set(lineIds).size!==lineIds.length||lineIds.length!==ids.size||lineIds.some(id=>!ids.has(id))||packet.lineage.edges.some(e=>!ids.has(e.from)||!ids.has(e.to)))throw Error('PACKET_LINEAGE_MEMBERSHIP');
 const graph=new Map(lineIds.map(id=>[id,[]]));for(const e of packet.lineage.edges)graph.get(e.from).push(e.to);const seen=new Set(),visiting=new Set();
 function visit(id){if(visiting.has(id))throw Error('PACKET_LINEAGE_CYCLE');if(seen.has(id))return;visiting.add(id);for(const ref of graph.get(id))visit(ref);visiting.delete(id);seen.add(id);}for(const id of lineIds)visit(id);
 return {integrity:'pass',sourceTruth:'not-established',publisherAttestation:'not-established',execution:'not-performed',externalDelivery:false};
}
export async function retainRecordedPacket(ledger,{targetRefs,verificationRefs=[],correctionRefs=[],authoredQualificationRef,product,purpose,inputCutoff,viewCutoff=new Date().toISOString(),authority,conditions,at=new Date().toISOString()}){
 if(!['materials','corridor','procurement'].includes(product)||!refs(targetRefs)||!Array.isArray(verificationRefs)||verificationRefs.length>32||!Array.isArray(correctionRefs)||correctionRefs.length>32||parseTime(inputCutoff)>parseTime(viewCutoff)||parseTime(viewCutoff)>parseTime(at))throw Error('PACKET_REQUEST_CONTRACT');
 const roots=[...new Set([...targetRefs,...verificationRefs,...correctionRefs,authoredQualificationRef])],closure=await recordClosure(ledger,roots,viewCutoff),guard=await closureGuard(ledger,closure,product,viewCutoff),auth=await packetScope(ledger,closure,authoredQualificationRef,product,at,purpose);
 for(const r of closure.records.values())if(['wls:collector-document','wls:normalized-source-rows'].includes(r.row.predicate)&&Math.max(parseTime(r.row.data.candidate.knownAt),parseTime(r.row.data.ruling.ruledAt))>parseTime(inputCutoff))throw Error('PACKET_INPUT_AFTER_CUTOFF');
 for(const ref of verificationRefs)if(closure.records.get(ref)?.row.predicate!=='wls:retained-verification')throw Error('PACKET_VERIFICATION_BINDING');
 for(const ref of correctionRefs)if(closure.records.get(ref)?.row.predicate!=='wls:review-decision')throw Error('PACKET_CORRECTION_BINDING');
 const bindings=sourceBindings(closure),manifest=[],artifactsHex=Object.create(null),executionBindings=[];
 for(const [id,r] of [...closure.records].sort(([a],[b])=>a.localeCompare(b))){
  let disposition='qualified-scope';
  if(!auth.q.recordRefs.includes(id))disposition='reference-only:authored-byte-scope-unqualified';
  else if(!eligible(auth.q,auth.q.sourceId,product,'redistribution',parseTime(at)))disposition='reference-only:authored-redistribution-unqualified';
  for(const ref of bindings.get(id)){
   const q=qualification(closure.records.get(ref));if(!eligible(q,q.sourceId,product,'redistribution',parseTime(at)))disposition='reference-only:source-redistribution-unqualified';
  }
  const included=disposition==='qualified-scope';if(included)artifactsHex[id]=r.bytes.toString('hex');
  manifest.push({id,kind:r.row.predicate,digest:sha(r.bytes),sizeBytes:r.bytes.length,included,disposition,sourceQualificationRefs:[...bindings.get(id)].sort(),availableAt:r.row.data.candidate.knownAt,admittedAt:r.row.data.ruling.ruledAt});
  if(r.row.predicate==='wls:ncp-occurrence'){
   const o=await reopenRetained(ledger,id);executionBindings.push({occurrenceRef:id,executionId:o.execution.execution_id,status:o.status,resultId:o.result?.result_id??null,nativeRecordDigest:o.result?.record_digest??null});
  }
 }
 const body={schema:'wls.recorded-evidence-packet.v1',product,...(purpose===undefined?{}:{purpose}),inputCutoff,viewCutoff,targetRefs,verificationRefs,correctionRefs,authoredQualificationRef,createdAt:at,policyEpochAtBuild:guard.epoch,executionBindings,
  manifest,artifactsHex,lineage:describeLineage(closure,roots,viewCutoff),externalDelivery:false,physicalTruthAttested:false,
  limitations:['Offline integrity is not physical truth, publisher authentication or trusted time. Excluded bytes cannot be reconstructed from this packet; retained references identify required separately authorized artifacts. Reopening never replays analysis.']};
 const packet={...body,packetDigest:digest(body)};verifyRecordedPacket(packet);
 const permit=deliveryPermit(currentPacketBytes(closure,packet,auth),await assertGuard(ledger,guard),await assertGuard(ledger,auth.guard));
 const id='wls:packet:'+packet.packetDigest.slice(7),bytes=Buffer.from(JSON.stringify(packet));deliveryPermit(permit);
 return retainDocument(ledger,{id,kind:'wls:recorded-evidence-packet',bytes,metadata:{inputRefs:roots,product,inputCutoff,viewCutoff,...(purpose===undefined?{}:{purpose})},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}
function currentPacketBytes(closure,packet,auth){
 let validUntil=Number.MAX_SAFE_INTEGER;
 const check=q=>{
  if(!eligible(q,q.sourceId,packet.product,'redistribution',Date.now()))throw Error('PACKET_CURRENT_REDISTRIBUTION_BLOCKED');
  validUntil=Math.min(validUntil,parseTime(q.gates.redistribution.expiresAt));
 };
 for(const e of packet.manifest)if(e.included){
  if(!auth.q.recordRefs.includes(e.id))throw Error('PACKET_CURRENT_REDISTRIBUTION_BLOCKED');
  check(auth.q);
  for(const ref of e.sourceQualificationRefs)check(qualification(closure.records.get(ref)));
 }
 return deliveryPermit({validUntil});
}
export async function recordedPacketContext(ledger,id){
 const r=await ledger.read(id);if(r.row.predicate!=='wls:recorded-evidence-packet')throw Error('PACKET_RECORD_REQUIRED');const packet=parseStrict(r.bytes.toString('utf8'));verifyRecordedPacket(packet);
 const roots=[...new Set([...packet.targetRefs,...packet.verificationRefs,...packet.correctionRefs,packet.authoredQualificationRef])];
 const metadata=r.row.data.candidate.assertion.metadata;
 if(id!=='wls:packet:'+packet.packetDigest.slice(7)||digest(metadata.inputRefs)!==digest(roots)||metadata.product!==packet.product||metadata.purpose!==packet.purpose||metadata.inputCutoff!==packet.inputCutoff||metadata.viewCutoff!==packet.viewCutoff)throw Error('PACKET_REOPEN_DOCUMENT_BINDING');
 const closure=await recordClosure(ledger,roots,packet.viewCutoff),guard=await closureGuard(ledger,closure,packet.product,packet.viewCutoff),auth=await packetScope(ledger,closure,packet.authoredQualificationRef,packet.product,new Date().toISOString(),packet.purpose);
 if(closure.records.size!==packet.manifest.length)throw Error('PACKET_REOPEN_MEMBERSHIP');
 const bindings=sourceBindings(closure);
 for(const e of packet.manifest){const item=closure.records.get(e.id);if(!item||sha(item.bytes)!==e.digest||item.bytes.length!==e.sizeBytes||item.row.predicate!==e.kind||digest([...bindings.get(e.id)].sort())!==digest(e.sourceQualificationRefs)||item.row.data.candidate.knownAt!==e.availableAt||item.row.data.ruling.ruledAt!==e.admittedAt)throw Error('PACKET_REOPEN_BINDING');}
 const authorizeContext=async()=>deliveryPermit(await assertGuard(ledger,guard),await assertGuard(ledger,auth.guard));
 await authorizeContext();return {packet,closure,auth,packetRecord:r,authorizeContext};
}
export async function reopenRecordedPacket(ledger,id){
 const context=await recordedPacketContext(ledger,id),{packet,closure,auth}=context;
 const authorizeDelivery=async()=>deliveryPermit(currentPacketBytes(closure,packet,auth),await context.authorizeContext());
 await authorizeDelivery();return {packet,authorizeDelivery};
}
