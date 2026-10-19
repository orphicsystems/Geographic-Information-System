/** Explicit local owner workflow. This executable is never registered as a read tool. */
import {readFile} from 'node:fs/promises';
import {parseStrict} from '../contracts/codec.ts';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {retainFrameProjection} from '../services/pipeline/framemapper.mjs';
import {retainVerification} from '../services/pipeline/lineage.mjs';
import {retainRecordedPacket} from '../services/pipeline/packets.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/compose_evidence.mjs LEDGER_ROOT OWNER_REQUEST_JSON');
const raw=await readFile(process.argv[3]);if(raw.length>32768)throw Error('OWNER_REQUEST_LIMIT');const input=parseStrict(raw.toString('utf8'));
if(!input||Object.keys(input).sort().join(',')!=='action,author,request'||!input.author||Object.keys(input.author).sort().join(',')!=='at,authority,conditions,rightsDecision'||input.author.rightsDecision!=='PERMITTED')throw Error('EXPLICIT_OWNER_REQUEST_REQUIRED');
const fields={
 'retain-decision':['schema','kind','scopeKey','status','reason','evidenceRefs','inputCutoff','effectiveFrom','effectiveTo','supersedesRefs','value'],
 'retain-frame-projection':['inputRefs','product','inputCutoff','effectiveAt','reviewScopes','sourceFailures','occurrenceRef'],
 'retain-verification':['targetRefs','cutoff','product','assessments','groupingDecisionRefs'],
 'retain-packet':['targetRefs','verificationRefs','correctionRefs','authoredQualificationRef','product','inputCutoff','viewCutoff']
};
if(!Object.hasOwn(fields,input.action)||!input.request||Object.keys(input.request).some(k=>!fields[input.action].includes(k)))throw Error('OWNER_ACTION_OR_FIELD_REFUSED');
const ledger=await openLedger(process.argv[2]);
try{
 const options={...input.request,...input.author};
 const result=input.action==='retain-decision'?await retainDecision(ledger,input.request,input.author):await ({'retain-frame-projection':retainFrameProjection,'retain-verification':retainVerification,'retain-packet':retainRecordedPacket}[input.action])(ledger,options);
 console.log(JSON.stringify({id:result.id,artifactDigest:result.artifactDigest,admission:result.receipt.nativeResult,scope:'Documented owner workflow; no external delivery or physical-truth promotion.'}));
}finally{await ledger.close();}
