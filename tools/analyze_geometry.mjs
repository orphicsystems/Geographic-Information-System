/** Explicit local execution over one already admitted immutable geometry input. */
import {readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {analyzeGeometryRetained} from '../services/pipeline/spatial.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/analyze_geometry.mjs LEDGER_ROOT OWNER_REQUEST_JSON');
const bytes=await readFile(process.argv[3]);if(bytes.length>16384)throw Error('GEOMETRY_OWNER_REQUEST_LIMIT');
const request=parseStrict(bytes.toString('utf8'));
if(Object.keys(request).sort().join(',')!=='authority,conditions,cutoff,inputRef,operation,product')throw Error('GEOMETRY_OWNER_REQUEST_FIELDS');
const ledger=await openLedger(process.argv[2]);
try{const r=await analyzeGeometryRetained(ledger,request);console.log(JSON.stringify({id:r.id,status:r.status,disposition:r.disposition,artifactDigest:r.artifactDigest,nativeExecutionId:r.occurrence.execution.execution_id,nativeResultId:r.occurrence.result?.result_id??null}));}
finally{await ledger.close();}
