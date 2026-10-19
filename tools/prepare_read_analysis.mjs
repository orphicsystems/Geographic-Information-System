/** Explicit owner execution. The read-only hosts never import this entry point. */
import {readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {prepareReadAnalysis} from '../services/pipeline/read-analysis.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/prepare_read_analysis.mjs LEDGER_ROOT OWNER_REQUEST_JSON');
const bytes=await readFile(process.argv[3]);if(bytes.length>16384)throw Error('READ_ANALYSIS_OWNER_LIMIT');
const request=parseStrict(bytes.toString('utf8'));
if(Object.keys(request).sort().join(',')!=='authority,conditions,cutoff,inputRef,product')throw Error('READ_ANALYSIS_OWNER_FIELDS');
const ledger=await openLedger(process.argv[2]);
try{const result=await prepareReadAnalysis(ledger,request);console.log(JSON.stringify({id:result.id,status:result.status,nativeExecutionId:result.occurrence.execution.execution_id,nativeResultId:result.occurrence.result?.result_id??null,artifactDigest:result.artifactDigest}));}
finally{await ledger.close();}
