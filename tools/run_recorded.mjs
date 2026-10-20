/** Read-only local launcher for explicitly pinned, already admitted projections. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {parseStrict} from '../contracts/codec.ts';
import {loadReadRecipes} from '../services/query-api/read-recipe-config.mjs';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {attachRecordedPackets} from '../services/query-api/recorded-packets.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {retrievalIndex} from '../services/query-api/retrieval-index.mjs';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {createMcp} from '../services/query-api/mcp.mjs';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
if(![4,5,6].includes(process.argv.length))throw Error('Usage: node tools/run_recorded.mjs LEDGER_ROOT PINNED_PROJECTION_REFS_JSON [RETRIEVAL_BINDINGS_JSON_OR_DASH] [PINNED_PACKET_REFS_JSON]');
const manifestBytes=await readFile(process.argv[3]);if(manifestBytes.length>16384)throw Error('projection-manifest-limit');
const projectionManifest=parseStrict(manifestBytes.toString('utf8'));
let readerBindings;
if(projectionManifest?.schema!==undefined){
 const extended=['wls.recorded-reader-bindings.v2','wls.recorded-reader-bindings.v3'].includes(projectionManifest.schema),withAssets=projectionManifest.schema==='wls.recorded-reader-bindings.v3';
 const fields=withAssets?'domainRefs,projectionRefs,purpose,schema,spatialAssetPins':extended?'domainRefs,projectionRefs,purpose,schema':'projectionRefs,purpose,schema';
 if(!extended&&projectionManifest.schema!=='wls.recorded-reader-bindings.v1'||Object.keys(projectionManifest).sort().join(',')!==fields)throw Error('recorded-reader-binding-fields');
 readerBindings={projectionRefs:projectionManifest.projectionRefs,purpose:projectionManifest.purpose,...(extended?{domainRefs:projectionManifest.domainRefs}:{}),...(withAssets?{spatialAssetPins:projectionManifest.spatialAssetPins}:{})};
}else readerBindings={projectionRefs:projectionManifest}; // retained legacy manifest
let readRecipes={schema:'wls.read-recipe-catalog.v1',recipes:[]};
if(process.env.WLS_READ_RECIPES)readRecipes=await loadReadRecipes(process.env.WLS_READ_RECIPES);
const ledger=await openLedger(process.argv[2]),reader=recordedReader(ledger,readerBindings);
if(process.argv[5]){const bytes=await readFile(process.argv[5]);if(bytes.length>4096)throw Error('packet-binding-budget');attachRecordedPackets(reader,ledger,{packetRefs:parseStrict(bytes.toString('utf8'))});}
if(process.argv[4]&&process.argv[4]!=='-'){const bytes=await readFile(process.argv[4]);if(bytes.length>4096)throw Error('retrieval-binding-budget');const bindings=parseStrict(bytes.toString('utf8'));if(Object.keys(bindings).sort().join(',')!=='ontologyRef,principalRef,roleRegistryRef')throw Error('retrieval-binding-fields');attachRetrieval(reader,{...bindings,kernel:kernelBinding(),cache:retrievalCache(resolve(process.argv[2],'retrieval-cache')),index:retrievalIndex(resolve(process.argv[2],'retrieval-index'))});}
const native=createServer(reader),web=createMapServer(reader,{storageRoot:resolve(process.argv[2],'ui-state'),initialCutoff:new Date().toISOString().replace(/\.\d{3}Z$/,'Z'),retrievalPurpose:readerBindings.purpose??null,spatialAssetPurpose:reader.hasSpatialAssetPins?readerBindings.purpose:null,readRecipes,enableNarratives:process.env.WLS_PRIVATE_NARRATIVES==='1'});
let mcp=null;const log=process.env.WLS_MCP_STDIO==='1'?console.error:console.log;
try{
 await new Promise((r,j)=>{native.once('error',j);native.listen(8173,'127.0.0.1',r);});
 await new Promise((r,j)=>{web.server.once('error',j);web.server.listen(8174,'127.0.0.1',r);});
 await mkdir(resolve(process.argv[2],'ui-state'),{recursive:true,mode:0o700});
 await writeFile(resolve(process.argv[2],'ui-state/native-capability.json'),JSON.stringify({origin:'http://127.0.0.1:8174',capability:web.nativeCapability}),{mode:0o600});
 if(process.env.WLS_MCP_STDIO==='1'){mcp=createMcp(reader);await mcp.connect(new StdioServerTransport());}
 log('Recorded native read service: http://127.0.0.1:8173');
 log('Recorded map workbench: http://127.0.0.1:8174/#bootstrap='+web.bootstrap);
}catch(error){native.close();web.server.close();await ledger.close();throw error;}
let closing=false;async function stop(){if(closing)return;closing=true;await Promise.all([new Promise(r=>native.close(r)),new Promise(r=>web.server.close(r)),mcp?.close()]);await ledger.close();}
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
