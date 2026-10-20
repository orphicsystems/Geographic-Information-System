/** Actual private graph save/restart/restore through the browser. CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {verifySavedGraph} from '../contracts/map-workbench/saved-graph.ts';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {domainGraphFixture} from './domain_graph_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/review-time/browser';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-review-time-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.review-time-browser-check.v1',status:'running',
 scope:'Actual Ledger and typed graph reads over authored source/permission fixtures; CPU Chromium. No genuine source, physical relationship, production or named accessibility acceptance.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[],refusedResponses:[]};
const calls=[],spawn=childProcess.spawn;let app,browser,page,release,sessionToken;
const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('HELD_RESPONSE_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}};
childProcess.spawn=function(...args){const child=Reflect.apply(spawn,this,args);if(args[1]?.includes('wls.pipeline_worker')){const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};}return child;};syncBuiltinESMExports();
try{
 const f=await domainGraphFixture(ledger),before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 const originalSource=(await ledger.read(f.sourceRef)).bytes.toString('utf8');
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const panel=()=>page.locator('#domain-graph'),inspector=()=>panel().getByRole('region',{name:'Original graph record'});
 const controls=()=>panel().getByRole('region',{name:'Pinned reviewer testimony'}),input=()=>controls().getByRole('textbox',{name:'Review testimony effective at'});
 const reviewTime='2026-10-19T08:00:00.125-04:00';
 const apply=async time=>{await input().fill(time);await controls().getByRole('button',{name:'Apply review time',exact:true}).focus();await page.keyboard.press('Enter');};
 const save=async()=>{const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/saved-view'&&r.request().method()==='POST');await page.locator('#save').click();if((await pending).status()!==200)throw Error('SAVE_RESPONSE_REFUSED');await page.locator('#status').filter({hasText:'Saved pinned investigation'}).waitFor();};
 const head=async(index,status)=>{
  const button=controls().locator('button[data-review-ref="'+f.reviewRefs[index]+'"]');await button.waitFor();
  if(await controls().locator('button[data-review-ref="'+f.reviewRefs[1-index]+'"]').count())throw Error('WRONG_REVIEW_HEAD');
  if(!(await controls().textContent()).includes('One original '+status+' review'))throw Error('REVIEW_STATE_MISSING');
 };
 const exactReview=async index=>{
  await controls().locator('button[data-review-ref="'+f.reviewRefs[index]+'"]').focus();await page.keyboard.press('Enter');
  await inspector().getByRole('heading',{name:'Original record: '+f.reviewRefs[index],exact:true}).waitFor();
  if(await inspector().locator('pre').textContent()!==(await ledger.read(f.reviewRefs[index])).bytes.toString('utf8'))throw Error('ORIGINAL_REVIEW_CHANGED');
 };
 async function launch(){
  app=createMapServer(f.reader,{initialCutoff:f.cutoff,storageRoot:root+'/map',enableNarratives:true});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+app.server.address().port;
  page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(25000);
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/domain-graph')sessionToken=r.headers()['x-wls-session'];});
  await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
  page.on('pageerror',e=>receipt.errors.push(e.message));page.on('response',async r=>{if(r.status()>=400)receipt.refusedResponses.push({path:new URL(r.url()).pathname,status:r.status(),code:await r.json().then(v=>v.code).catch(()=>null)});});
  await page.goto(origin+'/#bootstrap='+app.bootstrap);
  await page.waitForFunction(c=>document.getElementById('cutoff').value===c,f.cutoff);
  await page.locator('#product').selectOption('materials');await page.locator('#refresh').click();
  await panel().getByRole('status').filter({hasText:'Retained materials graph'}).waitFor();
 }
 const exactSource=async()=>{
  await inspector().getByRole('heading',{name:'Original record: '+f.sourceRef,exact:true}).waitFor();
  if(await inspector().locator('pre').textContent()!==originalSource)throw Error('ORIGINAL_SOURCE_BYTES_CHANGED');
 };
 const restore=async()=>{await page.locator('#restore').focus();await page.keyboard.press('Enter');await exactSource();};
 receipt.phase='initial-load';await launch();
 if(await input().inputValue()!=='')throw Error('REVIEW_TIME_DEFAULTED');
 const cutoff=await page.locator('#cutoff').inputValue();
 await apply('2026-10-19T11:59:59.999Z');await head(0,'accepted');await exactReview(0);
 await apply(reviewTime);await head(1,'rejected');await exactReview(1);
 if(await page.locator('#cutoff').inputValue()!==cutoff)throw Error('REVIEW_CHANGED_AVAILABILITY');
 receipt.checks.push({explicitSeparateReviewTime:'pass',halfOpenBoundaryAndOffset:'pass',exactOriginalReviewLinks:'pass',availabilityCutoffUnchanged:'pass'});
 await panel().locator('button[data-graph-ref="'+f.nodeRefs[1]+'"]').first().focus();await page.keyboard.press('Enter');
 await inspector().getByRole('button',{name:'Inspect original input '+f.sourceRef,exact:true}).focus();await page.keyboard.press('Enter');await exactSource();
 await page.locator('#investigation-note').fill('Private authored graph investigation note.');
 await page.locator('#save').focus();await page.keyboard.press('Enter');await page.locator('#status').filter({hasText:'Saved pinned investigation'}).waitFor();
 const original=await readFile(root+'/map/saved-view.json'),saved=JSON.parse(original);
 if(saved.schema!=='wls.map-saved-view.v7'||saved.graph.schema!=='wls.saved-graph-selection.v2'||saved.graph.review.effectiveAt!==reviewTime||saved.scientific!==null||saved.graph.recordRef!==f.sourceRef||original.includes(Buffer.from(originalSource)))throw Error('SAVED_GRAPH_INERT_IDENTITY');
 receipt.savedSelection=saved.graph;receipt.savedFileSha256=createHash('sha256').update(original).digest('hex');
 receipt.phase='pending-review-time';await input().fill('2026-10-19T12:00:00.1234Z');
 await page.locator('#save').click();await page.locator('#status').filter({hasText:'Apply or clear the pending review time before saving.'}).waitFor();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('PENDING_TIME_OVERWROTE_FILE');
 await controls().getByRole('button',{name:'Apply review time',exact:true}).click();
 await controls().getByRole('status').filter({hasText:'Review time is unsupported.'}).waitFor();
 await page.locator('#save').click();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('INVALID_TIME_OVERWROTE_FILE');
 await controls().getByRole('button',{name:'Clear review time',exact:true}).click();
 await save();
 const cleared=JSON.parse(await readFile(root+'/map/saved-view.json'));
 if(cleared.schema!=='wls.map-saved-view.v6'||cleared.graph.schema!=='wls.saved-graph-selection.v1'||cleared.graph.graphDigest!==saved.graph.graphDigest||'review' in cleared.graph)throw Error('CLEAR_REVIEW_PROFILE');
 await apply(reviewTime);await save();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('REAPPLY_REVIEW_CHANGED_ORIGINAL');
 receipt.checks.push({pendingAndInvalidTimeRefused:'pass',clearRestoresLegacyProfile:'pass',originalGraphCommitmentUnchanged:'pass'});
 await page.locator('#narrative-append').click();await page.locator('#narrative-status').filter({hasText:'1 steps'}).waitFor();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('NARRATIVE_CHANGED_BOOKMARK');
 receipt.phase='pending-selection';
 let arrive,used=false;const arrived=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);
 await page.route('**/api/domain-record?*',async route=>{if(used)return route.fallback();used=true;const response=await route.fetch();arrive();await gate;await route.fulfill({response}).catch(()=>{});});
 await panel().locator('button[data-graph-ref="'+f.nodeRefs[0]+'"]').first().click();await bounded(arrived);
 await page.locator('#save').click();await page.locator('#status').filter({hasText:'Selected original graph record is pending or unavailable.'}).waitFor();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('PENDING_SELECTION_OVERWROTE_FILE');
 await input().fill('2026-10-19T11:59:59.999Z');
 release();await inspector().getByRole('heading',{name:'Original record: '+f.nodeRefs[0],exact:true}).waitFor();
 if(!await input().evaluate(el=>document.activeElement===el)||await input().inputValue()!=='2026-10-19T11:59:59.999Z')throw Error('LATE_RECORD_STOLE_NEWER_REVIEW_INPUT');
 await page.locator('#save').click();await page.locator('#status').filter({hasText:'Apply or clear the pending review time before saving.'}).waitFor();
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('LATE_RECORD_OVERWROTE_FILE');
 receipt.checks.push({lateRecordPreservesNewerInputAndFocus:'pass'});
 receipt.phase='same-session-restore';await restore();
 receipt.checks.push({keyboardSourceSaveRestore:'pass',pendingSelectionRefused:'pass',inertOriginalIdentity:'pass',exactOriginalContent:'pass'});
 await page.close();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));app=null;
 receipt.phase='fresh-session';await launch();await restore();
 if(await input().inputValue()!==reviewTime)throw Error('FRESH_SESSION_REVIEW_TIME');await head(1,'rejected');
 // Startup narrative reads can become obsolete when this walkthrough changes
 // the initial product. Explicit refresh uses the now committed restored view.
 await page.locator('#narrative-refresh').click();
 await page.getByRole('button',{name:'Open step 1',exact:true}).click();await exactSource();
 if(await input().inputValue()!==reviewTime)throw Error('NARRATIVE_REVIEW_TIME');
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({forcedColors:'active'});
 await input().focus();await page.keyboard.press('End');
 if(await controls().evaluate(el=>el.scrollWidth>el.clientWidth+1))throw Error('MOBILE_REVIEW_OVERFLOW');
 const mobile=out+'/browser-mobile-review-time.png';await controls().screenshot({path:mobile});
 receipt.screenshots=[{path:mobile,sha256:createHash('sha256').update(await readFile(mobile)).digest('hex')}];
 await page.setViewportSize({width:1440,height:1100});await page.emulateMedia({forcedColors:'none'});
 receipt.checks.push({freshSessionAndNarrativeExactTime:'pass',mobileForcedColorsContainment:'pass'});
 // Verify the browser-visible graph and detail against the saved commitment
 // through the same current authenticated session, without executing analysis.
 const values=await page.evaluate(async token=>{
  const headers={'x-wls-session':token};
  const graph=await fetch('/api/domain-graph',{headers}).then(r=>r.json());
  const detail=await fetch('/api/domain-record?ref=fixture%3Agraph%3Asource',{headers}).then(r=>r.json());
  return {graph,detail};
 },sessionToken);
 await verifySavedGraph(saved.graph,values.graph,values.detail,saved.graph.scope);
 const screenshot=out+'/browser-restored-review-time.png';await panel().screenshot({path:screenshot});
 receipt.screenshot=screenshot;receipt.screenshotSha256=createHash('sha256').update(await readFile(screenshot)).digest('hex');
 receipt.checks.push({freshBffAndBrowserSession:'pass',narrativeStepExactGraph:'pass',originalGraphCommitment:'pass'});
 receipt.phase='revocation';await f.revokeGraph();await page.locator('#restore').click();
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 await page.locator('#narrative-refresh').click();
 await page.locator('#narrative-steps').filter({hasText:'Pinned step or current access unavailable'}).waitFor();
 if(await input().inputValue()!==''||await controls().locator('[data-review-ref]').count()||await panel().locator('[data-graph-ref]').count()||await inspector().textContent()||(await page.locator('#narrative-steps').textContent()).includes('Private authored graph investigation note.'))throw Error('REVOKED_GRAPH_OR_NOTE_RETAINED');
 if(!(await readFile(root+'/map/saved-view.json')).equals(original))throw Error('RESTORE_MUTATED_BOOKMARK');
 await f.reader.query(new URLSearchParams({product:'materials',cutoff:f.cutoff,limit:'100'}));
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('RESTORE_EXECUTED_OR_ADMITTED');
 receipt.checks.push({independentGraphRevocation:'pass',narrativeNotesHidden:'pass',underlyingProjectionStillReadable:'pass',savedBytesUnchanged:'pass',noReadTimeAnalysisOrAdmission:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_ERRORS_OR_EXTERNAL_REQUESTS');receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.stack;receipt.visibleStatus=await page?.locator('#status').textContent().catch(()=>null);receipt.narrativeStatus=await page?.locator('#narrative-status').textContent().catch(()=>null);receipt.graphStatus=await page?.locator('#domain-graph').textContent().catch(()=>null);process.exitCode=1;}
finally{release?.();await browser?.close();if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}childProcess.spawn=spawn;syncBuiltinESMExports();await ledger.close();await rm(root,{recursive:true,force:true});await writeFile(out+'/receipt.json',jsonWire(receipt)+'\n');console.log(jsonWire(receipt));}
