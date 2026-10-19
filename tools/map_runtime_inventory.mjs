import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const lock=JSON.parse(await readFile('package-lock.json','utf8'));
const enabled=['maplibre-gl-layer-control','maplibre-gl-swipe','maplibre-gl-time-slider'];
const references=JSON.parse(await readFile('docs/map-workbench/github-review-pins.json','utf8')).references;
const packages=[];
for(const name of ['maplibre-gl',...enabled]){
 const entry=lock.packages['node_modules/'+name],manifest=JSON.parse(await readFile('node_modules/'+name+'/package.json','utf8'));
 const files=['package.json',name==='maplibre-gl'?'LICENSE.txt':'LICENSE',name==='maplibre-gl'?'dist/maplibre-gl.mjs':'dist/index.mjs'];
 packages.push({name,version:manifest.version,registryArtifact:entry.resolved,registryIntegrity:entry.integrity,license:manifest.license,
  files:await Promise.all(files.map(async path=>({path,sha256:sha(await readFile('node_modules/'+name+'/'+path))}))),
  runtimeScope:name==='maplibre-gl'?'One local renderer, inline GeoJSON, no remote basemap':name==='maplibre-gl-layer-control'?'Fixed layer IDs; style editor/context menu/background presets disabled':name==='maplibre-gl-swipe'?'Local current/previous projection display only':'View-cutoff intent only; no provider sources or date-list URL'});
}
const output={schema:'wls.map-runtime-selection.v1',packages,references:references.map(r=>({id:r.id,name:r.name,enabled:enabled.includes(r.name),
 reason:enabled.includes(r.name)?'Exact npm artifact installed, API declarations reviewed, fixed wrapper bundled; browser rendering qualification remains open':r.reuseDecision??r.runtimeQualification??'Optional provider excluded from this runtime; no source, credential, script or GPU authority'})),
 scope:'Historical GitHub metadata receipts remain unchanged. npm registry artifacts are separately pinned; no claim that npm tarballs equal an attached archive or the GitHub review tree.',
 browserQualification:{status:'blocked',reason:'Connected browser navigation timed out; cloud browser cannot reach workspace loopback. Build/security checks are separate.'}};
await writeFile('docs/map-workbench/runtime-selection.json',JSON.stringify(output,null,2)+'\n');
