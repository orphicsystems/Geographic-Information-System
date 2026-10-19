/** Explicit offline ownership recovery; reads every native record before reopen. */
import {readFile} from 'node:fs/promises';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
if(process.argv.length!==4)throw Error('Usage: node tools/recover_ledger.mjs LEDGER_ROOT RECOVERY_DECISION_JSON');
const raw=await readFile(process.argv[3]);if(raw.length>4096)throw Error('recovery-decision-budget');
const recovery=parseStrict(raw.toString('utf8'));
const ledger=await openLedger(process.argv[2],{recovery});
try{console.log(JSON.stringify({status:'verified-reopen',recordCount:(await ledger.list()).length,scope:'Native retained-byte readback and process ownership only; no source truth or admission authority change.'}));}finally{await ledger.close();}
