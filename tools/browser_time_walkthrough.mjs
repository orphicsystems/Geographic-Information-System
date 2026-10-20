/** Actual selected slider with exact-time navigation; CPU synthetic observation. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/time-continuation';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-time-browser-');
const fixture=JSON.parse(await readFile('fixtures/synthetic/investigations.json','utf8'));
const exact=['2026-10-18T13:10:00.123Z','2026-10-18T13:10:00.124Z'];
for(let i=0;i<2;i++){const row=fixture.projection.rows[i];row.availableAt=exact[i];row.assertion.availableAt=exact[i];row.assertion.clocks.usable.value=exact[i];}
// A valid source offset is deliberately outside the navigation widget's UTC-Z
// profile. Its actual unsupported count must disappear with the revoked view.
const offsetRow=fixture.projection.rows.find(r=>r.id==='fixture-row:weather');
if(!offsetRow)throw Error('CLOCK_VARIANT_FIXTURE_MISSING');
offsetRow.availableAt=offsetRow.availableAt.replace('Z','+00:00');offsetRow.assertion.availableAt=offsetRow.availableAt;offsetRow.assertion.clocks.usable.value=offsetRow.availableAt;
const base=fixtureReader(JSON.stringify(fixture));let release,started,aborted,denied=false;
const gate=new Promise(r=>release=r),start=new Promise(r=>started=r),abort=new Promise(r=>aborted=r);
const slow='2026-10-18T14:20:00.123Z';
const reader={...base,query:async(params,signal)=>{if(params.get('cutoff')===slow){signal.addEventListener('abort',aborted,{once:true});started();await gate;return base.query(params);}return base.query(params,signal);},authorizeDelivery:async()=>{if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});}};
const app=createMapServer(reader,{storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.server.address().port;
const receipt={schema:'wls.availability-navigation-browser-check.v1',status:'running',scope:'Synthetic fixture clock variants, CPU Chromium and actual slider 1.8.7; no genuine source, physical GPU or named assistive-technology acceptance.',checks:[],externalRequests:[],errors:[],sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision};
let browser,page;const releases=[];
const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('HELD_RESPONSE_TIMEOUT')),12000))]);}finally{clearTimeout(timer);}};
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(15000);
 await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 const loads=[],intents=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path==='/api/projection')loads.push(new URL(r.url()).searchParams.get('cutoff'));if(path==='/api/event')intents.push(r.postDataJSON());});
 const holdOnce=async(path,accept=()=>true)=>{
  let seen,release,used=false;const arrived=new Promise(r=>seen=r),gate=new Promise(r=>release=r);releases.push(release);
  await page.route('**'+path+'*',async route=>{if(used||!accept(route.request()))return route.fallback();used=true;const response=await route.fetch();seen();await gate;await route.fulfill({response}).catch(()=>{});});
  return {seen:()=>bounded(arrived),release};
 };
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records ·/}).waitFor();
 await page.getByRole('button',{name:'Previous',exact:true}).waitFor();
 if(!await page.locator('#time-coverage').textContent().then(t=>t.includes('1 source times cannot be navigated')))throw Error('UNSUPPORTED_CLOCK_COUNT_NOT_EXERCISED');
 const options=await page.locator('#available-times option').evaluateAll(nodes=>nodes.map(n=>n.value));
 if(!exact.every(t=>options.includes(t)))throw Error('SAME_HOUR_RECORD_LOST');
 const waitCommitted=cutoff=>page.locator('#committed-cutoff').filter({hasText:'Displayed availability cutoff: '+cutoff}).waitFor();
 const load=async cutoff=>{await page.locator('#cutoff').fill(cutoff);const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/projection'&&new URL(r.url()).searchParams.get('cutoff')===cutoff),page.getByRole('button',{name:'Load revision',exact:true}).click()]);if(!response.ok())throw Error('LOAD_REFUSED');await waitCommitted(cutoff);return response.json();};
 await page.locator('#available-times').selectOption(exact[0]);await waitCommitted(exact[0]);
 if(await page.locator('#rows tr').count()!==2)throw Error('AVAILABILITY_CUTOFF_LEAK');
 const end='2026-10-18T17:42:19.123Z';await load(end);
 // A cancelled queued load must never mutate the host cutoff.
 const selection=await holdOnce('/api/event',r=>r.postDataJSON()?.action==='select');
 await page.locator('#rows button').first().click();await selection.seen();
 const cancelled='2026-10-18T15:10:00.321Z';await page.locator('#cutoff').fill(cancelled);await page.getByRole('button',{name:'Load revision',exact:true}).click();
 await page.locator('#product').selectOption('materials');selection.release();await page.waitForTimeout(250);
 if(intents.some(e=>e.action==='set-cutoff'&&e.payload.cutoff===cancelled)||loads.includes(cancelled))throw Error('CANCELLED_QUEUED_INTENT_COMMITTED');
 await page.locator('#product').selectOption('corridor');
 // Synchronous intent invalidation protects input within the debounce window.
 const superseded='2026-10-18T15:00:00Z',manual=await holdOnce('/api/projection',r=>new URL(r.url()).searchParams.get('cutoff')===superseded);
 await page.locator('#cutoff').fill(superseded);await page.getByRole('button',{name:'Load revision',exact:true}).click();await manual.seen();
 await page.getByRole('button',{name:'Previous',exact:true}).click();manual.release();await waitCommitted('2026-10-18T16:42:19.123Z');
 await load(end);
 // Losing an already-committed response must recover its exact host view.
 const lost='2026-10-18T16:10:00.456Z',committed=await holdOnce('/api/projection',r=>new URL(r.url()).searchParams.get('cutoff')===lost);
 await page.locator('#cutoff').fill(lost);await page.getByRole('button',{name:'Load revision',exact:true}).click();await committed.seen();
 await page.locator('#product').selectOption('materials');committed.release();await waitCommitted(lost);
 if(await page.locator('#product').inputValue()!=='corridor')throw Error('HOST_SCOPE_NOT_RECOVERED');
 await load(end);receipt.checks.push({queuedCancellation:'pass',newerIntentDuringReanchor:'pass',lostCommittedResponseRecovery:'pass'});
 // Rapid real transport clicks must produce only the final request.
 const before=loads.length;
 await page.getByRole('button',{name:'Previous',exact:true}).evaluate(button=>{button.click();button.click();button.click();});
 await waitCommitted('2026-10-18T14:42:19.123Z');
 if(loads.length!==before+1)throw Error('RAPID_NAVIGATION_NOT_COALESCED');
 await page.getByRole('button',{name:'Next',exact:true}).focus();await page.keyboard.press('Enter');await waitCommitted('2026-10-18T15:42:19.123Z');
 // Explicit manual scope reanchors the control; restoring keeps the exact saved time.
 await load(end);
 const [save]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/saved-view'&&r.request().method()==='POST'),page.getByRole('button',{name:'Save investigation',exact:true}).click()]);
 if(!save.ok()||(await save.json()).state.cutoff!==end)throw Error('EXACT_SAVE_FAILED');
 await load('2026-10-18T16:00:00Z');
 await page.getByRole('button',{name:'Restore investigation',exact:true}).click();await waitCommitted(end);await page.locator('#status').filter({hasText:'Restored the pinned investigation.'}).waitFor();
 await page.getByRole('button',{name:'Previous',exact:true}).click();await waitCommitted('2026-10-18T16:42:19.123Z');
 if(!await page.locator('.ts-marker-label').textContent().then(t=>t.includes('16:42:19')))throw Error('SLIDER_RESTORE_NOT_SYNCHRONIZED');
 // Playback may visit at most this fixed 16-hour range and cannot wrap.
 await page.locator('.ts-speed-input').fill('5000');await page.locator('.ts-speed-input').dispatchEvent('change');
 await page.getByRole('button',{name:'Play',exact:true}).click();
 if(await page.locator('.ts-speed-input').inputValue()!=='5000')throw Error('SELECTED_PLAYBACK_SPEED_LOST');await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.locator('.ts-speed-input').fill('100');await page.locator('.ts-speed-input').dispatchEvent('change');
 if(await page.locator('.ts-speed-input').inputValue()!=='1000')throw Error('PLAYBACK_SPEED_NOT_BOUNDED');
 await page.getByRole('button',{name:'Play',exact:true}).click();await waitCommitted(end);
 await page.getByRole('button',{name:'Play',exact:true}).waitFor();
 receipt.checks.push({sameHourRecords:'pass',exactAvailabilitySelection:'pass',hourlyAnchor:'pass',rapidCoalescing:'pass',savedPrecisionAndRestore:'pass',playbackBound:'pass'});
 // A slow reader completing after client cancellation must not change the new view.
 await page.locator('#cutoff').fill(slow);await page.getByRole('button',{name:'Load revision',exact:true}).click();await bounded(start);
 if(!await page.locator('#committed-cutoff').textContent().then(t=>t.endsWith(end)))throw Error('REQUESTED_TIME_MISLABELED_AS_COMMITTED');
 const latest='2026-10-18T17:00:00.000Z';await load(latest);await bounded(abort);release();
 await page.getByRole('button',{name:'Previous',exact:true}).click();await waitCommitted('2026-10-18T16:00:00.000Z');
 receipt.checks.push({previousCommittedLabel:'pass',supersededGetCancelled:'pass',lateReaderCannotCommit:'pass',explicitZeroPrecision:'pass'});
 receipt.screenshot=out+'/availability-navigation.png';await page.screenshot({path:receipt.screenshot,fullPage:true});
 // A restore deliberately pauses new state polls. Hold an already-in-flight poll
 // before restore, then perform its real authorization after revocation. This
 // delivers current denial while the original restore response is still live,
 // rather than waiting for the restore's client timeout to resume polling.
 let pollArrived,releasePoll,pollHeld=false;
 const inFlightPoll=new Promise(r=>pollArrived=r),pollGate=new Promise(r=>releasePoll=r);releases.push(releasePoll);
 await page.route('**/api/state',async route=>{
  if(pollHeld)return route.fallback();pollHeld=true;pollArrived();await pollGate;
  const response=await route.fetch();
  if(response.status()!==403)throw Error('CURRENT_ACCESS_POLL_NOT_DENIED');
  await route.fulfill({response}).catch(()=>{});
 });
 await bounded(inFlightPoll);
 const restoring=await holdOnce('/api/saved-view/restore');
 await page.getByRole('button',{name:'Restore investigation',exact:true}).click();await restoring.seen();
 denied=true;releasePoll();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 if(await page.locator('#available-times').isEnabled()||await page.locator('#available-times option').count()!==1||await page.locator('#committed-cutoff').textContent()!=='No committed availability view.')throw Error('REVOKED_TIME_METADATA_RETAINED');
 if(await page.locator('.wls-availability-timeline').count())throw Error('REVOKED_TIMELINE_RETAINED');
 await page.evaluate(()=>{window.__wlsLateRows=0;new MutationObserver(changes=>{for(const change of changes)window.__wlsLateRows+=change.addedNodes.length;}).observe(document.querySelector('#rows'),{childList:true});});
 const lateResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/saved-view/restore');restoring.release();await lateResponse;await page.waitForTimeout(250);
 if(await page.evaluate(()=>window.__wlsLateRows)>0||await page.locator('#mode').textContent()!=='ACCESS UNAVAILABLE'||await page.locator('#rows tr').count())throw Error('STALE_RESTORE_AFTER_REVOCATION');
 if(await page.locator('#status').textContent()!=='Access unavailable; load an authorized view to continue.'||await page.locator('#time-coverage').textContent()!=='No source times are exposed without an available view.')throw Error('REVOKED_VIEW_STATUS_REAPPEARED');
 await page.locator('#compare').click();
 if(await page.locator('#status').textContent()!=='Access unavailable; load an authorized view to continue.')throw Error('LOCAL_CALLBACK_REPLACED_ACCESS_LOSS');
 receipt.accessLossScreenshot=out+'/access-loss-status.png';await page.screenshot({path:receipt.accessLossScreenshot,fullPage:true});
 receipt.checks.push({revocationClearsTimes:'pass',revocationRemovesSlider:'pass',lateRestoreAfterRevocation:'pass',statusAndCoverageCleared:'pass',unsupportedClockCountRemoved:'pass',lateStatusSuppressed:'pass'});
 // A new authorized projection can restore ordinary status; stale callbacks cannot.
 denied=false;await load(latest);
 if(!await page.locator('#status').textContent().then(t=>t.includes(' records · '+latest))||await page.locator('#rows tr').count()===0)throw Error('AUTHORIZED_VIEW_DID_NOT_RESTORE_STATUS');
 if(await page.locator('.wls-availability-timeline').count()!==1)throw Error('AUTHORIZED_VIEW_DID_NOT_RESTORE_TIME_CONTROL');
 await page.getByRole('button',{name:'Previous',exact:true}).click();await waitCommitted('2026-10-18T16:00:00.000Z');
 if(await page.locator('.wls-availability-timeline').count()!==1)throw Error('DUPLICATE_RESTORED_TIME_CONTROL');
 receipt.checks.push({freshAuthorizedProjectionRestoresStatus:'pass',timeControlRestored:'pass',restoredControlNavigation:'pass',oneRestoredControl:'pass'});
 if(receipt.externalRequests.length||receipt.errors.length)throw Error('BROWSER_BOUNDARY_FAILURE');receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.message;receipt.visibleStatus=await page?.locator('#status').textContent().catch(()=>null);await page?.screenshot({path:out+'/failed-time-browser.png',fullPage:true}).catch(()=>{});throw error;}
finally{release();for(const release of releases)release();await browser?.close();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});await writeFile(out+'/time-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
