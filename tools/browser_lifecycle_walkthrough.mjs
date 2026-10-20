/** Development-only actual MapLibre/plugin disposal observation; never bundled by the app. */
import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/full-continuation';await mkdir(out,{recursive:true});
const source=`
import * as gl from 'maplibre-gl';
import {localLayerControl} from './apps/map-workbench/layer-control.ts';
import {SwipeControl} from 'maplibre-gl-swipe';
import {TimeSliderControl} from 'maplibre-gl-time-slider';
import {MapLifecycle} from './apps/map-workbench/lifecycle.ts';
gl.setWorkerUrl('/map-worker.js');
const NativeWorker=window.Worker,workers=new Set();
window.Worker=class extends NativeWorker {constructor(...args){super(...args);workers.add(this);}terminate(){workers.delete(this);return super.terminate();}};
const style=()=>({version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#dfeaed'}}]});
const data=(name,cycle)=>({type:'FeatureCollection',features:[{type:'Feature',properties:{id:name+':'+cycle},geometry:{type:'Point',coordinates:name==='records'?[-83,42]:[-81,43]}}]});
const check=(value,message)=>{if(!value)throw Error(message);};
const loaded=(map)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('MAP_LOAD_TIMEOUT')),12000);map.once('load',()=>{clearTimeout(timer);resolve();});});
window.run=async()=>{
 const observations=[],errors=[];
 for(let cycle=0;cycle<3;cycle++){
  const container=document.createElement('div');container.style.cssText='width:800px;height:500px';document.body.append(container);
  const map=new gl.Map({container,style:style(),center:[-82,42],zoom:5,attributionControl:false});
  await loaded(map);const owner=new MapLifecycle(map,m=>errors.push(m));
  const listenerCount=()=>Object.values(map._listeners??{}).reduce((n,list)=>n+list.length,0);
  const initialListeners=listenerCount();
  const hostPresentation=[{id:'records',visible:false,opacity:.35,order:1},{id:'previous',visible:true,opacity:.85,order:0}];
  owner.localPointLayers(name=>data(name,cycle),cycle===0?undefined:()=>hostPresentation);
  const binding=cycle===0?undefined:{intent:()=>{throw Error('UNREQUESTED_LAYER_INTENT');},describe:id=>({order:id==='records'?1:0,available:true,text:'Authored lifecycle fixture; no source rights grant.'})};
  const layers=localLayerControl(m=>errors.push(m),binding);owner.control('layers',layers);owner.control('layers',localLayerControl(m=>errors.push(m)));
  const timeline=new TimeSliderControl({startDate:new Date('2026-10-18T01:00:00Z'),endDate:new Date('2026-10-18T17:00:00Z'),initialDate:new Date('2026-10-18T17:00:00Z'),sources:[],autoPlay:false,granularity:'hour',granularities:['hour']});
  timeline.addSource=()=>{throw Error('SOURCE_DISCOVERY_DISABLED');};owner.control('time',timeline);
  owner.control('swipe',new SwipeControl({leftLayers:['previous'],rightLayers:['records']}));
  check(owner.hasControl('layers')&&owner.hasControl('time')&&owner.hasControl('swipe'),'CONTROL_MOUNT');
  const controls=map._controls.length;
  map.setLayoutProperty('records','visibility','none');map.setPaintProperty('records','circle-opacity',.35);map.moveLayer('records');
  for(let replacement=0;replacement<3;replacement++){
   if(cycle>0){map.setLayoutProperty('records','visibility','visible');map.setPaintProperty('records','circle-opacity',1);}
   const ready=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('STYLE_TIMEOUT')),10000);map.once('style.load',()=>{clearTimeout(timer);resolve();});});
   owner.replaceStyle(style());await ready;
   check(map.getLayer('records')&&map.getLayer('previous'),'LAYERS_NOT_RESTORED');
   check(map.getLayoutProperty('records','visibility')==='none','VISIBILITY_LOST');
   check(Math.abs(map.getPaintProperty('records','circle-opacity')-.35)<1e-9,'OPACITY_LOST');
   check(map.getStyle().layers.at(-1).id==='records','ORDER_LOST');
   check(Object.keys(map.getStyle().sources).length===2,'SOURCE_MEMBERSHIP');
   check(map._controls.length===controls,'DUPLICATE_CONTROL');
  }
  let aborted=false;const pending=fetch('/pending',{signal:owner.controller.signal}).catch(e=>{aborted=e.name==='AbortError';});
  // Wait until the HTTP request has actually started before disposal.
  await new Promise(r=>setTimeout(r,40));
  owner.dispose();await pending;
  check(aborted,'PENDING_REQUEST_NOT_ABORTED');check(map._controls.length===0,'CONTROL_NOT_REMOVED');
  check(!map.getLayer('records')&&!map.getSource('records')&&!map.getLayer('previous')&&!map.getSource('previous'),'OWNED_RESOURCES_REMAIN');
  check(listenerCount()===initialListeners,'ORPHAN_MAP_LISTENER:'+initialListeners+':'+listenerCount());
  map.remove();container.remove();await new Promise(r=>setTimeout(r,200));
  // MapLibre 6.15 retains one known shared RTL dispatcher per JS realm. It is
  // owned by the page session, not leaked once per map/style replacement.
  check(workers.size===1,'SHARED_WORKER_MEMBERSHIP');check(!document.querySelector('canvas'),'ORPHAN_CANVAS');
  observations.push({cycle,presentationOwner:cycle===0?'local-lifecycle':'host-registry',styleReplacements:3,controlsBefore:controls,controlsAfter:0,sharedWorkers:workers.size,aborted});
 }
 gl.getGlobalDispatcher().remove(true);await new Promise(r=>setTimeout(r,100));
 check(workers.size===0,'SESSION_WORKER_NOT_RELEASED');
 check(errors.length===0,'PLUGIN_OR_LIFECYCLE_ERROR');return {observations,errors,workersAfterSession:workers.size};
};`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
const assets=new Map([
 ['/',{type:'text/html',bytes:Buffer.from('<!doctype html><html lang="en"><title>Development lifecycle observation</title><link rel="stylesheet" href="/maplibre.css"><script type="module" src="/probe.js"></script><body><h1>Local lifecycle observation</h1></body></html>')}],
 ['/probe.js',{type:'text/javascript',bytes:bundle.outputFiles[0].contents}],
 ['/map-worker.js',{type:'text/javascript',bytes:await readFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs')}],
 ['/maplibre.css',{type:'text/css',bytes:await readFile('node_modules/maplibre-gl/dist/maplibre-gl.css')}]
]);
let activeRequests=0,startedRequests=0;const pending=new Set();
const server=createServer((req,res)=>{
 if(req.url==='/pending'){activeRequests++;startedRequests++;pending.add(res);res.on('close',()=>{activeRequests--;pending.delete(res);});return;}
 const a=assets.get(req.url);if(!a){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':a.type,'Cache-Control':'no-store'});res.end(a.bytes);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const receipt={schema:'wls.map-lifecycle-browser-check.v1',sourceRevision:JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,status:'running',scope:'Development-only CPU SwiftShader MapLibre and selected controls. Authored points; no real source, physical GPU, performance or assistive-technology qualification.',externalRequests:[],errors:[]};
let browser;
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const page=await browser.newPage({viewport:{width:1000,height:750},reducedMotion:'reduce'});
 await page.route('**/*',route=>{const u=route.request().url();if(!u.startsWith(origin+'/')&&!u.startsWith('blob:')&&!u.startsWith('data:')){receipt.externalRequests.push(u);return route.abort();}return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 await page.goto(origin);await page.waitForFunction(()=>typeof window.run==='function');
 receipt.result=await page.evaluate(()=>window.run());
 await page.waitForTimeout(100);receipt.activeRequests=activeRequests;receipt.startedRequests=startedRequests;
 if(activeRequests||startedRequests!==3||receipt.errors.length||receipt.externalRequests.length)throw Error('LIFECYCLE_BOUNDARY_FAILURE');
 receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;throw e;}
finally{await browser?.close();for(const res of pending)res.destroy();await new Promise(r=>server.close(r));await writeFile(out+'/map-lifecycle-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
