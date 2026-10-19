/** Freeze the trusted local Node executable and closed source import set. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
if(process.version!=='v24.19.0')throw Error('PINNED_NODE_VERSION_REQUIRED');
const hash=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const paths=['services/framemapper-worker/main.mjs','adapters/framemapper/economy.ts','adapters/framemapper/industrial.ts','adapters/framemapper/scenes.ts','adapters/framemapper/scenes-core.ts','adapters/framemapper/scene-context.ts','adapters/framemapper/upstream/industrialObservationQuality.ts','adapters/framemapper/upstream/types.ts','contracts/codec.ts','contracts/json-wire.ts'];
const sourcePins=[];for(const path of paths)sourcePins.push({path,digest:hash(await readFile(path))});
await mkdir('local-results',{recursive:true});
const built=await build({entryPoints:['services/framemapper-worker/main.mjs'],outfile:'local-results/framemapper-worker.mjs',platform:'node',format:'esm',bundle:true,target:'node24',metafile:true});
if(JSON.stringify(Object.keys(built.metafile.inputs).sort())!==JSON.stringify([...paths].sort()))throw Error('FRAMEMAPPER_IMPORT_CLOSURE');
const receipt={bundleDigest:hash(await readFile('local-results/framemapper-worker.mjs')),compiler:'esbuild/0.28.2',schema:'wls.framemapper-runtime.v1',nodeVersion:process.version,nodeExecutable:process.execPath,nodeDigest:hash(await readFile(process.execPath)),sourcePins};
await mkdir('docs/qualification/current',{recursive:true});await writeFile('docs/qualification/current/framemapper-build.json',JSON.stringify(receipt,null,2)+'\n');
console.log('Pinned FrameMapper worker: Node '+process.version+'; '+paths.length+' fixed source files.');

// Upstream cases are test-only and never enter the fixed runtime import closure.
await build({entryPoints:['adapters/framemapper/upstream/industrialObservationQuality.cases.ts'],outfile:'local-results/framemapper-industrial-cases.mjs',platform:'node',format:'esm',bundle:true,target:'node24'});
await build({entryPoints:['adapters/framemapper/scenes.ts'],outfile:'local-results/framemapper-scenes.mjs',platform:'node',format:'esm',bundle:true,target:'node24'});
