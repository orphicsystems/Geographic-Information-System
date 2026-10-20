/** CPU browser lifecycle checks with controlled authority and clocks. */
import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/retained-source-ui';await mkdir(out,{recursive:true});
const source=String.raw`
import {RetainedSourcePanel,sourceChoices,sourceHandle,sourceStatus} from './apps/map-workbench/retained-source-panel.ts';
import {retainedSourceBytes} from './apps/map-workbench/retained-source-bytes.ts';
const check=(v,m)=>{if(!v)throw Error(m);};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const nativeTimeout=window.setTimeout.bind(window),nativeClear=window.clearTimeout.bind(window),nativeNow=Date.now,nativePerf=performance.now.bind(performance),perfDescriptor=Object.getOwnPropertyDescriptor(performance,'now');
const wait=async predicate=>{const deadline=nativePerf()+3000;while(!predicate()){if(nativePerf()>=deadline)throw Error('COMPONENT_WAIT_TIMEOUT');await new Promise(r=>nativeTimeout(r,1));}};
const sha=async bytes=>'sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
window.run=async()=>{
 const observations=[],timers=new Map();let clock=Date.parse('2026-10-20T12:00:00Z'),mono=0,nextTimer=1;
 Date.now=()=>clock;Object.defineProperty(performance,'now',{configurable:true,value:()=>mono});
 window.setTimeout=(fn,delay=0,...args)=>{const id=nextTimer++;timers.set(id,{at:mono+Number(delay),fn:()=>fn(...args)});return id;};window.clearTimeout=id=>{timers.delete(id);};
 const tick=async(ms,wall=ms)=>{mono+=ms;clock+=wall;for(let count=0;;count++){const next=[...timers].filter(([,v])=>v.at<=mono).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;if(count>100)throw Error('TIMER_LOOP');timers.delete(next[0]);next[1].fn();}await Promise.resolve();};
 const raw=new TextEncoder().encode('{"type":"FeatureCollection","features":[{"type":"Feature","id":"one","geometry":{"type":"Point","coordinates":[170,-0.0]},"properties":{"label":"<script>window.injected=true</script>"}}]}');
 const sourceDigest=await sha(raw);
 async function setup(options={}){
  const host=document.createElement('section');host.innerHTML='<button id="source-refresh"></button><button id="source-inspect-text"></button><p id="source-status"></p><ol id="source-choices"></ol><div id="source-metadata"></div><pre id="source-text"></pre>';document.body.append(host);
  const context={projection:{id:'projection:fixture',admissionRef:'fixture:projection',cutoff:'2026-10-20T13:00:00Z',dataMode:'recorded'},comparison:null,product:'corridor',generation:0,access:0};
  const scope={purpose:'fixture:panel',projection:{product:'corridor',cutoff:context.projection.cutoff,projectionId:context.projection.id,projectionRef:context.projection.admissionRef,dataMode:'recorded'},comparison:null};
  const descriptor={schema:'wls.retained-spatial-source-asset.v1',representation:'original-retained-source',source:{ref:'fixture:original',digest:sourceDigest,byteLength:raw.byteLength,mediaType:'application/geo+json',profile:'wls:retained-point-geojson-small.v1',clocks:{publishedAt:'2026-10-19T00:00:00Z',capturedAt:'2026-10-19T01:00:00Z',availableAt:'2026-10-19T02:00:00Z',admittedAt:'2026-10-19T03:00:00Z'},observationTime:null},request:{ref:'fixture:request',digest:'sha256:'+'2'.repeat(64),inputCutoff:'2026-10-19T04:00:00Z',purpose:scope.purpose},execution:{occurrenceRef:'wls:ncp:execution-'+'a'.repeat(32),occurrenceDigest:'sha256:'+'3'.repeat(64),executionId:'execution-'+'a'.repeat(32),resultId:'result-'+'b'.repeat(32),resultDigest:'sha256:'+'4'.repeat(64),operation:'wls.geo.read-features.v1',createdAt:'2026-10-19T05:00:00.123456Z',availableAt:'2026-10-19T05:00:00Z',admittedAt:'2026-10-19T06:00:00Z'},frame:{horizontalCrs:'EPSG:4326',axisOrder:'longitude,latitude',coordinateUnits:'degree',verticalDatum:null,transformation:null},spatial:{kind:'points',sourceFeatureCount:1},selection:{bbox:[169,-1,171,1],fields:['label']},limitations:['Delivers the complete original source; selection metadata describes the retained computation.','Retention, hashes and completed computation do not establish physical truth.']};
  const handle={schema:'wls.spatial-asset-handle.v1',handle:'asset_'+'B'.repeat(43),expiresAt:new Date(clock+(options.lifetime??60000)).toISOString(),scope,descriptorDigest:'sha256:'+'5'.repeat(64),descriptor};
  const list={schema:'wls.retained-spatial-asset-choices.v1',scope,expiresAt:new Date(clock+(options.choiceLifetime??60000)).toISOString(),choices:[{choice:'choice_'+'A'.repeat(43),ordinal:1}]};
  const status={schema:'wls.spatial-asset-status.v1',handle:handle.handle,expiresAt:handle.expiresAt,scope,descriptorDigest:handle.descriptorDigest};
  const events=[],hooks={};
  const api=async(path,body,timeout,signal)=>{events.push({path,signal});if(path==='/api/spatial-assets')return hooks.list?hooks.list():structuredClone(list);if(path.startsWith('/api/spatial-asset-status?'))return hooks.status?hooks.status(signal):structuredClone(status);if(path.startsWith('/api/spatial-asset?'))return hooks.descriptor?hooks.descriptor(signal):structuredClone(handle);throw Error('UNEXPECTED_PANEL_ROUTE');};
  const bytes=async(value,expected,signal)=>{events.push({path:'bytes',signal});check(value===handle.handle&&expected.byteLength===raw.length,'BYTE_REQUEST_BINDING');return hooks.bytes?hooks.bytes(signal):Uint8Array.from(raw);};
  const panel=new RetainedSourcePanel(()=>({...context}),api,bytes);panel.setEnabled(true);await panel.refresh();
  const inspect=async()=>{host.querySelector('#source-choices button').click();await wait(()=>host.querySelector('#source-metadata').textContent.includes('fixture:original'));};
  const show=async()=>{host.querySelector('#source-inspect-text').click();await wait(()=>host.querySelector('#source-text').textContent.length>0);};
  return {host,context,scope,descriptor,handle,list,status,hooks,events,panel,inspect,show,
   close(){panel.dispose();check(timers.size===0,'PANEL_TIMER_LEAK');host.remove();},
  };
 }
 try{
  let f=await setup();
  const refuses=(action,name)=>{let refused=false;try{action();}catch{refused=true;}check(refused,name);};
  check(sourceChoices(f.list,f.context).choices[0].ordinal===1,'VALID_OPAQUE_CHOICE_REFUSED');
  for(const [name,mutate] of [
   ['raw-reference',v=>{v.choices[0]={occurrenceRef:f.descriptor.execution.occurrenceRef};}],
   ['extra-field',v=>{v.choices[0].sourceRef=f.descriptor.source.ref;}],
   ['ordinal',v=>{v.choices[0].ordinal=2;}],
   ['duplicate',v=>{v.choices.push({...v.choices[0],ordinal:2});}],
   ['oversized',v=>{v.choices=Array.from({length:17},(_,i)=>({choice:'choice_'+String.fromCharCode(65+i).repeat(43),ordinal:i+1}));}],
   ['cutoff',v=>{v.scope.projection.cutoff='2026-10-20T14:00:00Z';}],
   ['comparison',v=>{v.scope.comparison={...v.scope.projection};}],
   ['expiry',v=>{v.expiresAt=v.expiresAt.replace('.000Z','Z');}],
  ]){const value=structuredClone(f.list);mutate(value);refuses(()=>sourceChoices(value,f.context),'CHOICE_CONTRACT_ACCEPTED_'+name);}
  const checked=sourceHandle(f.handle,f.context,f.scope);
  for(const [name,mutate] of [
   ['wrong-token',v=>{v.handle='asset_'+'C'.repeat(43);}],
   ['extended-expiry',v=>{v.expiresAt=new Date(Date.parse(v.expiresAt)+1).toISOString();}],
   ['descriptor-digest',v=>{v.descriptorDigest='sha256:'+'6'.repeat(64);}],
   ['scope',v=>{v.scope.projection.projectionId='wrong-projection';}],
   ['extra-field',v=>{v.permission=true;}],
  ]){const value=structuredClone(f.status);mutate(value);refuses(()=>sourceStatus(value,checked),'STATUS_CONTRACT_ACCEPTED_'+name);}
  const wrong=structuredClone(f.handle);wrong.descriptor.execution.occurrenceRef='wls:ncp:execution-'+'f'.repeat(32);refuses(()=>sourceHandle(wrong,f.context,f.scope),'UNBOUND_EXECUTION_ACCEPTED');f.close();observations.push({closedOpaqueChoicesAndExactScope:'pass',immutableHandleStatusBinding:'pass'});
  f=await setup();await f.inspect();await f.show();check(f.host.querySelector('#source-text').textContent===new TextDecoder().decode(raw),'ORIGINAL_BYTES_CHANGED');check(!f.host.querySelector('#source-text script')&&window.injected===undefined,'SOURCE_HTML_EXECUTED');check(f.events.filter(e=>e.path.startsWith('/api/spatial-asset-status')).length===1,'NO_FINAL_POST_HASH_AUTHORIZATION');f.close();observations.push({originalTextInert:'pass',freshStatusAfterHash:'pass'});
  for(const boundary of ['view','access']){
   f=await setup();await f.inspect();const pending=deferred();let signal;
   f.hooks.bytes=s=>{signal=s;return pending.promise;};f.host.querySelector('#source-inspect-text').click();await wait(()=>!!signal);
   if(boundary==='view')f.context.generation++;else f.context.access++;f.panel.invalidate();check(signal.aborted,'LATE_BYTES_NOT_CANCELLED');pending.resolve(Uint8Array.from(raw));await new Promise(r=>nativeTimeout(r,5));check(f.host.querySelector('#source-text').textContent===''&&f.host.querySelector('#source-metadata').textContent==='','LATE_BYTES_REPOPULATED_'+boundary);f.close();
  }observations.push({lateBytesAfterViewOrAccessLoss:'pass'});
  f=await setup();await f.inspect();const originalDigest=crypto.subtle.digest.bind(crypto.subtle),hash=deferred();let hashEntered=false;
  crypto.subtle.digest=()=>{hashEntered=true;return hash.promise;};
  try{f.host.querySelector('#source-inspect-text').click();await wait(()=>hashEntered);f.context.comparison={...f.context.projection,id:'comparison:changed'};f.context.generation++;f.panel.invalidate();hash.resolve(await originalDigest('SHA-256',raw));await new Promise(r=>nativeTimeout(r,5));check(f.host.querySelector('#source-text').textContent==='','LATE_HASH_REPOPULATED_SOURCE');}finally{crypto.subtle.digest=originalDigest;f.close();}observations.push({lateHashAfterComparisonChange:'pass'});
  f=await setup();await f.inspect();f.hooks.status=()=>Promise.reject(Error('rights-blocked'));f.host.querySelector('#source-inspect-text').click();await wait(()=>f.host.querySelector('#source-status').textContent.includes('unavailable'));check(f.host.querySelector('#source-metadata').textContent===''&&f.host.querySelector('#source-text').textContent==='','FINAL_AUTH_REFUSAL_DISCLOSED_SOURCE');f.close();observations.push({revocationBeforeTextCommit:'pass'});
  f=await setup();await f.inspect();await f.show();f.hooks.status=()=>Promise.reject(Error('rights-blocked'));await tick(5000);await wait(()=>f.host.querySelector('#source-metadata').textContent==='');check(f.host.querySelector('#source-text').textContent==='','POLL_REVOCATION_RETAINED_TEXT');f.close();observations.push({periodicStatusRefusalRemovesDisplayedSource:'pass'});
  f=await setup({lifetime:20});await f.inspect();await f.show();await tick(20,-60000);check(f.host.querySelector('#source-metadata').textContent===''&&f.host.querySelector('#source-text').textContent==='','CLOCK_ROLLBACK_EXTENDED_HANDLE');f.close();observations.push({fixedExpiryDespiteWallRollback:'pass'});
  f=await setup({lifetime:1000});await f.inspect();clock+=1000;f.host.querySelector('#source-inspect-text').click();check(f.host.querySelector('#source-metadata').textContent==='','WALL_FORWARD_EXPIRY_RETAINED_METADATA');f.close();observations.push({forwardWallExpiryOnAction:'pass'});
  f=await setup({lifetime:1000});await f.inspect();const expiredRead=deferred();f.hooks.bytes=()=>expiredRead.promise;f.host.querySelector('#source-inspect-text').click();await wait(()=>f.events.some(e=>e.path==='bytes'));clock+=1000;expiredRead.resolve(Uint8Array.from(raw));await wait(()=>f.host.querySelector('#source-metadata').textContent==='');check(f.host.querySelector('#source-text').textContent==='','EXPIRED_READ_COMMITTED_BYTES');f.close();observations.push({expiryWhileBytesPendingClearsMetadata:'pass'});
  f=await setup({choiceLifetime:20});await f.inspect();await tick(20);check(f.host.querySelectorAll('#source-choices button').length===0,'EXPIRED_CHOICES_RETAINED');check(f.host.querySelector('#source-metadata').textContent.includes('fixture:original'),'CHOICE_EXPIRY_DESTROYED_VALID_HANDLE');f.close();observations.push({opaqueChoicesExpireIndependently:'pass'});
  f=await setup();const pending=deferred();let descriptorSignal;f.hooks.descriptor=s=>{descriptorSignal=s;return pending.promise;};f.host.querySelector('#source-choices button').click();await wait(()=>!!descriptorSignal);f.panel.dispose();check(descriptorSignal.aborted&&timers.size===0,'DISPOSE_RETAINED_WORK');pending.resolve(f.handle);await new Promise(r=>nativeTimeout(r,5));check(f.host.querySelector('#source-metadata').textContent==='','DISPOSED_DESCRIPTOR_REAPPEARED');f.host.remove();observations.push({disposeAbortsAndDropsTimers:'pass'});
  f=await setup();await f.inspect();const read=deferred();f.hooks.bytes=()=>read.promise;f.host.querySelector('#source-inspect-text').click();await wait(()=>f.events.some(e=>e.path==='bytes'));await tick(5000);check(!f.events.some(e=>e.path.startsWith('/api/spatial-asset-status')),'POLL_OVERLAPPED_OWNED_BYTE_READ');read.resolve(Uint8Array.from(raw));await wait(()=>f.host.querySelector('#source-text').textContent.length>0);check(f.events.filter(e=>e.path.startsWith('/api/spatial-asset-status')).length===1,'FINAL_STATUS_NOT_SERIAL');f.close();observations.push({oneOwnedReadAndStatus:'pass'});
  // Network/body validation uses real Response/ReadableStream with a test-only
  // fetch adapter. Nothing below claims server rights or native acceptance.
  const originalFetch=window.fetch,failures=[],rootAbort=new AbortController(),byteReader=retainedSourceBytes(()=> 'fixture:token',rootAbort.signal,code=>failures.push(code));
  const response=(bytes,headers={})=>new Response(bytes,{status:200,headers:{'Content-Type':'application/geo+json','Content-Length':String(raw.length),...headers}});
  try{
   window.fetch=async()=>response(Uint8Array.from(raw));check((await byteReader('asset_'+'B'.repeat(43),{byteLength:raw.length,mediaType:'application/geo+json'},new AbortController().signal)).length===raw.length,'BOUNDED_READER_VALID_BYTES');
   for(const mode of ['overlong','short','mime','encoding','range','declared']){window.fetch=async()=>response(mode==='overlong'?new Uint8Array(raw.length+1):mode==='short'?new Uint8Array(raw.length-1):raw,mode==='mime'?{'Content-Type':'text/html'}:mode==='encoding'?{'Content-Encoding':'gzip'}:mode==='range'?{'Content-Range':'bytes 0-1/2'}:mode==='declared'?{'Content-Length':'999999999'}:{});let refused=false;try{await byteReader('asset_'+'B'.repeat(43),{byteLength:raw.length,mediaType:'application/geo+json'},new AbortController().signal);}catch{refused=true;}check(refused,'BYTE_RESPONSE_ACCEPTED_'+mode);}
   window.fetch=async()=>new Response('not JSON',{status:403});let refused=false;try{await byteReader('asset_'+'B'.repeat(43),{byteLength:raw.length,mediaType:'application/geo+json'},new AbortController().signal);}catch{refused=true;}check(refused&&failures.at(-1)==='access-revoked','MALFORMED_403_DID_NOT_CLEAR_ACCESS');
   const beforeFailures=failures.length;window.fetch=async()=>new Response(new ReadableStream({cancel(){throw Error('fixture-cancel-error');}}),{status:403});refused=false;try{await byteReader('asset_'+'B'.repeat(43),{byteLength:raw.length,mediaType:'application/geo+json'},new AbortController().signal);}catch{refused=true;}check(refused&&failures.length===beforeFailures+1&&failures.at(-1)==='access-revoked','CANCEL_FAILURE_PREVENTED_ACCESS_REMOVAL');
  }finally{window.fetch=originalFetch;rootAbort.abort();}
  observations.push({boundedByteBodiesAndMime:'pass',malformed403StillRemovesAccess:'pass'});
  return {observations};
 }finally{timers.clear();Date.now=nativeNow;window.setTimeout=nativeTimeout;window.clearTimeout=nativeClear;if(perfDescriptor)Object.defineProperty(performance,'now',perfDescriptor);else delete performance.now;}
};`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
const assets=new Map([['/',{type:'text/html',bytes:Buffer.from('<!doctype html><html lang="en"><title>Source panel lifecycle probe</title><link rel="icon" href="data:,"><script type="module" src="/probe.js"></script><body></body></html>')}],['/probe.js',{type:'text/javascript',bytes:bundle.outputFiles[0].contents}]]);
const server=createServer((req,res)=>{const asset=assets.get(req.url);if(!asset){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':asset.type,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'"});res.end(asset.bytes);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const receipt={schema:'wls.source-panel-lifecycle.v1',status:'running',sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,scope:'Actual CPU Chromium DOM with controlled host callbacks, promises and clocks; not native/source/production or named AT acceptance.',errors:[],externalRequests:[]};let browser;
try{browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');const page=await browser.newPage();page.on('pageerror',e=>receipt.errors.push(e.message));await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});await page.goto(origin);await page.waitForFunction(()=>typeof window.run==='function');receipt.result=await page.evaluate(()=>window.run());if(receipt.errors.length||receipt.externalRequests.length)throw Error('SOURCE_PANEL_BROWSER_BOUNDARY');receipt.status='pass';}
catch(error){receipt.status='fail';receipt.failure=error.message;process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server.close(r));await writeFile(out+'/source-panel-lifecycle.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
