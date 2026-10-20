/** Explicit owner command: inspect one already admitted source attachment. */
import {readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {inspectAttachmentRetained} from '../services/pipeline/attachments.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/inspect_attachment.mjs LEDGER_ROOT OWNER_REQUEST_JSON');
const bytes=await readFile(process.argv[3]);if(bytes.length>16384)throw Error('ATTACHMENT_OWNER_REQUEST_LIMIT');
const request=parseStrict(bytes.toString('utf8'));
if(!['authority,conditions,cutoff,inputRef,product,purpose','authority,conditions,cutoff,inputRef,product,profile,purpose'].includes(Object.keys(request).sort().join(',')))throw Error('ATTACHMENT_OWNER_REQUEST_FIELDS');
const ledger=await openLedger(process.argv[2]);
try{const r=await inspectAttachmentRetained(ledger,request);console.log(JSON.stringify({id:r.id,status:r.status,disposition:r.disposition,inspectionStatus:r.occurrence.result?.data.nativeOutput.status??null,reason:r.occurrence.result?.data.nativeOutput.reason??null,artifactDigest:r.artifactDigest,nativeExecutionId:r.occurrence.execution.execution_id,nativeResultId:r.occurrence.result?.result_id??null}));}
finally{await ledger.close();}
