/** Offline restore verifier. Reads every native record; admits nothing. */
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
if(process.argv.length!==3)throw Error('Usage: node tools/verify_ledger_restore.mjs RESTORED_ROOT');
const ledger=await openLedger(process.argv[2]);
try{
 const rows=await ledger.list();
 for(const row of rows)await ledger.read(row.id);
 console.log(JSON.stringify({status:'verified-native-readback',recordCount:rows.length,
  recordInventoryDigest:sha(Buffer.from(JSON.stringify(rows))),canonicalAdmissionsCreated:0}));
}finally{await ledger.close();}
