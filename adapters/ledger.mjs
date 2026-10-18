/** Canonical authority remains upstream. All dependencies are supplied by trusted setup. */
import {createHash} from 'node:crypto';
const sha=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex');
export function ledgerAdapter({admitRecords,readRow,retainBytes,readBytes}){
 return Object.freeze({
  async retainAndAdmit({bytes,candidate,corpusId,releaseId,authority,ruledAt}){
   if(!(bytes instanceof Uint8Array)||bytes.byteLength>1048576) throw Error('retention-byte-limit');
   const frozen=structuredClone(candidate), content=Buffer.from(bytes), digest=sha(content);
   if(frozen.provenance?.artifactDigest!==digest) throw Error('artifact-digest-binding');
   const retention=await retainBytes(digest,content);
   const readback=await readBytes(digest);
   if(!readback||sha(readback)!==digest) throw Error('retention-readback-failed');
   // Upstream admitRecords owns its single transaction. Orphaned bytes after refusal are retained.
   const result=await admitRecords({corpusId,releaseId,authority,ruledAt,candidates:[frozen]});
   if(result.admitted.includes(frozen.recordId)){
    const row=await readRow(frozen.recordId);
    if(!row||row.data?.candidate?.provenance?.artifactDigest!==digest||row.data?.ruling?.authority!==authority) throw Error('admission-readback-failed');
   }
   return {nativeResult:result,retention,artifactDigest:digest,limitation:'Local retention is not independent WORM or source-truth attestation.'};
  },
  async read(id){
   const row=await readRow(id);if(!row)throw Error('record-unavailable');
   const digest=row.data?.candidate?.provenance?.artifactDigest;
   const bytes=await readBytes(digest);
   if(!bytes||sha(bytes)!==digest)throw Error('evidence-tampered-or-missing');
   return {row:structuredClone(row),bytes:Buffer.from(bytes)};
  }
 });
}
