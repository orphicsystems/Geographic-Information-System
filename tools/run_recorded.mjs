/** Read-only local launcher for explicitly pinned, already admitted projections. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
if(process.argv.length!==4)throw Error('Usage: node tools/run_recorded.mjs LEDGER_ROOT PINNED_PROJECTION_REFS_JSON');
const manifestBytes=await readFile(process.argv[3]);if(manifestBytes.length>16384)throw Error('projection-manifest-limit');
const projectionRefs=parseStrict(manifestBytes.toString('utf8'));
const ledger=await openLedger(process.argv[2]),reader=recordedReader(ledger,{projectionRefs});
const native=createServer(reader),web=createMapServer(reader,{storageRoot:resolve(process.argv[2],'ui-state'),initialCutoff:new Date().toISOString().replace(/\.\d{3}Z$/,'Z')});
try{
 await new Promise((r,j)=>{native.once('error',j);native.listen(8173,'127.0.0.1',r);});
 await new Promise((r,j)=>{web.server.once('error',j);web.server.listen(8174,'127.0.0.1',r);});
 await mkdir(resolve(process.argv[2],'ui-state'),{recursive:true,mode:0o700});
 await writeFile(resolve(process.argv[2],'ui-state/native-capability.json'),JSON.stringify({origin:'http://127.0.0.1:8174',capability:web.nativeCapability}),{mode:0o600});
 console.log('Recorded native read service: http://127.0.0.1:8173');
 console.log('Recorded map workbench: http://127.0.0.1:8174/#bootstrap='+web.bootstrap);
}catch(error){native.close();web.server.close();await ledger.close();throw error;}
let closing=false;async function stop(){if(closing)return;closing=true;await Promise.all([new Promise(r=>native.close(r)),new Promise(r=>web.server.close(r))]);await ledger.close();}
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
