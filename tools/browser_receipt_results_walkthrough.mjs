/** Production result windows and receipt clocks through actual browser/BFF reads. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {receiptResultsFixture} from './receipt_results_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/receipt-results/browser';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-receipt-browser-'),f=await receiptResultsFixture();
const app=createMapServer(f.reader,{initialCutoff:f.cutoff,storageRoot:root});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.server.address().port;
const receipt={schema:'wls.receipt-results-browser-check.v1',status:'running',
 scope:'Authored 100-row product pages, clock anomalies, CPU Chromium and production browser/BFF. No genuine sources, freshness, independent source coverage, physical hardware or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,checks:[],errors:[],externalRequests:[]};
let browser;const releases=[];
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(20000);
 await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#results-summary').filter({hasText:'Rows 1–24 of 100'}).waitFor();
 const results=page.locator('#results'),sort=results.getByLabel('Sort displayed results');
 for(const product of ['corridor','materials','procurement']){
  await page.locator('#product').selectOption(product);await page.locator('#refresh').click();
  await page.locator('#status').filter({hasText:'100 records · '+f.cutoff}).waitFor();
  await page.locator('#rows tr[data-id]').first().filter({has:page.locator('button',{hasText:product})}).waitFor();
  if(await page.locator('#rows tr[data-id]').count()!==24)throw Error('RESULT_WINDOW_UNBOUNDED');
  for(const [group,count]of [['under-hour',25],['hour-day',12],['day-week',12],['week-plus',12],['unknown',13],['unsupported',13],['after-cutoff',13]]){
   if(!await page.locator('[data-age-group="'+group+'"]').textContent().then(s=>s.endsWith(': '+count+' records')))throw Error('AGE_PAGE_DENOMINATOR');
  }
  const next=results.getByRole('button',{name:'Next result rows',exact:true});await next.focus();await page.keyboard.press('Enter');
  await page.locator('#results-summary').filter({hasText:'Rows 25–48 of 100'}).waitFor();
  const selected='fixture:receipt:'+product+':025',button=page.locator('#rows tr[data-id="'+selected+'"] button');
  await button.focus();await page.keyboard.press('Enter');await page.locator('#rows tr[data-id="'+selected+'"][aria-selected="true"]').waitFor();
  const support=await page.locator('#support').textContent();if(!support.includes('record 025'))throw Error('RESULT_SELECTION_SUPPORT');
  await page.locator('#search').fill('099');await page.locator('#results-summary').filter({hasText:'outside these filtered results'}).waitFor();
  if(await page.locator('#rows tr[data-id]').count()!==1||await page.locator('#support').textContent()!==support)throw Error('FILTER_REPLACED_SELECTION');
  await page.locator('#search').fill('');await results.getByRole('button',{name:'Show selected result',exact:true}).click();
  await page.locator('#rows tr[data-id="'+selected+'"][aria-selected="true"]').waitFor();
  await sort.selectOption('receipt-age');await results.getByLabel('Descending',{exact:true}).check();
  if(!await page.locator('#rows tr[data-id]').first().locator('td').last().textContent().then(s=>s==='168h 0m 0s'))throw Error('AGE_DESCENDING_KNOWN_FIRST');
  for(let i=0;i<4;i++)await next.click();
  const last=await page.locator('#rows tr[data-id] td:last-child').allTextContents();
  if(!last.length||last.some(s=>!['unknown','unsupported','after cutoff'].includes(s)))throw Error('UNKNOWN_AGES_NOT_LAST');
  await results.getByLabel('Descending',{exact:true}).uncheck();await sort.selectOption('record');
  receipt.checks.push({[product+'KeyboardWindowAndExactSupport']:'pass',filterPreservesSelection:'pass',pageScopedReceiptGroups:'pass',unknownLastDescending:'pass'});
 }
 await results.screenshot({path:out+'/receipt-results.png'});
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 const columns=page.getByRole('region',{name:'Scrollable result columns',exact:true});await columns.focus();await page.keyboard.press('ArrowRight');
 await page.waitForFunction(()=>document.querySelector('.results-table-scroll').scrollLeft>0);
 await columns.evaluate(node=>{node.scrollLeft=0;});
 await results.screenshot({path:out+'/receipt-results-forced-colors-390.png'});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('RESULTS_GLOBAL_OVERFLOW');
 await page.setViewportSize({width:1440,height:1100});await page.emulateMedia({forcedColors:'none',reducedMotion:'reduce'});
 let arrive,release,used=false;const seen=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);releases.push(release);
 await page.route('**/api/projection?**',async route=>{if(used)return route.fallback();used=true;const response=await route.fetch();arrive();await gate;await route.fulfill({response}).catch(()=>{});});
 const old='2026-10-20T12:10:00.125Z',latest='2026-10-20T13:00:00.125Z';
 await page.locator('#cutoff').fill(old);await page.locator('#refresh').click();
 let timer;try{await Promise.race([seen,new Promise((_,j)=>timer=setTimeout(()=>j(Error('RESULTS_HOLD_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}
 await page.locator('#cutoff').fill(latest);await page.locator('#refresh').click();await page.locator('#results-table caption').filter({hasText:latest}).waitFor();release();
 if((await page.locator('#results-table caption').textContent()).includes(old))throw Error('LATE_RESULTS_SCOPE');
 f.deny();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 if(await page.locator('#rows tr').count()||await page.locator('#receipt-ages').textContent())throw Error('REVOKED_AGE_DATA_RETAINED');
 receipt.checks.push({forcedColorsMobileContained:'pass',keyboardHorizontalColumns:'pass',lateOldCutoffIgnored:'pass',sourceAccessLossClearsRowsAndAgeCounts:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_RESULTS_ERRORS');
 receipt.screenshots=[];for(const name of ['receipt-results.png','receipt-results-forced-colors-390.png'])
  receipt.screenshots.push({path:out+'/'+name,sha256:createHash('sha256').update(await readFile(out+'/'+name)).digest('hex')});
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.errors.push(error.stack??String(error));process.exitCode=1;}
finally{for(const release of releases)release();await browser?.close();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
