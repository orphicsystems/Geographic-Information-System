/** Explicit local owner execution; read credentials cannot invoke this command. */
import {readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {executeScientificRetained} from '../services/pipeline/scientific.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/execute_scientific.mjs LEDGER_ROOT OWNER_REQUEST_JSON');
const bytes=await readFile(process.argv[3]);if(bytes.length>16384)throw Error('OWNER_REQUEST_LIMIT');const r=parseStrict(bytes.toString('utf8'));
if(Object.keys(r).sort().join(',')!=='authority,conditions,cutoff,inputRef,product')throw Error('OWNER_REQUEST_FIELDS');
const ledger=await openLedger(process.argv[2]);try{const result=await executeScientificRetained(ledger,r);console.log(JSON.stringify({id:result.id,status:result.status,artifactDigest:result.artifactDigest,nativeExecutionId:result.occurrence.execution.execution_id,nativeResultId:result.occurrence.result?.result_id??null}));}finally{await ledger.close();}
