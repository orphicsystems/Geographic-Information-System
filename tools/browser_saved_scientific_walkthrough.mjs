/** Actual private save/restart/restore through the production browser panel. CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {scientificInspectionFixture} from './scientific_inspection_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/saved-scientific';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-saved-science-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.saved-scientific-browser-check.v1',status:'running',
 scope:'Authored retained numerical records and source permissions; CPU Chromium; no physical, production or named accessibility acceptance.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[],refusedResponses:[]};
const calls=[],spawn=childProcess.spawn;let app,browser,page,release;
const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('HELD_RESPONSE_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}};
childProcess.spawn=function(...args){const child=Reflect.apply(spawn,this,args);if(args[1]?.includes('wls.pipeline_worker')){const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};}return child;};syncBuiltinESMExports();
try{
 const {reader,scope,entries,revoke}=await scientificInspectionFixture(ledger);
 const before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 async function launch(){
  app=createMapServer(reader,{initialCutoff:scope.cutoff,storageRoot:root+'/map',enableNarratives:true});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+app.server.address().port;
  page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(25000);
  await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
  page.on('pageerror',e=>receipt.errors.push(e.message));page.on('response',async r=>{if(r.status()>=400){const path=new URL(r.url()).pathname;receipt.refusedResponses.push({path,status:r.status(),code:await r.json().then(v=>v.code).catch(()=>null)});}});await page.goto(origin+'/#bootstrap='+app.bootstrap);
  await page.locator('#scientific-status').filter({hasText:'8 owner-linked numerical results'}).waitFor();
 }
 receipt.phase='initial-load';await launch();
 const select=async name=>{await page.locator('#scientific-list button[data-occurrence-ref="'+entries[name].id+'"]').focus();await page.keyboard.press('Enter');await page.locator('#scientific-status').filter({hasText:'numerical receipt '+(name==='unknown'?'refused':name)}).waitFor();};
 const save=async()=>{await page.locator('#save').focus();await page.keyboard.press('Enter');await page.locator('#status').filter({hasText:'Saved pinned investigation'}).waitFor();};
 const restore=async()=>{await page.locator('#restore').focus();await page.keyboard.press('Enter');await page.locator('#scientific-status').filter({hasText:'numerical receipt accepted'}).waitFor();};
 receipt.phase='initial-selection';await select('accepted');
 // A transport fixture delivers the same stale-state refusal covered by the
 // BFF race test, after an actual successful current-permission request.
 let staleSeen;const staleResponse=new Promise(r=>staleSeen=r);let staleUsed=false;
 await page.route('**/api/state',async route=>{
  if(staleUsed)return route.fallback();staleUsed=true;
  const response=await route.fetch();if(!response.ok())return route.fulfill({response});
  await route.fulfill({status:400,contentType:'application/json',body:jsonWire({schema:'wls.map-error.v1',status:'refused',code:'stale-retained-view',retryable:false})});staleSeen();
 });
 await bounded(staleResponse);await page.waitForTimeout(100);
 if(!(await page.locator('#scientific-detail').textContent()).includes(entries.accepted.id))throw Error('OBSOLETE_STATE_CLEARED_NEW_DETAIL');
 receipt.checks.push({authoredStaleStateTransportRefusalIgnored:'pass'});
 receipt.phase='save';await save();
 const original=await readFile(root+'/map/saved-view.json'),saved=JSON.parse(original);
 if(saved.schema!=='wls.map-saved-view.v6'||saved.graph!==null||saved.scientific.entry.occurrenceRef!==entries.accepted.id||'output'in saved.scientific.entry)throw Error('SAVED_ORIGINAL_IDENTITY');
 let arrive;const arrived=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);let used=false;
 await page.route('**/api/scientific-result?*',async route=>{if(used)return route.fallback();used=true;const response=await route.fetch();arrive();await gate;await route.fulfill({response}).catch(()=>{});});
 await page.locator('#scientific-list button[data-occurrence-ref="'+entries.held.id+'"]').click();await bounded(arrived);
 await page.locator('#save').click();await page.locator('#status').filter({hasText:'still pending or unavailable'}).waitFor();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('PENDING_SELECTION_OVERWROTE_FILE');release();
 await page.locator('#scientific-status').filter({hasText:'numerical receipt held'}).waitFor();receipt.phase='same-session-restore';await restore();
 if(!(await page.locator('#scientific-detail').textContent()).includes(entries.accepted.id))throw Error('RESTORE_SELECTED_WRONG_RECEIPT');
 receipt.checks.push({keyboardSaveRestore:'pass',pendingSelectionRefused:'pass',exactOriginalReceipt:'pass'});
 await page.close();await new Promise(r=>app.server.close(r));app=null;
 receipt.phase='fresh-session';await launch();await restore();
 await page.getByText('Original and reconciled numerical state',{exact:true}).click();
 const shown=await page.locator('#scientific-detail').textContent();if(!shown.includes('[[2,-2],[-2,2]]')||!shown.includes('[60.5,39.5]'))throw Error('RESTART_NUMERICAL_DISCLOSURE');
 await page.locator('#scientific-detail').scrollIntoViewIfNeeded();
 const screenshot=out+'/browser-restored-scientific.png';await page.screenshot({path:screenshot,fullPage:true});receipt.screenshot=screenshot;receipt.screenshotSha256=createHash('sha256').update(await readFile(screenshot)).digest('hex');
 receipt.checks.push({freshBffAndBrowserSession:'pass',originalNumericalDisclosure:'pass'});
 receipt.phase='revocation';await revoke();await page.locator('#restore').click();await page.locator('#scientific-detail').filter({hasText:entries.accepted.id}).waitFor({state:'hidden'});
 await page.locator('#status').filter({hasText:/[Aa]ccess/}).waitFor();
 if(await page.locator('#scientific-detail').textContent()!=='')throw Error('REVOKED_RECEIPT_RETAINED');
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('RESTORE_MUTATED_BOOKMARK');
 await reader.query(new URLSearchParams({product:scope.product,cutoff:scope.cutoff,limit:'100'}));
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('RESTORE_EXECUTED_OR_ADMITTED');
 receipt.checks.push({independentScientificRevocation:'pass',savedBytesUnchanged:'pass',noReadTimeAnalysisOrAdmission:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_ERRORS_OR_EXTERNAL_REQUESTS');receipt.status='pass';
}catch(error){receipt.status='failed';receipt.error=error.message;receipt.visibleStatus=await page?.locator('#status').textContent().catch(()=>null);receipt.scientificStatus=await page?.locator('#scientific-status').textContent().catch(()=>null);process.exitCode=1;}
finally{release?.();await browser?.close();if(app)await new Promise(r=>app.server.close(r));childProcess.spawn=spawn;syncBuiltinESMExports();await ledger.close();await rm(root,{recursive:true,force:true});await writeFile(out+'/browser-saved-scientific.json',jsonWire(receipt)+'\n');console.log(jsonWire(receipt));}
