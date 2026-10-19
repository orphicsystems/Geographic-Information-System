/** Closed metadata-only port; no catalog requests, assets, downloads or pixels. */
import {randomUUID} from 'node:crypto';
import {parseStrict,digest,type Json} from '../../contracts/codec.ts';
import {withSceneSources} from './scene-context.ts';
import {inspectSceneSnapshot,makeSnapshotReceipt,parseSceneQuery} from './scenes-core.ts';
export function inspectScenes(input:unknown){
 const r=input as Record<string,any>;
 if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).sort().join(',')!=='artifactRef,inputRef,mode,query,receivedAt,schema,sources,stacBytesHex'||r.schema!=='wls.framemapper-scenes-request.v1'||typeof r.inputRef!=='string'||!r.inputRef||typeof r.artifactRef!=='string'||!r.artifactRef||!['synthetic','operational'].includes(r.mode)||!Array.isArray(r.sources)||r.sources.length!==1||typeof r.stacBytesHex!=='string'||r.stacBytesHex.length>524288||!/^(?:[0-9a-f]{2})*$/.test(r.stacBytesHex))throw Error('scene-request-contract');
 for(const s of r.sources)if(!s||Object.keys(s).sort().join(',')!=='accessClass,adapter,sourceId,yields')throw Error('scene-source-contract');
 const bytes=Buffer.from(r.stacBytesHex,'hex');
 // Strict ingress before the native parser: duplicate keys, invalid UTF-8,
 // unsafe numbers and depth violations cannot be discarded by JSON.parse.
 parseStrict(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 const q=parseSceneQuery(r.query),invocationRef='inspection:'+randomUUID();
 return withSceneSources(r.sources,()=>{
  const receipt=makeSnapshotReceipt(bytes,q,r.receivedAt,r.mode),nativeResult=inspectSceneSnapshot(bytes,receipt,q,invocationRef);
  return {schema:'wls.framemapper-scenes-inspection.v1',inputRef:r.inputRef,artifactRef:r.artifactRef,inputDigest:digest(input as Json),nativeReceipt:receipt,nativeResult,
   scope:'Metadata/envelope candidates only; no pixel, topology, cloud-mask, asset-access or admission qualification.',
   identities:{upstreamInvocationRef:invocationRef,scope:'Native report executionRef is an inspection invocation, not the outer native NCP execution ID.'},
   availabilityPolicy:'Native knownAt fields mean receipt clock only. WLS document availability/admission and cutoff are independently enforced by Ledger.',physicalTruthAttested:false};
 });
}
