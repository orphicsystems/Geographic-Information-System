/** CPU browser observation of private narratives; no real dossiers or AT claim. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/full-continuation';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-narrative-browser-');
const app=createMapServer(fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8')),{storageRoot:root,enableNarratives:true});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
const receipt={schema:'wls.private-narrative-browser-check.v1',status:'running',scope:'Authored synthetic browser interaction on CPU SwiftShader; not genuine dossier, native GUI, physical GPU or assistive-technology acceptance.',checks:[],externalRequests:[],errors:[]};
receipt.sourceRevision=JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision;
let browser;
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(15000);
 await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records ·/}).waitFor();
 for(const product of ['corridor','procurement']){
  await page.locator('#product').selectOption(product);await page.getByRole('button',{name:'Load revision',exact:true}).click();
  await page.locator('#product-context h2').filter({hasText:'Linked '+product+' investigation'}).waitFor();
  await page.locator('#rows button').first().click();await page.locator('#support pre').first().waitFor();
  await page.locator('#investigation-title').fill(product+' step');
  await page.locator('#investigation-note').fill('<img src=x onerror="window.injected=true"> Authored '+product+' note');
  await page.locator('#reason').fill('Original '+product+' point hypothesis');
  await page.getByRole('button',{name:'Draft point at map center',exact:true}).click();
  await page.locator('#status').filter({hasText:'Saved draft annotation'}).waitFor();
  const save=page.getByRole('button',{name:'Save current view as a step',exact:true});await save.focus();await page.keyboard.press('Enter');
  await page.locator('#narrative-steps li').filter({hasText:product+' step'}).waitFor();
  receipt.checks.push({product,keyboardSave:'pass',sourceSelection:'pass'});
 }
 if(await page.locator('#narrative-steps li').count()!==2)throw Error('NARRATIVE_STEP_COUNT');
 if(await page.evaluate(()=>window.injected===true))throw Error('NOTE_EXECUTED');
 await page.getByRole('button',{name:'Move step 2 up',exact:true}).click();
 await page.locator('#narrative-steps li').first().filter({hasText:'procurement step'}).waitFor();
 await page.getByRole('button',{name:'Open step 1',exact:true}).click();
 await page.locator('#status').filter({hasText:'Restored the pinned investigation.'}).waitFor();
 if(await page.locator('#product').inputValue()!=='procurement')throw Error('NARRATIVE_REORDER_SCOPE');
 await page.getByRole('button',{name:'View previous revision',exact:true}).click();
 await page.locator('#narrative-steps li').first().filter({hasText:'corridor step'}).waitFor();
 await page.getByRole('button',{name:'Open step 1',exact:true}).click();
 await page.locator('#product-context h2').filter({hasText:'Linked corridor investigation'}).waitFor();
 if(!await page.locator('#investigation-note').inputValue().then(v=>v.includes('Authored corridor note')))throw Error('NARRATIVE_NOTE_REOPEN');
 await page.locator('#pinned-annotations').filter({hasText:'Original corridor point hypothesis'}).waitFor();
 const originalAnnotationText=await page.locator('#pinned-annotations').textContent();
 await page.locator('#pinned-annotations button').first().click();
 await page.locator('#support pre').first().waitFor();
 await page.getByRole('button',{name:'Load latest steps',exact:true}).click();
 await page.locator('#narrative-steps li').first().filter({hasText:'procurement step'}).waitFor();
 await page.locator('#investigation-note').fill('Updated corridor interpretation');
 await page.locator('#reason').fill('Later corridor hypothesis');
 await page.getByRole('button',{name:'Draft point at map center',exact:true}).click();
 await page.locator('#status').filter({hasText:'Saved draft annotation'}).waitFor();
 await page.getByRole('button',{name:'Update step 2 from current view',exact:true}).click();
 await page.locator('#narrative-steps li').nth(1).filter({hasText:'Updated corridor interpretation'}).waitFor();
 await page.getByRole('button',{name:'Open step 2',exact:true}).click();
 await page.locator('#pinned-annotations').filter({hasText:'Later corridor hypothesis'}).waitFor();
 await page.getByRole('button',{name:'View previous revision',exact:true}).click();
 await page.locator('#narrative-steps li').nth(1).filter({hasText:'Authored corridor note'}).waitFor();
 await page.getByRole('button',{name:'Open step 2',exact:true}).click();
 await page.waitForFunction(expected=>document.getElementById('pinned-annotations')?.textContent===expected,originalAnnotationText);
 if((await page.locator('#pinned-annotations').textContent()).includes('Later corridor hypothesis'))throw Error('ANNOTATION_REVISION_SUBSTITUTION');
 receipt.checks.push({explicitUpdate:'pass',pinnedAnnotationHistory:'pass',linkedEvidenceSelection:'pass'});
 receipt.checks.push({reorder:'pass',previousRevision:'pass',exactStepRestore:'pass',inertNote:'pass'});
 receipt.screenshot=out+'/narrative-browser.png';await page.screenshot({path:receipt.screenshot,fullPage:true});
 await page.locator('#narrative-steps').scrollIntoViewIfNeeded();
 receipt.narrativeScreenshot=out+'/narrative-panel.png';await page.screenshot({path:receipt.narrativeScreenshot});
 receipt.annotationScreenshot=out+'/pinned-annotation.png';await page.locator('#pinned-annotations').screenshot({path:receipt.annotationScreenshot});
 if(receipt.externalRequests.length||receipt.errors.length)throw Error('BROWSER_BOUNDARY_FAILURE');
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.message;throw error;}
finally{
 await browser?.close();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});
 await writeFile(out+'/narrative-browser.json',JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt));
}
