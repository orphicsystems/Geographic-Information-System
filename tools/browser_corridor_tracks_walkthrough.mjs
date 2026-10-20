/** Production corridor tracks over actual normalization/Ledger/NCP. CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {corridorTracks} from '../contracts/map-workbench/corridor-tracks.ts';
import {corridorTrackFixture} from './corridor_track_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/corridor-tracks/browser';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-corridor-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.corridor-tracks-browser-check.v1',status:'running',
 scope:'53 authored CBSA-shaped reports through original normalization, Ledger and NCP; CPU Chromium and production browser/BFF. No genuine source rights, physical event/clearance, production or named AT acceptance.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[]};
let app,browser,page;const releases=[],calls=[],spawn=childProcess.spawn;
childProcess.spawn=function(...args){const child=Reflect.apply(spawn,this,args);if(args[1]?.includes('wls.pipeline_worker')){
 const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
}return child;};syncBuiltinESMExports();
const bounded=async p=>{let timer;try{return await Promise.race([p,new Promise((_,j)=>timer=setTimeout(()=>j(Error('HELD_RESPONSE_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}};
try{
 receipt.phase='fixture';const f=await corridorTrackFixture(ledger,{extraReports:50});
 const value=await f.reader.analysisContext({product:'corridor',projectionRef:f.scope.projectionRef,cutoff:f.cutoff});
 const events=corridorTracks(value.payload),ids=events.map(t=>t.original.id),selected=ids[0];
 if(events.length!==53||events.some(t=>t.classification!=='listed-possible')||value.payload.applicableRefs.length)throw Error('ORIGINAL_FIXTURE_CLASSIFICATION');
 const before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 app=createMapServer(f.reader,{initialCutoff:f.cutoff,storageRoot:root+'/map'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(25000);
 await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 const hold=async()=>{
  let used=false,seen,release;const arrived=new Promise(r=>seen=r),gate=new Promise(r=>release=r);releases.push(release);
  await page.route('**/api/analysis',async route=>{
   if(used)return route.fallback();used=true;const response=await route.fetch();
   if(!response.ok())throw Error('HELD_ANALYSIS_REFUSED');seen();await gate;await route.fulfill({response}).catch(()=>{});
  });return{seen:()=>bounded(arrived),release};
 };
 receipt.phase='initial-load';await page.goto(origin+'/#bootstrap='+app.bootstrap);
 const panel=page.locator('#product-charts'),state=panel.getByRole('status'),tracks=panel.locator('tr[data-corridor-ref]');
 await state.filter({hasText:'Retained corridor analysis'}).waitFor();
 const displayed=()=>tracks.evaluateAll(nodes=>nodes.map(n=>n.dataset.corridorRef));
 if(JSON.stringify(await displayed())!==JSON.stringify(ids.slice(0,24)))throw Error('EVENT_ORDER_OR_WINDOW');
 const exact=()=>panel.locator('button[data-analysis-ref="'+selected+'"]');
 await exact().focus();await page.keyboard.press('Enter');
 await panel.locator('button[data-analysis-ref="'+selected+'"][aria-pressed="true"]').waitFor();
 if(await exact().getAttribute('aria-pressed')!=='true')throw Error('EXACT_SELECTION_NOT_LINKED');
 const support=await page.locator('#support').textContent();
 if(!support.includes('Gordie Howe International Bridge')||!support.includes('Not Available'))throw Error('EXACT_ORIGINAL_SUPPORT');
 await tracks.first().getByText('Original clocks and reported values',{exact:true}).click();
 const original=await tracks.first().textContent();
 for(const label of ['Event time: 2026-10-18T18:30:00-04:00','Publisher publication: 2026-10-18T23:55:00Z',
  'Received at: 2026-10-19T00:05:00Z','Available at: 2026-10-19T00:05:00Z',
  'Effective end: Unknown (not recorded)','Original end kind: unknown','Original possible match'])
  if(!original.includes(label))throw Error('ORIGINAL_CLOCK_OR_CLASSIFICATION:'+label);
 await tracks.nth(1).getByText('Original clocks and reported values',{exact:true}).click();
 if(!(await tracks.nth(1).textContent()).includes('Original commercial wait: No Delay'))throw Error('REPORTED_WAIT_REINTERPRETED');
 const next=panel.getByRole('button',{name:'Next corridor records',exact:true});
 await next.focus();await page.keyboard.press('Enter');
 await state.filter({hasText:'Corridor records 25–48 of 53'}).waitFor();
 await state.filter({hasText:'outside this window; selection is retained'}).waitFor();
 if(await page.locator('#support').textContent()!==support||await tracks.count()!==24)throw Error('PAGING_REPLACED_SELECTION');
 await panel.getByRole('button',{name:'Reveal selected corridor record',exact:true}).click();
 const order=panel.getByLabel('Order corridor records by',{exact:true});
 await order.selectOption('availableAt');
 const available=corridorTracks(value.payload,'availableAt').map(t=>t.original.id);
 if(JSON.stringify(await displayed())!==JSON.stringify(available.slice(0,24))||available[0]===selected)throw Error('CLOCK_ORDER_FALLBACK');
 if(await page.locator('#support').textContent()!==support)throw Error('ORDER_REPLACED_SELECTION');
 await panel.getByRole('button',{name:'Reveal selected corridor record',exact:true}).click();
 if(await tracks.count()!==5||await exact().getAttribute('aria-pressed')!=='true')throw Error('REVEAL_EXACT_WINDOW');
 await order.selectOption('effectiveFrom');if((await displayed())[0]!==selected)throw Error('EFFECTIVE_START_ORDER');
 await order.selectOption('eventAt');
 await page.locator('#search').fill('No Delay');
 if(JSON.stringify(await displayed())!==JSON.stringify(ids.slice(0,24)))throw Error('LOCAL_FILTER_CHANGED_ANALYSIS');
 await page.locator('#search').fill('');
 receipt.checks.push({eventAvailabilityEffectiveClocksSeparate:'pass',originalUnknownEndAndPossibleMatch:'pass',reportedNoDelayPreserved:'pass',
  keyboardExactSelectionAndSourceSupport:'pass',bounded24RecordWindows:'pass',orderPageAndFilterPreserveSelection:'pass'});
 receipt.phase='save-restore';await page.locator('#save').click();await page.locator('#status').filter({hasText:'Saved pinned investigation'}).waitFor();
 const saved=await readFile(root+'/map/saved-view.json');
 await panel.locator('[data-analysis-ref]').nth(1).click();
 await page.locator('#restore').click();await state.filter({hasText:'Retained corridor analysis'}).waitFor();
 await panel.locator('button[data-analysis-ref="'+selected+'"][aria-pressed="true"]').waitFor();
 if(await exact().getAttribute('aria-pressed')!=='true'||await page.locator('#cutoff').inputValue()!==f.cutoff)throw Error('RESTORED_TRACK_IDENTITY');
 if(!(await readFile(root+'/map/saved-view.json')).equals(saved))throw Error('RESTORE_MUTATED_SAVED_BYTES');
 await tracks.first().getByText('Original clocks and reported values',{exact:true}).click();
 await panel.screenshot({path:out+'/corridor-tracks.png'});
 receipt.checks.push({savedCutoffAndExactRecordRestore:'pass',savedBytesUnchanged:'pass'});
 receipt.phase='mobile';await page.setViewportSize({width:390,height:844});await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 const columns=panel.getByRole('region',{name:'Scrollable corridor columns',exact:true});
 await columns.focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('.corridor-table-scroll').scrollLeft>0);
 await columns.evaluate(n=>{n.scrollLeft=0;});await panel.screenshot({path:out+'/corridor-tracks-forced-colors-390.png'});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('CORRIDOR_GLOBAL_OVERFLOW');
 await page.setViewportSize({width:1440,height:1100});await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});
 receipt.checks.push({keyboardScrollableColumns:'pass',forcedColorsMobileContained:'pass'});
 receipt.phase='stale-reply';const old=await hold();await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).click();await old.seen();
 const nextCutoff=new Date(Date.parse(f.cutoff)+1).toISOString();await page.locator('#cutoff').fill(nextCutoff);
 if(await tracks.count()||await page.locator('#analysis').textContent()!=='')throw Error('CUTOFF_INTENT_RETAINED_TRACKS');
 await page.locator('#refresh').click();await state.filter({hasText:'Retained corridor analysis'}).waitFor();old.release();
 if(!(await panel.textContent()).includes('View cutoff: '+nextCutoff))throw Error('LATE_SCOPE_RESTORED_TRACKS');
 receipt.phase='revocation';const revoked=await hold();await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).click();await revoked.seen();
 await f.revoke();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();revoked.release();
 if(await tracks.count()||await page.locator('#analysis').textContent()!==''||await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).isEnabled())throw Error('REVOKED_TRACKS_RESTORED');
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('READ_EXECUTED_OR_ADMITTED');
 receipt.checks.push({cutoffIntentClearsImmediately:'pass',lateScopeAndRevokedRepliesFenced:'pass',noAnalysisOrAdmissionDuringReads:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_ERRORS_OR_EXTERNAL_REQUESTS');
 receipt.screenshots=[];for(const name of ['corridor-tracks.png','corridor-tracks-forced-colors-390.png']){
  const path=out+'/'+name;receipt.screenshots.push({path,sha256:createHash('sha256').update(await readFile(path)).digest('hex')});
 }receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;
 if(page){receipt.visibleStatus=await page.locator('#status').textContent().catch(()=>null);await page.screenshot({path:out+'/failed-corridor.png',fullPage:true}).catch(()=>{});}
}finally{
 for(const release of releases)release();await browser?.close();
 if(app?.server.listening){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
 await ledger.close();await rm(root,{recursive:true,force:true});childProcess.spawn=spawn;syncBuiltinESMExports();
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
