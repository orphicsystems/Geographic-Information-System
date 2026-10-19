/** Observation identity is stable across delivery retries. Canonical state stays in Ledger. */
import {createHash} from 'node:crypto';
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
export function observationCapture(ledger){
 return Object.freeze({
  async capture(request,{transmissionId,receivedAt}){
   if(typeof transmissionId!=='string'||!transmissionId.trim()||!Number.isFinite(Date.parse(receivedAt)))throw Error('transmission-metadata');
   const id=request.candidate.recordId,bytes=Buffer.from(request.bytes),incoming=sha(bytes);
   const delivery={transmissionId,receivedAt,observationId:id,artifactDigest:incoming};
   let previous;
   try{previous=await ledger.read(id);}catch(e){if(e.message!=='record-unavailable')throw e;}
   if(previous){
    const existing=sha(previous.bytes);
    if(existing===incoming)return {status:'retransmission',sampleCountDelta:0,delivery,observationId:id};
    const conflict={schema:'wls.observation-conflict.v1',observationId:id,existingDigest:existing,incomingDigest:incoming,
     incomingBytesHex:bytes.toString('hex'),delivery,status:'unresolved',canonicalChoice:null};
    const conflictBytes=Buffer.from(JSON.stringify(conflict));
    const conflictId='wls:observation-conflict:'+sha(Buffer.from(id+'\0'+existing+'\0'+incoming)).slice(7);
    const candidate=structuredClone(request.candidate);
    candidate.recordId=conflictId;candidate.candidateId=conflictId+':candidate';
    candidate.assertion={subjectId:id,predicate:'observation-identity-conflict',value:JSON.stringify(conflict),availableAt:receivedAt};
    candidate.provenance={...candidate.provenance,artifactDigest:sha(conflictBytes)};
    const receipt=await ledger.retainAndAdmit({...request,bytes:conflictBytes,candidate});
    if(!receipt.nativeResult.admitted.includes(conflictId))throw Error('conflict-retention-refused');
    return {status:'conflict',sampleCountDelta:0,delivery,conflictId,receipt};
   }
   try{
    const receipt=await ledger.retainAndAdmit(request);
    return {status:receipt.nativeResult.inserted.includes(id)?'admitted':'refused',
     sampleCountDelta:receipt.nativeResult.inserted.includes(id)?1:0,delivery,receipt};
   }catch(e){
    // A concurrent writer is settled by native immutable admission, then compared again.
    if(!/CONFLICT/.test(e.message))throw e;
    return this.capture(request,{transmissionId,receivedAt});
   }
  }
 });
}
