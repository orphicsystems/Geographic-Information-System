/** Local CPU-only browser qualification. No logged-in profile or external relay. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out='docs/qualification/closeout';await mkdir(out,{recursive:true});
const temp=await mkdtemp('/tmp/wls-browser-state-');
const reader=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
const app=createMapServer(reader,{storageRoot:temp});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.server.address().port,errors=[],network=[];
let browser,page;
const receipt={schema:'wls.browser-walkthrough.v1',scope:'Synthetic three-product UI and exact-source inspection only; no genuine-source, hardware GPU or assistive-technology qualification',checks:[],screenshots:[],renderer:'Chromium headless / SwiftShader CPU',externalRequests:network,consoleErrors:errors};
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 receipt.httpFailures=[];
 page.on('response',async r=>{if(r.status()>=400)receipt.httpFailures.push({path:new URL(r.url()).pathname,status:r.status(),code:(await r.json().catch(()=>({}))).code??null});});
 page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))network.push(r.url());});
 await page.goto(origin+'/#bootstrap='+app.bootstrap);
 await page.locator('#status').filter({hasText:/records ·/}).waitFor();
 for(const product of ['corridor','materials','procurement']){
  await page.locator('#product').selectOption(product);await page.getByRole('button',{name:'Load revision',exact:true}).click();
  await page.locator('#product-context h2').filter({hasText:'Linked '+product+' investigation'}).waitFor();
  await page.locator('#rows button').first().click();
  await page.locator('#support pre').first().waitFor();
  if(!await page.locator('#selection').innerText())throw Error('SELECTION_EMPTY');
  if((await page.locator('#support pre').first().innerText()).length===0)throw Error('SOURCE_SUPPORT_EMPTY');
  await page.getByRole('button',{name:'Save investigation',exact:true}).click();
  await page.getByRole('button',{name:'Restore investigation',exact:true}).click();
  await page.locator('#status').filter({hasText:'Restored the pinned investigation.'}).waitFor();
  const screenshot=out+'/browser-'+product+'.png';await page.screenshot({path:screenshot,fullPage:true});receipt.screenshots.push(screenshot);
  receipt.checks.push({product,status:'pass',rows:await page.locator('#rows tr').count(),sourceInspection:'pass',saveRestore:'pass'});
 }
 await page.locator('#cutoff').fill('2026-10-18T14:00:00Z');await page.getByRole('button',{name:'Load revision',exact:true}).click();
 await page.locator('#status').filter({hasText:/records · 2026-10-18T14:00:00Z/}).waitFor();
 await page.getByRole('button',{name:'Compare previous revision',exact:true}).click();
 if(!(await page.locator('#comparison').innerText()).includes('2026-10-18T14:00:00Z'))throw Error('COMPARISON_CUTOFF_MISSING');
 await page.locator('#search').focus();await page.keyboard.type('no-match-fixture');if(await page.locator('#rows tr').count()!==0)throw Error('SEARCH_FILTER');
 await page.locator('#search').fill('');await page.keyboard.press('Tab');
 const focused=await page.evaluate(()=>document.activeElement?.tagName);receipt.checks.push({name:'revision-comparison-search-keyboard',status:'pass',focusedElement:focused});
 receipt.accessibility=await page.locator('main').ariaSnapshot();
 if(errors.length||network.length)throw Error('BROWSER_CONSOLE_OR_EXTERNAL_REQUEST');
 receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;if(page){receipt.observedStatus=await page.locator('#status').textContent().catch(()=>null);await page.screenshot({path:out+'/browser-failure.png',fullPage:true}).catch(()=>{});}throw e;}
finally{if(browser)await browser.close();await new Promise(r=>app.server.close(r));await rm(temp,{recursive:true,force:true});await writeFile(out+'/browser-walkthrough.json',JSON.stringify(receipt,null,2)+'\n');}
