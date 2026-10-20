/** Negotiated native export view. No admission, NCP execution or transmission. */
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {eligible,reopenRetained} from '../pipeline/runtime.mjs';
import {permitsPurposes} from '../pipeline/access.mjs';
import {parseTime} from './query.mjs';
import {performance} from 'node:perf_hooks';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
const nativeSchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.retrieval-native-packet-member.v1.json',import.meta.url),'utf8')));
const mappingSchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.retrieval-packet-mapping.v1.json',import.meta.url),'utf8')));
const sidecarSchema=z.fromJSONSchema(JSON.parse(readFileSync(new URL('../../contracts/json-schema/wls.retrieval-packet-sidecar.v1.json',import.meta.url),'utf8')));
export function validatePacketSidecar(value){sidecarSchema.parse(value);return value;}
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k.split(',').sort().join(',');
const text=v=>typeof v==='string'&&v.length>0&&Buffer.byteLength(v)<=256&&!v.includes('\0');
export const PACKET_ADAPTER='wls:retrieval-native-evidence-packet.v1';
export function verifyNativePacket(p){
 nativeSchema.parse(p);
 if(!keys(p,'schema,investigation,manifest,artifactsHex,createdAt,externalDelivery,limitations,packetDigest')||p.schema!=='wls.evidence-packet.v1'||p.externalDelivery!==false||!Array.isArray(p.manifest)||p.manifest.length>128||!p.artifactsHex||typeof p.artifactsHex!=='object'||Array.isArray(p.artifactsHex)||!Array.isArray(p.limitations)||p.limitations.some(x=>typeof x!=='string'))throw Error('native-packet-contract');
 parseTime(p.createdAt);const {packetDigest,...body}=p;if(packetDigest!==digest(body))throw Error('native-packet-integrity');
 const ids=new Set(),included=[];
 for(const e of p.manifest){
  if(!keys(e,'id,digest,sizeBytes,rightsRef,included,disposition')||!text(e.id)||!text(e.rightsRef)||!text(e.disposition)||ids.has(e.id)||typeof e.included!=='boolean'||!/^sha256:[0-9a-f]{64}$/.test(e.digest)||!Number.isSafeInteger(e.sizeBytes)||e.sizeBytes<0||e.sizeBytes>1048576)throw Error('native-packet-entry');ids.add(e.id);
  if(e.included){const hex=p.artifactsHex[e.id];if(typeof hex!=='string'||!/^(?:[0-9a-f]{2})*$/.test(hex))throw Error('native-packet-encoding');const raw=Buffer.from(hex,'hex');if(raw.length!==e.sizeBytes||sha(raw)!==e.digest)throw Error('native-packet-bytes');included.push(e.id);}
  else if(Object.hasOwn(p.artifactsHex,e.id))throw Error('native-packet-excluded-bytes');
 }
 if(Object.keys(p.artifactsHex).sort().join('\0')!==included.sort().join('\0'))throw Error('native-packet-membership');
 parseStrict(JSON.stringify(p));return p;
}
export async function assembleNativePacket(ledger,frozen,selected,{product,purpose,cutoff,occurrenceRefs=[],createdAt=new Date().toISOString(),signal,deadline}={}){
 const budget=()=>{if(signal?.aborted)throw Error('cancelled');if(deadline!==undefined&&performance.now()>=deadline)throw Error('deadline');};budget();
 if(!Array.isArray(selected)||!selected.length||selected.length>20||new Set(selected.map(r=>r.id)).size!==selected.length)throw Error('packet-selection-budget');
 if(!Array.isArray(occurrenceRefs)||occurrenceRefs.length>16||new Set(occurrenceRefs.map(r=>r.id)).size!==occurrenceRefs.length)throw Error('packet-occurrence-budget');
 const records=new Map(frozen.records.map(r=>[r.record.id,r])),edges=new Map();
 for(const e of frozen.prerequisites){const list=edges.get(e.source.id)??[];list.push(e.target.id);edges.set(e.source.id,list);}
 const items=new Map(),visiting=new Set();
 async function visit(id){budget();if(items.has(id))return;if(visiting.has(id)||items.size+visiting.size>=128)throw Error('packet-closure-budget');visiting.add(id);const pinned=records.get(id);if(!pinned)throw Error('packet-revision-unavailable');const item=await ledger.read(id);if(sha(item.bytes)!==pinned.record.revision)throw Error('packet-revision-binding');for(const ref of edges.get(id)??[])await visit(ref);items.set(id,item);visiting.delete(id);}
 for(const r of selected){if(!frozen.documents.some(d=>d.record.id===r.id&&d.record.revision===r.revision))throw Error('packet-selected-revision');await visit(r.id);}
 const executionBindings=[];
 for(const ref of occurrenceRefs){
  budget();if(records.get(ref.id)?.kind!=='wls:ncp-occurrence'||records.get(ref.id).record.revision!==ref.revision)throw Error('packet-occurrence-revision');await visit(ref.id);
  const timeoutMs=deadline===undefined?10000:Math.floor(deadline-performance.now());if(timeoutMs<1)throw Error('deadline');
  const occurrence=await reopenRetained(ledger,ref.id,{signal,timeoutMs:Math.min(10000,timeoutMs)}),native=occurrence.result,metadata=items.get(ref.id).row.data.candidate.assertion.metadata;
  if(occurrence.status!=='completed'||!native||metadata.product!==product||metadata.purpose!==undefined&&metadata.purpose!==purpose||native.execution_id!==metadata.nativeExecutionId||native.result_id!==metadata.nativeResultId||native.operation_id!==metadata.operation)throw Error('packet-native-occurrence-binding');
  executionBindings.push({occurrence_record:ref,operation_ref:native.operation_id,execution_id:native.execution_id,result_id:native.result_id,native_record_digest:native.record_digest});
 }
 const direct=new Map(),anchors=new Map();
 const bind=(id,q)=>direct.set(id,[...new Set([...(direct.get(id)??[]),q])]);
 for(const [id,item] of items){const m=item.row.data.candidate.assertion.metadata??{};
  if(m.accessBinding)bind(id,m.accessBinding.qualificationRef);
  if(item.row.predicate==='wls:normalized-source-rows'){
   bind(id,m.qualificationRecordRef);bind(m.rawRecordRef,m.qualificationRecordRef);
   const normalized=parseStrict(item.bytes.toString('utf8')),source=records.get(m.rawRecordRef)?.record;if(!source)throw Error('packet-source-revision');
   const a=normalized.rows.flatMap(row=>row.support.map(s=>({normalized_record:records.get(id).record,row_ref:row.id,source_record:source,locator:{kind:'source-span',artifactDigest:s.artifactDigest,byteStart:s.byteStart,byteEnd:s.byteEnd,spanDigest:s.spanDigest}})));
   for(const x of a){const raw=items.get(x.source_record.id)?.bytes,l=x.locator;if(!raw||l.artifactDigest!==sha(raw)||!Number.isSafeInteger(l.byteStart)||!Number.isSafeInteger(l.byteEnd)||l.byteStart<0||l.byteEnd>raw.length||l.byteStart>=l.byteEnd||sha(raw.subarray(l.byteStart,l.byteEnd))!==l.spanDigest)throw Error('packet-source-anchor');}
   anchors.set(id,a);anchors.set(m.rawRecordRef,[...(anchors.get(m.rawRecordRef)??[]),...a]);
  }
 }
 for(const [id,item] of items)if(item.row.predicate==='wls:collector-document'&&!anchors.has(id))anchors.set(id,[{normalized_record:null,row_ref:null,source_record:records.get(id).record,locator:{kind:'artifact-bytes',artifactDigest:sha(item.bytes),byteStart:0,byteEnd:item.bytes.length,spanDigest:sha(item.bytes)}}]);
 const memo=new Map();function inherited(id){if(memo.has(id))return memo.get(id);const q=new Set(direct.get(id)??[]);for(const ref of edges.get(id)??[])for(const binding of inherited(ref))q.add(binding);memo.set(id,q);return q;}
 const sourceMemo=new Map();function sources(id){if(sourceMemo.has(id))return sourceMemo.get(id);const a=new Map((anchors.get(id)??[]).map(v=>[digest(v),v]));for(const ref of edges.get(id)??[])for(const value of sources(ref))a.set(digest(value),value);const result=[...a.values()];sourceMemo.set(id,result);return result;}
 const manifest=[],entries=[],artifactsHex=Object.create(null),includedPolicies=new Map();let total=0;
 for(const [id,item] of [...items].sort(([a],[b])=>Buffer.compare(Buffer.from(a),Buffer.from(b)))){
  budget();const qualifications=[...inherited(id)].sort();let disposition=direct.has(id)?'qualified-scope':'reference-only:no-direct-redistribution-scope';
  for(const ref of qualifications){const qItem=items.get(ref),q=qItem?.row.predicate==='wls:rights-qualification'?parseStrict(qItem.bytes.toString('utf8')):null;
   if(!q||!permitsPurposes(q,[purpose])||![parseTime(cutoff),Date.now()].every(at=>eligible(q,q.sourceId,product,'redistribution',at)))disposition='reference-only:redistribution-unqualified';
  }
  const included=disposition==='qualified-scope';
  if(included){total+=item.bytes.length*2;if(total>786432)throw Error('packet-byte-budget');artifactsHex[id]=item.bytes.toString('hex');for(const ref of qualifications)includedPolicies.set(ref,parseStrict(items.get(ref).bytes.toString('utf8')));}
  manifest.push({id,digest:sha(item.bytes),sizeBytes:item.bytes.length,rightsRef:direct.get(id)?.[0]??'wls:unqualified-redistribution',included,disposition});
  const sourceAnchors=sources(id);
  entries.push({native_evidence_ref:id,retrieval_record:records.get(id).record,source_anchors:sourceAnchors,source_anchor_disposition:sourceAnchors.length?'retained-byte-locators':'no-source-locator-in-closure',qualification_refs:qualifications,byte_disposition:disposition,omission_reasons:[...(included?[]:[disposition]),...(sourceAnchors.length?[]:['no-source-locator-in-closure'])]});
 }
 const body={schema:'wls.evidence-packet.v1',investigation:{schema:'wls.retrieval-investigation.v1',selectedRefs:selected,occurrenceRefs},manifest,artifactsHex,createdAt,externalDelivery:false,limitations:['A packet is an export view, not canonical admission or trusted time.','This adapter maps evidence artifacts only. Claims are not inferred. Transitive permissions and source anchors are in the retrieval sidecar; reference-only bytes require separate authorization.']};
 const native=verifyNativePacket({...body,packetDigest:digest(body)}),mapping={schema:'wls.retrieval-packet-mapping.v1',adapter_profile_ref:PACKET_ADAPTER,native_packet_digest:native.packetDigest,entries,execution_bindings:executionBindings,native_claim_refs:[],unrepresented_native_fields:['retrieval-status','rankings','source-anchors','policy-audit','current-access'],limitations:['Mappings identify retained documented evidence and exact byte locators; they do not assert physical truth, source independence or trusted time.']};mappingSchema.parse(mapping);parseStrict(JSON.stringify(mapping));
 const authorizeBytes=()=>{
  let validUntil=Number.MAX_SAFE_INTEGER;
  for(const q of includedPolicies.values()){
   if(!permitsPurposes(q,[purpose])||!eligible(q,q.sourceId,product,'redistribution',Date.now()))throw Error('PACKET_CURRENT_REDISTRIBUTION_BLOCKED');
   validUntil=Math.min(validUntil,parseTime(q.gates.redistribution.expiresAt));
  }
  return deliveryPermit({validUntil});
 };authorizeBytes();budget();return {native,mapping,authorizeBytes};
}
