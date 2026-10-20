/** Isolated development probe; no testing hooks are shipped in the application. */
import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {editorPatch} from './map_editor_patch.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/geometry-continuation';await mkdir(out,{recursive:true});
const source=`
import * as gl from 'maplibre-gl';import {GeometryEditor} from './apps/map-workbench/geometry-editor.ts';import {AnnotationPanel} from './apps/map-workbench/annotation-panel.ts';
gl.setWorkerUrl('/map-worker.js');
const check=(v,m)=>{if(!v)throw Error(m);},errors=[],changes=[];
const listeners=new Set(),add=document.addEventListener,remove=document.removeEventListener;
document.addEventListener=function(type,callback,...rest){if(type==='keydown')listeners.add(callback);return add.call(this,type,callback,...rest);};
document.removeEventListener=function(type,callback,...rest){if(type==='keydown')listeners.delete(callback);return remove.call(this,type,callback,...rest);};
window.run=async()=>{const observations=[];
 for(let cycle=0;cycle<3;cycle++){
  const host=document.createElement('div');host.style.cssText='width:800px;height:500px';document.body.append(host);
  const map=new gl.Map({container:host,style:{version:8,sources:{retained:{type:'geojson',data:{type:'FeatureCollection',features:[]}}},layers:[{id:'retained-marker',source:'retained',type:'circle',paint:{'circle-opacity':.23,'circle-radius':4}}]},center:[-81,43],zoom:6,attributionControl:false});
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('MAP_TIMEOUT')),10000);map.once('load',()=>{clearTimeout(t);resolve();});});
  const count=()=>Object.values(map._listeners??{}).reduce((n,v)=>n+v.length,0),before=count(),keys=listeners.size;
  const editor=new GeometryEditor(map,g=>changes.push(g),m=>errors.push(m));
  await editor.show({type:'LineString',coordinates:[[-81,43],[-80.5,43.3],[-80,44]]});
  check(map._controls.length===1,'EDITOR_CONTROL_ABSENT');
  await editor.edit();await editor.finish();check(changes.at(-1)?.type==='LineString','EDITOR_FEATURE_ROUNDTRIP');
  const tasks=[editor.draw('Polygon'),editor.edit(),editor.cancel()];await Promise.all(tasks);
  await editor.draw('LineString');await editor.cancel();
  // Hold actual Geoman mode-start dispatch after the wrapper has begun work.
  const fire=editor.gm.events.fire.bind(editor.gm.events);let release,started,hold=true;
  const gate=new Promise(r=>release=r),arrived=new Promise(r=>started=r);
  editor.gm.events.fire=async(name,event,...args)=>{if(hold&&name==='_gm:draw'&&event.action==='mode_start'){hold=false;started();await gate;}return fire(name,event,...args);};
  const drawing=editor.draw('LineString');await arrived;let cancelled=false;const cancelling=editor.cancel().then(()=>cancelled=true);
  try{await new Promise(r=>setTimeout(r,25));check(!cancelled,'CANCEL_FINISHED_BEFORE_PENDING_MODE_START');}finally{release();editor.gm.events.fire=fire;await Promise.all([drawing,cancelling]);}
  check(!Object.keys(editor.gm.actionInstances).some(k=>k.startsWith('draw__')||k.startsWith('edit__')),'MODE_ACTIVATED_AFTER_CANCEL');
  const horizontal={type:'LineString',coordinates:[[2,0],[1,0],[0,0]]};await editor.show(horizontal);const roundtrip=await editor.finish();check(JSON.stringify(roundtrip)===JSON.stringify(horizontal),'IMPORTED_LINE_DIRECTION_CHANGED');
  await editor.show(horizontal);check(JSON.stringify(await editor.finish())===JSON.stringify(horizontal),'RELOADED_LINE_DIRECTION_CHANGED');
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'v',ctrlKey:true,bubbles:true}));
  check(map.getPaintProperty('retained-marker','circle-opacity')===.23,'HOST_PAINT_MUTATED');
  await editor.dispose();
  check(map._controls.length===0,'EDITOR_CONTROL_LEAK');check(Object.keys(map.getStyle().sources).join(',')==='retained','EDITOR_SOURCE_LEAK:'+Object.keys(map.getStyle().sources));
  check(map.getStyle().layers.length===1,'EDITOR_LAYER_LEAK');check(count()===before,'EDITOR_LISTENER_LEAK:'+before+':'+count());check(listeners.size===keys,'DOCUMENT_SHORTCUT_LEAK');
  const pending=new GeometryEditor(map,g=>changes.push(g),m=>errors.push(m));await pending.dispose();
  check(map._controls.length===0,'PENDING_EDITOR_CONTROL_LEAK');check(Object.keys(map.getStyle().sources).join(',')==='retained','PENDING_SOURCE_LEAK');
  const panelHost=document.createElement('section');document.body.append(panelHost);
  for(const id of ['annotate','annotation-draw','annotation-edit','annotation-apply','annotation-save','annotation-cancel','annotation-refresh','annotation-revert','annotation-status','annotation-detail','reason','annotation-coordinates','annotation-list','annotation-history','annotation-type']){const tag=['annotation-list','annotation-history','annotation-type'].includes(id)?'select':id==='reason'?'input':id==='annotation-coordinates'?'textarea':id.endsWith('status')||id.endsWith('detail')?'div':'button';const e=document.createElement(tag);e.id=id;panelHost.append(e);}
  document.getElementById('annotation-type').innerHTML='<option>Point</option><option>LineString</option><option>Polygon</option>';
  const panel=new AnnotationPanel(()=>({map,projection:{id:'fixture:wrap',cutoff:'2026-10-18T17:00:00Z'},state:{product:'corridor',selectedId:null}}),async()=>({annotations:[]}),async()=>{throw Error('UNEXPECTED_SAVE');});panel.sync();map.setCenter([190,43]);document.getElementById('annotate').click();check(document.getElementById('annotation-coordinates').value==='-170, 43','WORLD_COPY_POINT_NOT_NORMALIZED');await panel.dispose();panelHost.remove();
  map.remove();host.remove();observations.push({cycle,rapidDrawEditCancel:'pass',heldModeCancellation:'pass',lineOrderPreserved:'pass',worldCopyPoint:'pass',hostPaintPreserved:'pass',resourcesRemoved:'pass',pendingInitializationCancelled:'pass'});
 }
 gl.getGlobalDispatcher().remove(true);check(errors.length===0,'EDITOR_ERRORS:'+errors.join(';'));return {observations,errors};};`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},plugins:[editorPatch],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
