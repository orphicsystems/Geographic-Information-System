/** Actual retained scientific records, browser selection races and source loss. CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {scientificHistory,scientificDetail} from '../contracts/map-workbench/scientific.ts';
import {scientificInspectionFixture} from './scientific_inspection_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;
if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/scientific-interface';
await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-scientific-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.scientific-browser-check.v1',status:'running',
 scope:'Actual Ledger/NCP receipts under authored numerical/permission declarations; CPU Chromium. No physical, production, genuine source-rights or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[]};
let app,browser,page;const releases=[],calls=[],spawn=childProcess.spawn;
childProcess.spawn=function(...args){
 const child=Reflect.apply(spawn,this,args);
 if(args[1]?.includes('wls.pipeline_worker')){
  const end=child.stdin.end;child.stdin.end=function(raw,...rest){
   calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);
  };
 }return child;
};syncBuiltinESMExports();
const bounded=async promise=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('HELD_RESPONSE_TIMEOUT')),20000))]);}finally{clearTimeout(timer);}};
try{
 const {reader,scope,entries,revoke}=await scientificInspectionFixture(ledger);
 const before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 const args={product:scope.product,projectionRef:scope.projectionRef,cutoff:scope.cutoff};
 const history=await reader.scientificContext(args),display=scientificHistory(history,scope),details=[];
 for(const selected of display.entries){
  const detail=await reader.scientificContext({...args,ref:selected.occurrenceRef});
  scientificDetail(detail,scope,display.purpose,selected);details.push(detail);
 }
 // A captured authored corpus for cross-language display contract tests.
 await writeFile(out+'/display-corpus.json',jsonWire({scope,history,details})+'\n');
 app=createMapServer(reader,{initialCutoff:scope.cutoff,storageRoot:root+'/map'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 browser=await chromium.launch({executablePath:executable,headless:true,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(20000);
 await page.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}
  return route.continue();
 });
 page.on('pageerror',e=>receipt.errors.push(e.message));
 const hold=async pathname=>{
  let used=false,seen,release;const arrived=new Promise(r=>seen=r),gate=new Promise(r=>release=r);releases.push(release);
  await page.route('**/api/*',async route=>{
   if(used||new URL(route.request().url()).pathname!==pathname)return route.fallback();
   used=true;const response=await route.fetch();if(!response.ok())throw Error('HELD_SCIENTIFIC_RESPONSE_REFUSED');
   seen();await gate;await route.fulfill({response}).catch(()=>{});
  });return {seen:()=>bounded(arrived),release};
 };
 await page.goto(origin+'/#bootstrap='+app.bootstrap);
 const state=page.locator('#scientific-status'),detail=page.locator('#scientific-detail');
 await state.filter({hasText:'8 owner-linked numerical results'}).waitFor();
 const select=name=>page.locator('#scientific-list button[data-occurrence-ref="'+entries[name].id+'"]');
 await select('accepted').focus();await page.keyboard.press('Enter');
 await state.filter({hasText:'numerical receipt accepted'}).waitFor();
 await page.getByText('Original and reconciled numerical state',{exact:true}).click();
 const shown=await detail.textContent();
 if(!shown.includes('[62,41]')||!shown.includes('[60.5,39.5]')||!shown.includes('[[2,-2],[-2,2]]')
  ||!shown.includes('caller assertion only'))throw Error('AFFINE_ORIGINAL_AND_RECONCILED_DISCLOSURE');
 const slow=await hold('/api/scientific-result');
 await select('accepted').click();await slow.seen();await select('held').click();
 await state.filter({hasText:'numerical receipt held'}).waitFor();slow.release();
 await page.getByText('Original and reconciled numerical state',{exact:true}).click();
 if(!(await detail.textContent()).includes('"reconciled":null'))throw Error('HELD_INVENTED_RECONCILIATION');
 await select('unknown').click();await state.filter({hasText:'numerical receipt refused'}).waitFor();
 for(const [name,disposition]of [['malformed','failed'],['cancelled','cancelled']]){
  await select(name).click();await state.filter({hasText:'Computation '+disposition+' · no scientific receipt'}).waitFor();
  if(!(await detail.textContent()).includes('No result retained'))throw Error('FAILED_OR_CANCELLED_RESULT_INVENTED');
 }
 await select('evaluate').click();await state.filter({hasText:'declared-reference evaluation'}).waitFor();
 await page.getByText('Declared-reference metrics and unavailable checks',{exact:true}).click();
 if(!(await detail.textContent()).includes('declared-reference-numerical-evaluation-only'))throw Error('BENCH_SCOPE_MISSING');
 await select('unavailable').click();await state.filter({hasText:'declared-reference evaluation'}).waitFor();
 await page.getByText('Declared-reference metrics and unavailable checks',{exact:true}).click();
 const unavailable=await detail.textContent();
 if(!unavailable.includes('"bias":null')||!unavailable.includes('"rmse":null')
  ||!unavailable.includes('"reference_sample_count":0'))throw Error('BENCH_UNAVAILABLE_MISSING');
 await select('replay').click();await state.filter({hasText:'replay binding check'}).waitFor();
 if(!(await detail.textContent()).includes('indeterminate and non-independent'))throw Error('REPLAY_OVERCLAIM');
 receipt.checks.push({allEightNativeOutcomes:'pass',originalEstimateFullCovarianceAndNulls:'pass',
  exactNativeIdentities:'pass',keyboardSelection:'pass',lateSelectionSuppressed:'pass'});
 const pending=await hold('/api/scientific-results');
 await page.locator('#scientific-refresh').click();await pending.seen();
 const next=new Date(Date.parse(scope.cutoff)+1).toISOString();
 await page.locator('#cutoff').fill(next);await page.locator('#refresh').click();pending.release();
 await page.locator('#committed-cutoff').filter({hasText:next}).waitFor();
 await state.filter({hasText:'8 owner-linked numerical results'}).waitFor();
 if(await detail.textContent()!=='')throw Error('VIEW_CHANGE_RETAINED_SCIENTIFIC_DETAIL');
 await select('accepted').click();await state.filter({hasText:'numerical receipt accepted'}).waitFor();
 await page.getByText('Original and reconciled numerical state',{exact:true}).click();
 receipt.screenshot=out+'/retained-scientific-results.png';
 await page.getByRole('region',{name:'Retained scientific results',exact:true}).screenshot({path:receipt.screenshot});
 if((await ledger.list()).length!==before||calls.filter(c=>c==='analyze').length!==analyses)throw Error('READ_RAN_ANALYSIS_OR_ADMISSION');
 const old=await hold('/api/scientific-result');await select('accepted').click();await old.seen();
 await revoke();
 // The independent product remains readable; scientific history polling
 // drives removal from the combined investigation display.
 await reader.query(new URLSearchParams({product:scope.product,cutoff:next,limit:'100'}));
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();old.release();
 if(await page.locator('#scientific-list button').count()||await detail.textContent()!==''
  ||await page.locator('#scientific-refresh').isEnabled())throw Error('REVOKED_SCIENTIFIC_DATA_REAPPEARED');
 receipt.checks.push({viewChangeInvalidatesHistory:'pass',noAnalysisOrAdmissionDuringReads:'pass',
  independentScientificSourceRevocation:'pass',revocationFencesLateDetail:'pass'});
 if(receipt.errors.length||receipt.externalRequests.length)throw Error('BROWSER_ERRORS_OR_EXTERNAL_REQUESTS');
 receipt.status='pass';
}catch(error){
 receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;
 if(page)await page.screenshot({path:out+'/failed-scientific-results.png',fullPage:true}).catch(()=>{});
}finally{
 for(const release of releases)release();await browser?.close();
 if(app?.server.listening){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
 await ledger.close();await rm(root,{recursive:true,force:true});
 childProcess.spawn=spawn;syncBuiltinESMExports();
 await writeFile(out+'/scientific-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
