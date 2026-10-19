/** Execute an explicit, digest-bound reviewer decision through native Ledger.
 * No default authority. No automatic physical acceptance or external source clock.
 */
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {parseStrict,digest} from '../contracts/codec.ts';
import {retainDocument,pipelineCall,eligible} from '../services/pipeline/runtime.mjs';
if(process.argv.length!==5)throw Error('Usage: node tools/admit_capture.mjs LEDGER_ROOT CAPTURE_REVIEW_DIRECTORY REVIEW_DECISION_JSON');
const root=resolve(process.argv[3]);
const readBounded=async(path)=>{const raw=await readFile(path);if(raw.length>1048576)throw Error('review-artifact-limit');return raw;};
const [captureBytes,source,normalizedBytes,qualificationBytes,reviewBytes]=await Promise.all(['capture.json','source.raw','normalized.json','qualification.json'].map(p=>readBounded(resolve(root,p))).concat(readBounded(process.argv[4])));
const capture=parseStrict(captureBytes.toString()),qualification=parseStrict(qualificationBytes.toString()),review=parseStrict(reviewBytes.toString());
if(review.schema!=='wls.capture-review-decision.v1'||review.decision!=='admit-documented-capture'||!review.authority||!review.conditions?.length||review.sourceId!==capture.sourceId)throw Error('EXPLICIT_CAPTURE_REVIEW_REQUIRED');
if(review.scope!=='internal-documented-capture-and-normalization; physical-truth-unaccepted')throw Error('REVIEW_SCOPE_UNSUPPORTED');
for(const [name,raw]of Object.entries({capture:captureBytes,source,normalized:normalizedBytes,qualification:qualificationBytes}))if(review.digests?.[name]!==sha(raw))throw Error('REVIEW_DIGEST_BINDING:'+name);
if(capture.status!=='captured'||!['acquired','duplicate'].includes(capture.intake?.nativeOutcome)||capture.intake?.checkpointFailed||sha(source)!==capture.artifactDigest)throw Error('NATIVE_CAPTURE_NOT_READY');
const replay=await pipelineCall({action:'normalize',capture,rawBytesHex:source.toString('hex')});
if(digest(replay)!==digest(parseStrict(normalizedBytes.toString())))throw Error('NORMALIZATION_REVIEW_MISMATCH');
const ledger=await openLedger(process.argv[2]),at=new Date().toISOString(),stem='wls:capture:'+sha(captureBytes).slice(7);
try{
 const common={authority:review.authority,conditions:review.conditions,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,rightsDecision:'PERMITTED'};
 // Qualifier references must already resolve to reviewed, admitted terms. They
 // cannot be replaced by an HTTP URL or an invented permission in this tool.
 for(const action of ['access','retention','transformation','internal-display']){
  const gate=qualification.gates?.[action];if(gate?.state!=='allowed'||gate.reviewer!==review.authority)throw Error('REVIEWER_RIGHTS_SCOPE_BINDING');
  if(!eligible(qualification,capture.sourceId,capture.product,action,Date.parse(at)))throw Error('REVIEW_RIGHTS_EXPIRED_OR_OUT_OF_SCOPE');
  const terms=await ledger.read(gate.reviewedTermsRef);if(terms.row.predicate!=='wls:source-terms')throw Error('RETAINED_TERMS_REQUIRED');
 }
 const q=await retainDocument(ledger,{...common,id:stem+':qualification',kind:'wls:rights-qualification',bytes:qualificationBytes,metadata:{sourceId:capture.sourceId}});
 const raw=await retainDocument(ledger,{...common,id:stem+':source',kind:'wls:collector-document',bytes:source,metadata:{capture,externalPublisherPublishedAt:capture.publishedAt??null,clockBasis:'Ledger sourceTime is publication of this collector-authored retention declaration; no external publication time is inferred.'}});
 const normalized=await retainDocument(ledger,{...common,id:stem+':rows',kind:'wls:normalized-source-rows',bytes:normalizedBytes,metadata:{rawRecordRef:raw.id,qualificationRecordRef:q.id,sourceId:capture.sourceId}});
 const decision=await retainDocument(ledger,{...common,id:stem+':review',kind:'wls:owner-capture-review',bytes:reviewBytes,metadata:{inputRefs:[raw.id,q.id,normalized.id]}});
 console.log(JSON.stringify({sourceRef:raw.id,qualificationRef:q.id,normalizedRef:normalized.id,reviewRef:decision.id,scope:review.scope},null,2));
}finally{await ledger.close();}