const assets=new Map([['/',{type:'text/html',bytes:Buffer.from('<!doctype html><html lang="en"><title>Geometry lifecycle probe</title><link rel="stylesheet" href="/map.css"><script type="module" src="/probe.js"></script><body></body></html>')}],['/probe.js',{type:'text/javascript',bytes:bundle.outputFiles[0].contents}],['/map-worker.js',{type:'text/javascript',bytes:await readFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs')}],['/map.css',{type:'text/css',bytes:await readFile('node_modules/maplibre-gl/dist/maplibre-gl.css')}],['/annotation-marker.png',{type:'image/png',bytes:await readFile('local-results/map-workbench/annotation-marker.png')}]]);
const server=createServer((req,res)=>{const asset=assets.get(req.url);if(!asset){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':asset.type,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; worker-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'"});res.end(asset.bytes);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const receipt={schema:'wls.geometry-editor-lifecycle.v1',status:'running',sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,scope:'Actual selected editor, CPU Chromium, authored geometry; no physical GPU or named AT acceptance.',errors:[],externalRequests:[]};let browser;
try{browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});receipt.browser=browser.version();const page=await browser.newPage();page.on('pageerror',e=>receipt.errors.push(e.message));await page.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(origin+'/')&&!u.startsWith('blob:')&&!u.startsWith('data:')){receipt.externalRequests.push(u);return r.abort();}return r.continue();});await page.goto(origin);await page.waitForFunction(()=>typeof window.run==='function');receipt.result=await page.evaluate(()=>window.run());if(receipt.errors.length||receipt.externalRequests.length)throw Error('LIFECYCLE_BOUNDARY_FAILURE');receipt.status='pass';}
catch(e){receipt.status='fail';receipt.failure=e.message;throw e;}
finally{await browser?.close();await new Promise(r=>server.close(r));await writeFile(out+'/geometry-lifecycle.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
