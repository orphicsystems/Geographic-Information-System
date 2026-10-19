/** Retained STAC page -> bounded metadata-only FrameMapper operation. */
import {sha} from '../../adapters/persistent-ledger.mjs';
import {parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {parseTime} from '../query-api/query.mjs';
import {recordClosure,closureGuard,assertGuard} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
export async function inspectScenesRetained(ledger,{inputRef,product,cutoff,authority,conditions,signal}){
 requireExecutionAuthor(authority,conditions);
 if(!['materials','corridor','procurement'].includes(product))throw Error('SCENE_PRODUCT');
 const closure=await recordClosure(ledger,[inputRef],cutoff),input=closure.records.get(inputRef);
 if(input?.row.predicate!=='wls:scene-input')throw Error('SCENE_INPUT_REQUIRED');
 const d=parseStrict(input.bytes.toString('utf8')),m=input.row.data.candidate.assertion.metadata;
 if(!exact(d,['schema','artifactRef','sourceProfileRef','query','mode'])||d.schema!=='wls.retained-scene-input.v1'||!['synthetic','operational'].includes(d.mode)||d.artifactRef===d.sourceProfileRef||!Array.isArray(m.inputRefs)||m.inputRefs.length!==2||JSON.stringify([...m.inputRefs].sort())!==JSON.stringify([d.artifactRef,d.sourceProfileRef].sort()))throw Error('SCENE_INPUT_BINDINGS');
 const raw=closure.records.get(d.artifactRef),profile=closure.records.get(d.sourceProfileRef);
 if(!raw||raw.bytes.length>32768||profile?.row.predicate!=='wls:scene-source-profile')throw Error('SCENE_SNAPSHOT_SCOPE');
 const p=parseStrict(profile.bytes.toString('utf8'));
 if(!exact(p,['schema','mode','sourceId','accessClass','adapter','yields'])||p.schema!=='wls.scene-source-profile.v1'||p.mode!==d.mode||p.sourceId!==(d.mode==='synthetic'?'fixture:landsat-stac':'usgs-landsat-c2l2-stac')||p.adapter!=='landsat-c2l2-stac-metadata.v1'||p.accessClass!=='open'||!Array.isArray(p.yields)||p.yields.length!==1||p.yields[0]!=='observation')throw Error('SCENE_SOURCE_PROFILE');
 for(const item of [input,raw,profile]){
  const b=item.row.data.candidate.assertion.metadata?.accessBinding,q=closure.records.get(b?.qualificationRef);
  if(q?.row.predicate!=='wls:rights-qualification'||b.sourceId!==p.sourceId)throw Error('SCENE_ACCESS_BINDING');
  const permission=parseStrict(q.bytes.toString('utf8'));
  if(!permission.recordRefs?.includes(item.row.recordId)||!permission.allowedPurposes?.includes('scene-metadata-inspection'))throw Error('SCENE_QUALIFICATION_SCOPE');
  for(const action of ['access','retention','transformation','internal-display'])for(const at of [parseTime(cutoff),Date.now()])if(!eligible(permission,p.sourceId,product,action,at))throw Error('SCENE_RIGHTS_BLOCKED');
 }
 const rawMeta=raw.row.data.candidate.assertion.metadata;
 if(rawMeta.inputRefs?.length||rawMeta.rawRecordRef||rawMeta.qualificationRecordRef||!['wls:authored-declaration','wls:collector-document'].includes(raw.row.predicate))throw Error('SCENE_ORIGINAL_ARTIFACT_REQUIRED');
 if(d.mode==='operational'&&(raw.row.predicate!=='wls:collector-document'||rawMeta.capture?.sourceId!==p.sourceId||rawMeta.capture.artifactDigest!==sha(raw.bytes)))throw Error('SCENE_CAPTURE_BINDING');
 const receivedAt=rawMeta.capture?.receivedAt??raw.row.data.candidate.provenance.capturedAt;
 if(parseTime(receivedAt)>parseTime(raw.row.data.candidate.knownAt)||parseTime(receivedAt)>parseTime(raw.row.data.ruling.ruledAt))throw Error('SCENE_RECEIPT_CLOCK');
 const guard=await closureGuard(ledger,closure,product,cutoff),operation='wls.framemapper.inspect-scenes.v1',payload={schema:'wls.framemapper-scenes-request.v1',inputRef,artifactRef:d.artifactRef,mode:d.mode,query:d.query,receivedAt,sources:[{sourceId:p.sourceId,accessClass:p.accessClass,adapter:p.adapter,yields:p.yields}],stacBytesHex:raw.bytes.toString('hex')};
 if(Buffer.byteLength(jsonWire(payload))>131072)throw Error('SCENE_TRANSPORT_LIMIT');await assertGuard(ledger,guard);
 const occurrence=await pipelineCall({action:'analyze',operation,inputRefs:[inputRef],payload},{signal});
 const at=new Date().toISOString(),id='wls:ncp:'+occurrence.execution.execution_id;
 const saved=await retainDocument(ledger,{id,kind:'wls:ncp-occurrence',bytes:pipelineBytes(occurrence),metadata:{inputRefs:[inputRef],product,cutoff,operation,nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
 await assertGuard(ledger,guard);return {...saved,status:occurrence.execution.status,occurrence};
}
