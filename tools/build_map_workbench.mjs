import {build} from 'esbuild';
import {editorPatch} from './map_editor_patch.mjs';
import {mkdir,copyFile} from 'node:fs/promises';
const out='local-results/map-workbench';await mkdir(out,{recursive:true});
await build({plugins:[editorPatch],entryPoints:['apps/map-workbench/app.ts'],outfile:out+'/app.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:false,metafile:true});
await copyFile('apps/map-workbench/index.html',out+'/index.html');
await copyFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs',out+'/map-worker.js');
