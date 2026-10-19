/** Resolve the preview's caller-text result ID against actual Ledger admission/readback. */
import {readFileSync,writeFileSync} from 'node:fs';
import {withFixtureLedger} from './followup_ledger_fixture.mjs';
const bytes=readFileSync('fixtures/followup/surface-result.json'),result=JSON.parse(bytes);
const preview=JSON.parse(readFileSync('fixtures/followup/preview.json'));
if(preview.source_result_id!==result.result_id)throw Error('Preview result identity mismatch');
const proof=await withFixtureLedger(async({adapter,request})=>{
 // Native Ledger accepts millisecond timestamps. Round usability forward, never backward.
 const servingAvailableAt=new Date(Date.parse(result.data.availableAt)+1).toISOString();
 const req=request(result.result_id,result,servingAvailableAt,bytes);
 const receipt=await adapter.retainAndAdmit(req);
 if(!receipt.nativeResult.admitted.includes(result.result_id))throw Error('Result document not admitted');
 const readback=await adapter.read(result.result_id);
 if(JSON.parse(readback.bytes).result_id!==preview.source_result_id)throw Error('Ledger result binding');
 return {schema:'wls.preview-ledger-link.v1',sourceResultId:preview.source_result_id,artifactDigest:receipt.artifactDigest,
  row:readback.row,nativeResult:receipt.nativeResult,bytesHex:readback.bytes.toString('hex'),
  scope:'Actual isolated-fixture Ledger resolution of a documented NCP result; no production admission or physical truth attestation'};
});
writeFileSync('fixtures/followup/preview-link.json',JSON.stringify(proof,null,2)+'\n');
console.log('Preview result identity resolved through actual Ledger retention/admission/readback.');
