/** Actual Ledger/NCP and CPU browser checks with authored source/grant fixtures. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {retainedSourceBrowserFixture} from '../tests/support/retained_source_browser_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/retained-source-ui';await mkdir(out,{recursive:true});
const receipt={schema:'wls.retained-source-browser.v1',status:'running',sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,scope:'Actual native Ledger/NCP and CPU Chromium with authored source/rights fixtures. No genuine source, export, physical GPU, production or named AT acceptance.',checks:[],errors:[],consoleErrors:[],httpErrors:[],externalRequests:[],downloads:[],runtimeActions:[]};
let fixture,browser,page,app,expectedLoss=null,json403Fault=null,authorizationHold=null,serverClockOffset=0;const releases=[],responseTasks=[],emittedErrors=new Map();let responseSequence=0;const originalSpawn=childProcess.spawn;
const check=(value,message)=>{if(!value)throw Error(message);};
const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('HELD_RESPONSE_TIMEOUT')),15000))]);}finally{clearTimeout(timer);}};
// The app may abort its own byte request immediately after processing a 410.
// CDP can then lose the body. Bind the browser's actual status/header to the
// original server emission; do not delay access removal to keep CDP data alive.
const responseCode=async response=>{
 if(response.status()!==410){try{return (await response.json()).code??null;}catch{return null;}}
 const token=await response.headerValue('x-wls-fixture-error-observation');
 const emitted=emittedErrors.get(token),path=new URL(response.url()).pathname;
 check(emitted&&emitted.path===path&&emitted.status===response.status(),'UNBOUND_ACTUAL_ERROR_RESPONSE');
 return emitted.code;
};
try{
 fixture=await retainedSourceBrowserFixture();
 childProcess.spawn=function(...args){const child=Reflect.apply(originalSpawn,this,args),end=child.stdin?.end;if(end)child.stdin.end=function(raw,...rest){let action;try{action=JSON.parse(Buffer.from(raw).toString('utf8')).action;}catch{}if(action){receipt.runtimeActions.push(action);check(!['analyze','analyze-scientific'].includes(action),'BROWSER_READ_EXECUTED_ANALYSIS');}return Reflect.apply(end,this,[raw,...rest]);};return child;};syncBuiltinESMExports();
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const start=async()=>{
  expectedLoss=null;json403Fault=null;authorizationHold=null;serverClockOffset=0;
  const base=fixture.reader(),reader={...base,async authorizeSpatialAsset(...args){
   const permit=await base.authorizeSpatialAsset(...args),hold=authorizationHold;
   if(hold&&!hold.used){if(hold.skip>0)hold.skip--;else{hold.used=true;hold.arrived();await hold.gate;}}
   return permit;
  }};
  app=createMapServer(reader,{initialCutoff:fixture.cutoff,storageRoot:fixture.directory+'/map',spatialAssetPurpose:fixture.purpose,clock:()=>Date.now()+serverClockOffset});
  // Test-only HTTP fault around an actual denied status response. A held body
  // cannot delay header-driven access removal; malformed JSON cannot bypass it.
  app.server.prependListener('request',(request,response)=>{
   const path=new URL(request.url,'http://fixture').pathname;
   if(!['/api/spatial-asset','/api/spatial-asset-status','/api/spatial-asset-bytes'].includes(path))return;
   const end=response.end,token=String(++responseSequence);
   response.setHeader('X-WLS-Fixture-Error-Observation',token);
   response.end=function(body,...rest){
    if(response.statusCode===410){
     const bytes=Buffer.from(body),code=JSON.parse(bytes.toString('utf8')).code;
     check(typeof code==='string'&&emittedErrors.size<128,'ERROR_OBSERVATION_BOUND');
     const record={token,path,status:response.statusCode,code,bodySha256:createHash('sha256').update(bytes).digest('hex'),scope:'Original server emission correlated to browser HTTP status/header; no claim that CDP retained the body.'};
     emittedErrors.set(token,record);(receipt.errorResponseObservations??=[]).push(record);
    }
    const fault=path==='/api/spatial-asset-status'?json403Fault:null;
    if(!fault||fault.used||response.statusCode!==403)return Reflect.apply(end,this,[body,...rest]);
    fault.used=true;response.end=end;
    if(fault.mode==='held'){
     response.flushHeaders();fault.arrived();
     void fault.gate.then(()=>{if(!response.destroyed)Reflect.apply(end,response,[body,...rest]);});
     return this;
    }
    // Preserve the real error's Content-Length while corrupting only its JSON.
    const malformed=Buffer.alloc(Buffer.byteLength(body),'!');fault.arrived();
    return Reflect.apply(end,this,[malformed,...rest]);
   };
  });
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+app.server.address().port;
  page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(15000);
  // A narrowly scoped test seam lets the session-boundary cases isolate the
  // actual asset response from the app's independent /api/state poll. Existing
  // state reads finish before a controlled server-clock change; new ones wait
  // for their ordinary abort signal. Asset reads always use actual HTTP.
  await page.addInitScript(()=>{
   const fetch=window.fetch.bind(window),probe={paused:false,active:0};window.sourceStatePollProbe=probe;
   window.fetch=async(input,options)=>{
    const path=new URL(input instanceof Request?input.url:String(input),location.href).pathname;
    if(path!=='/api/state')return fetch(input,options);
    if(probe.paused)return new Promise((_,reject)=>{
     const signal=options?.signal??(input instanceof Request?input.signal:null);
     const abort=()=>reject(new DOMException('Probe state poll aborted','AbortError'));
     if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
    });
    probe.active++;
    try{const response=await fetch(input,options);await response.clone().arrayBuffer();return response;}finally{probe.active--;}
   };
  });
  page.on('pageerror',error=>receipt.errors.push(error.message));page.on('download',download=>receipt.downloads.push(download.suggestedFilename()));
  page.on('console',message=>{if(message.type()!=='error')return;const text=message.text(),expected=expectedLoss==='session'?/400 \(Bad Request\)/.test(text):['rights','json-held','json-malformed'].includes(expectedLoss)?/403 \(Forbidden\)/.test(text):['asset-session','asset-local'].includes(expectedLoss)?/410 \(Gone\)/.test(text):false;receipt.consoleErrors.push({text,expected});});
  page.on('response',response=>{if(response.status()<400)return;const phase=expectedLoss;responseTasks.push((async()=>{let code=null;try{code=await responseCode(response);}catch(error){receipt.errors.push(error.message);}const path=new URL(response.url()).pathname;receipt.httpErrors.push({path,status:response.status(),code,expected:phase==='session'&&response.status()===400&&code==='session-expired-or-absent'||phase==='rights'&&response.status()===403&&(code===null||code==='access-revoked')||['json-held','json-malformed'].includes(phase)&&path==='/api/spatial-asset-status'&&response.status()===403&&code===null||phase==='asset-session'&&response.status()===410&&code==='asset-session-unavailable'||phase==='asset-local'&&response.status()===410&&code==='asset-handle-unavailable'});})());});
  await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
  await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.waitForFunction(()=>document.querySelectorAll('#source-choices button').length===3);
  return origin;
 };
 const hold=async pathname=>{let used=false,seen,release;const arrived=new Promise(r=>seen=r),gate=new Promise(r=>release=r);releases.push(release);
  await page.route('**/api/*',async route=>{if(used||new URL(route.request().url()).pathname!==pathname)return route.fallback();used=true;const response=await route.fetch();check(response.ok(),'HELD_SOURCE_READ_REFUSED');seen();await gate;await route.fulfill({response}).catch(()=>{});});return {seen:()=>bounded(arrived),release};
 };
 const selected=entry=>page.locator('#source-choices button[data-source-ordinal="'+(fixture.sources.indexOf(entry)+1)+'"]');
 const show=async entry=>{await selected(entry).click();await page.locator('#source-metadata').filter({hasText:entry.sourceRef}).waitFor();};
 const text=async entry=>{await page.locator('#source-inspect-text').click();await page.locator('#source-status').filter({hasText:'matches the retained byte digest'}).waitFor();check(await page.locator('#source-text').textContent()===entry.data.toString('utf8'),'ORIGINAL_TEXT_CHANGED');};
 const cleared=async message=>{
  check(await page.locator('#source-metadata').textContent()===''&&await page.locator('#source-text').textContent()===''&&await page.locator('#source-choices button').count()===0&&await page.locator('#rows button').count()===0,message);
  check(await page.locator('#status').textContent()==='Access unavailable; load an authorized view to continue.','ACCESS_LOSS_RETAINED_VIEW_STATUS');
  check(await page.locator('#time-coverage').textContent()==='No source times are exposed without an available view.','ACCESS_LOSS_RETAINED_TIME_COUNTS');
  await page.locator('#compare').click();
  check(await page.locator('#status').textContent()==='Access unavailable; load an authorized view to continue.','LATE_STATUS_REPLACED_ACCESS_LOSS');
 };

 const close=async()=>{await bounded(Promise.all(responseTasks));await page.close();await new Promise(r=>app.server.close(r));app=null;};
 const fault403=mode=>{let arrived,release;const seen=new Promise(r=>arrived=r),gate=new Promise(r=>release=r);const fault={mode,used:false,released:false,arrived,gate,seen:()=>bounded(seen),release(){fault.released=true;release();}};json403Fault=fault;releases.push(()=>fault.release());return fault;};
 const holdAuthorization=(skip=0)=>{let arrived,release;const seen=new Promise(r=>arrived=r),gate=new Promise(r=>release=r);const hold={used:false,skip,arrived,gate,seen:()=>bounded(seen),release};authorizationHold=hold;releases.push(release);return hold;};
 const pauseStatePolls=async()=>{await page.evaluate(()=>{window.sourceStatePollProbe.paused=true;});await page.waitForFunction(()=>window.sourceStatePollProbe.active===0);};
 const [first,second,raster]=fixture.sources;
 await start();await selected(first).focus();await page.keyboard.press('Enter');await page.locator('#source-metadata').filter({hasText:first.sourceRef}).waitFor();await text(first);
 const metadata=await page.locator('#source-metadata').textContent();for(const clock of Object.values(fixture.clocks))check(metadata.includes(clock),'SOURCE_CLOCK_CHANGED');
 check(await page.locator('#source-text script,#source-text img').count()===0,'SOURCE_TEXT_CREATED_ELEMENTS');check(await page.evaluate(()=>window.assetInjected)===undefined,'HOSTILE_SOURCE_TEXT_EXECUTED');
 check(await page.locator('#retained-source-panel a[download]').count()===0,'UNQUALIFIED_EXPORT_CONTROL');check(receipt.downloads.length===0,'UNQUALIFIED_DOWNLOAD');
 const record=page.locator('#rows button').first();if(await record.count()){await record.click();check((await page.locator('#source-metadata').textContent()).includes(first.sourceRef),'SAME_VIEW_SELECTION_CLEARED_SOURCE');}
 receipt.checks.push({actualRetainedPointSource:'pass',exactOriginalTextAndClocks:'pass',byteDigest:'pass',keyboardSelection:'pass',inertHostileText:'pass',sameViewSelection:'pass',noExportControl:'pass'});
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 await selected(first).focus();await page.keyboard.press('Enter');await page.locator('#source-metadata').filter({hasText:first.sourceRef}).waitFor();
 await page.locator('#source-inspect-text').focus();await page.keyboard.press('Enter');await page.locator('#source-status').filter({hasText:'matches the retained byte digest'}).waitFor();
 const narrow=await page.evaluate(()=>{const source=document.getElementById('source-text');return {viewport:[innerWidth,innerHeight],forcedColors:matchMedia('(forced-colors: active)').matches,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,pageWidth:document.documentElement.scrollWidth,sourceClientWidth:source.clientWidth,sourceScrollWidth:source.scrollWidth,sourceClientHeight:source.clientHeight,sourceScrollHeight:source.scrollHeight,inert:source.querySelectorAll('script,img,iframe').length===0&&window.assetInjected===undefined};});
 receipt.narrowSourceObservation={...narrow,keyboardTextScroll:'not-run',scope:'CPU Chromium emulation only; no named assistive technology or physical hardware acceptance.'};
 check(narrow.forcedColors&&narrow.reducedMotion&&narrow.inert&&narrow.pageWidth<=390&&narrow.sourceScrollWidth<=narrow.sourceClientWidth&&narrow.sourceScrollHeight>narrow.sourceClientHeight,'NARROW_SOURCE_LAYOUT_OR_INERTNESS');
 await page.locator('#source-text').focus();await page.keyboard.press('PageDown');await page.waitForFunction(()=>document.getElementById('source-text').scrollTop>0);
 receipt.narrowSourceObservation={...narrow,keyboardTextScroll:'pass',scope:'CPU Chromium emulation only; no named assistive technology or physical hardware acceptance.'};
 receipt.narrowScreenshot=out+'/retained-source-forced-colors-390.png';await page.locator('#retained-source-panel').screenshot({path:receipt.narrowScreenshot});
 await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});await page.setViewportSize({width:1440,height:1100});
 const lateBytes=await hold('/api/spatial-asset-bytes');await page.locator('#source-inspect-text').click();await lateBytes.seen();await show(second);lateBytes.release();await text(second);
 check(!(await page.locator('#source-text').textContent()).includes('Original first'),'LATE_BYTES_REPLACED_SELECTION');
 const lateDescriptor=await hold('/api/spatial-asset');await selected(first).click();await lateDescriptor.seen();
 const next=new Date(Date.parse(fixture.cutoff)+1).toISOString();await page.locator('#cutoff').fill(next);lateDescriptor.release();
 check(await page.locator('#source-metadata').textContent()===''&&await page.locator('#source-text').textContent()==='','CUTOFF_INTENT_RETAINED_SOURCE');
 await page.locator('#refresh').click();await page.locator('#committed-cutoff').filter({hasText:next}).waitFor();await page.waitForFunction(()=>document.querySelectorAll('#source-choices button').length===3);
 await show(raster);check(await page.locator('#source-inspect-text').isHidden(),'RASTER_DECODER_CONTROL_EXPOSED');check((await page.locator('#source-metadata').textContent()).includes('Original level 0'),'RASTER_RESOLUTION_ABSENT');
 check(await page.locator('#retained-source-panel img,#retained-source-panel canvas').count()===0,'RASTER_PREVIEW_FABRICATED');
 await show(first);await text(first);receipt.screenshot=out+'/retained-source.png';await page.locator('#retained-source-panel').screenshot({path:receipt.screenshot});
 check((await fixture.ledger.list()).length===fixture.before,'INSPECTION_APPENDED_NATIVE_RECORDS');
 receipt.checks.push({lateBytesSuppressed:'pass',cutoffIntentClearsMetadata:'pass',lateDescriptorSuppressed:'pass',rasterMetadataOnly:'pass',noNewAdmissions:'pass'});
 const lateStatus=await hold('/api/spatial-asset-status');await lateStatus.seen();expectedLoss='session';app.resetSession();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();lateStatus.release();
 await cleared('SESSION_LOSS_REPOPULATED_SOURCE');
 await close();
 // Actual authorization completes under a live session, then the controlled
 // BFF wall clock crosses its expiry before the transport's final fence.
 // Isolating state polls ensures only this real asset-specific 410 can clear
 // the protected app. No response code/body is fabricated for these checks.
 for(const kind of ['descriptor','status','bytes']){
  await start();await show(first);await text(first);await pauseStatePolls();
  check(await page.locator('#rows button').count()>0,'SESSION_CASE_HAS_NO_PROTECTED_ROWS');
  const path=kind==='descriptor'?'/api/spatial-asset':kind==='status'?'/api/spatial-asset-status':'/api/spatial-asset-bytes';
  // The first text read warmed the bounded cache; its second authorization is
  // the final one after copying response bytes. Descriptor/status have one.
  const held=holdAuthorization(kind==='bytes'?1:0),denial=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.status()===410);
  if(kind==='descriptor')await selected(second).click();else if(kind==='bytes')await page.locator('#source-inspect-text').click();
  await held.seen();expectedLoss='asset-session';serverClockOffset=900001;held.release();
  check(await responseCode(await denial)==='asset-session-unavailable','SESSION_FAILURE_CLASSIFICATION');
  await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();await cleared('ASSET_SESSION_410_RETAINED_PROTECTED_'+kind);
  receipt.checks.push({assetSessionExpiryAtFinalFence:kind,allProtectedViewsRemoved:'pass',statusAndTimeCountsCleared:'pass',lateLocalStatusSuppressed:'pass',scope:'Actual asset HTTP and native authorization; controlled BFF clock and paused independent state polling.'});
  await close();
 }
 await start();await show(first);await text(first);await pauseStatePolls();expectedLoss='asset-local';
 const localDenial=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/spatial-asset-status'&&r.status()===410);
 serverClockOffset=60001;check(await responseCode(await localDenial)==='asset-handle-unavailable','HANDLE_FAILURE_CLASSIFICATION');
 await page.waitForFunction(()=>document.getElementById('source-metadata').textContent==='');
 check(await page.locator('#source-text').textContent()===''&&await page.locator('#rows button').count()>0&&!(await page.locator('#mode').textContent()).includes('ACCESS UNAVAILABLE'),'LOCAL_HANDLE_FAILURE_CLEARED_GLOBAL_VIEW');
 receipt.checks.push({expiredHandle410RemovesOnlySource:'pass'});await close();
 await start();await show(first);await text(first);await pauseStatePolls();
 const revokedBytes=await hold('/api/spatial-asset-bytes');await page.locator('#source-inspect-text').click();await revokedBytes.seen();expectedLoss='rights';await fixture.revokeSource(first);
 // While bytes are owned, the panel intentionally skips periodic status.
 // Release the previously lawful bytes so the mandatory post-hash check can
 // observe the new source-only revocation before any text is committed.
 const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/spatial-asset-status'&&r.status()===403);
 revokedBytes.release();await denied;await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 await cleared('REVOKED_SOURCE_REAPPEARED');
 const retained=await fixture.ledger.read(first.sourceRef);check(retained.bytes.equals(first.data),'REVOCATION_ERASED_ORIGINAL');check((await fixture.ledger.list()).length===fixture.before+1,'UNEXPECTED_NATIVE_WRITE');
 receipt.checks.push({sessionLossClearsAndFencesLateStatus:'pass',postHashSourceRevocationClearsAllProtectedViews:'pass',previouslyLawfulBytesNeverCommitAfterRevocation:'pass',lawfulOriginalRetained:'pass'});
 await close();
 await start();await show(second);await text(second);await pauseStatePolls();
 const held403=fault403('held');expectedLoss='json-held';await fixture.revokeSource(second);await held403.seen();
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();await cleared('HELD_JSON_403_BODY_DELAYED_ACCESS_REMOVAL');
 check(!held403.released,'403_BODY_RELEASED_BEFORE_CLEAR_ASSERTION');held403.release();
 receipt.checks.push({actualSource403HeadersClearBeforeHeldJSONBody:'pass'});
 await close();
 await start();await show(raster);await pauseStatePolls();
 const malformed403=fault403('malformed');expectedLoss='json-malformed';await fixture.revokeSource(raster);await malformed403.seen();
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();await cleared('MALFORMED_JSON_403_BYPASSED_ACCESS_REMOVAL');malformed403.release();
 for(const source of fixture.sources)check((await fixture.ledger.read(source.sourceRef)).bytes.equals(source.data),'REVOCATION_ERASED_SOURCE');
 check((await fixture.ledger.list()).length===fixture.before+3,'UNEXPECTED_NATIVE_WRITE_AFTER_JSON_FAULTS');
 receipt.checks.push({actualSource403ClearsDespiteMalformedJSON:'pass',allThreeLawfulOriginalsRetained:'pass'});
 await Promise.all(responseTasks);check(receipt.errors.length===0&&!receipt.consoleErrors.some(e=>!e.expected)&&!receipt.httpErrors.some(e=>!e.expected)&&receipt.externalRequests.length===0&&receipt.downloads.length===0,'BROWSER_BOUNDARY_FAILURE');receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.message;if(page)await page.screenshot({path:out+'/failed-retained-source.png',fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{for(const release of releases)release();childProcess.spawn=originalSpawn;syncBuiltinESMExports();await browser?.close();if(app?.server.listening)await new Promise(r=>app.server.close(r));await fixture?.close();await writeFile(out+'/retained-source-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
