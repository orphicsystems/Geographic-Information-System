/** Actual retained product reads, exact linked selection and stale-result clearing. CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {productChartFixture} from './product_chart_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;
if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/product-charts/browser';
await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-chart-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.product-chart-browser-check.v1',status:'running',
 scope:'Actual normalization/Ledger/review/NCP with authored structural source and permission declarations. CPU Chromium; no genuine source rights, production, physical or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[]};
let app,browser,page;const releases=[],calls=[],spawn=childProcess.spawn;
childProcess.spawn=function(...args){
 const child=Reflect.apply(spawn,this,args);
 if(args[1]?.includes('wls.pipeline_worker')){
  const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
 }return child;
};syncBuiltinESMExports();
const bounded=async p=>{let timer;try{return await Promise.race([p,new Promise((_,j)=>timer=setTimeout(()=>j(Error('HELD_RESPONSE_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}};
try{
 const f=await productChartFixture(ledger),before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 app=createMapServer(f.reader,{initialCutoff:f.cutoff,storageRoot:root+'/map'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 browser=await chromium.launch({executablePath:executable,headless:true,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(20000);
 await page.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}
  return route.continue();
 });page.on('pageerror',e=>receipt.errors.push(e.message));
 const hold=async()=>{
  let used=false,seen,release;const arrived=new Promise(r=>seen=r),gate=new Promise(r=>release=r);releases.push(release);
  await page.route('**/api/analysis',async route=>{
   if(used)return route.fallback();used=true;const response=await route.fetch();
   if(!response.ok())throw Error('HELD_ANALYSIS_REFUSED');seen();await gate;await route.fulfill({response}).catch(()=>{});
  });return{seen:()=>bounded(arrived),release};
 };
 await page.goto(origin+'/#bootstrap='+app.bootstrap);
 await page.waitForFunction(c=>document.getElementById('cutoff').value===c,f.cutoff);
 const panel=page.locator('#product-charts'),state=panel.getByRole('status');
 const load=async product=>{
  await page.locator('#product').selectOption(product);await page.locator('#refresh').click();
  await state.filter({hasText:'Retained '+product+' analysis'}).waitFor();
 };
 await load('materials');
 const material=await panel.textContent();
 if(!material.includes('Observed total: 90 USD')||!material.includes('HHI: 5/9')
  ||!material.includes('2/3')||!material.includes('1/3')||!material.includes('Analysis coverage: partial')
  ||await panel.locator('meter').count()!==2)throw Error('EXACT_CONCENTRATION_SCOPE');
 const first=panel.locator('[data-analysis-ref]').first(),ref=await first.getAttribute('data-analysis-ref');
 await first.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(id=>document.querySelector('#rows tr[aria-selected="true"]')?.getAttribute('data-id')===id,ref);
 if(await first.getAttribute('aria-pressed')!=='true')throw Error('CHART_SELECTION_NOT_LINKED');
 await panel.screenshot({path:out+'/regional-concentration.png'});
 receipt.checks.push({exactFractionsTotalHhiAndCoverage:'pass',keyboardLinkedEvidenceSelection:'pass',approximateBarsLabeled:'pass'});
 const old=await hold();await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).click();await old.seen();
 await load('procurement');old.release();
 await state.filter({hasText:'Retained procurement analysis'}).waitFor();
 const procurement=await panel.textContent();
 if(!procurement.includes('Recorded status: cancelled')||!procurement.includes('Recorded actionable: false')
  ||!procurement.includes('Explicit predecessor:')||!procurement.includes('fixture-procedure'))throw Error('RETAINED_REVISION_TRACK');
 await panel.getByText('Recorded status change and exact support',{exact:true}).click();
 if(!(await panel.textContent()).includes('oldSupport')||!(await panel.textContent()).includes('newSupport'))throw Error('EXACT_REVISION_SUPPORT');
 const revision=panel.locator('[data-analysis-ref]').last(),revisionRef=await revision.getAttribute('data-analysis-ref');
 await revision.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(id=>document.querySelector('#rows tr[aria-selected="true"]')?.getAttribute('data-id')===id,revisionRef);
 await panel.screenshot({path:out+'/procurement-revisions.png'});
 receipt.checks.push({explicitRevisionChainAndOriginalSupport:'pass',recordedActionabilityPreserved:'pass',lateOtherProductSuppressed:'pass'});
 const pending=await hold();await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).click();await pending.seen();
 const next=new Date(Date.parse(f.cutoff)+1).toISOString();await page.locator('#cutoff').fill(next);pending.release();
 if(await panel.locator('[data-analysis-ref]').count()||await page.locator('#analysis').textContent()!=='')throw Error('CUTOFF_INTENT_RETAINED_ANALYSIS');
 await page.locator('#refresh').click();await state.filter({hasText:'Retained procurement analysis'}).waitFor();
 const revoked=await hold();await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).click();await revoked.seen();
 await f.revoke('procurement');await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();revoked.release();
 if(await panel.locator('[data-analysis-ref]').count()||await page.locator('#analysis').textContent()!==''
  ||await panel.getByRole('button',{name:'Reload retained analysis',exact:true}).isEnabled())throw Error('SOURCE_LOSS_RESTORED_ANALYSIS');
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('READ_EXECUTED_OR_ADMITTED');
 await f.reader.query(new URLSearchParams({product:'materials',cutoff:next,limit:'100'}));
 receipt.checks.push({cutoffIntentClearsImmediately:'pass',sourceRevocationFencesLateAnalysis:'pass',noAnalysisOrAdmissionOnReads:'pass',otherProductRemainsReadable:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_ERRORS_OR_EXTERNAL_REQUESTS');
 receipt.status='pass';
}catch(error){
 receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;
 if(page)await page.screenshot({path:out+'/failed-product-charts.png',fullPage:true}).catch(()=>{});
}finally{
 for(const release of releases)release();await browser?.close();
 if(app?.server.listening){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
 await ledger.close();await rm(root,{recursive:true,force:true});
 childProcess.spawn=spawn;syncBuiltinESMExports();
 await writeFile(out+'/product-charts-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
