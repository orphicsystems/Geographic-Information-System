/** UI-only immutable read doubles plus actual Rust ranking, using a CPU browser.
 * SQL admission/rights are exercised separately in persistent-pipeline.test.mjs.
 * No synthetic document here is represented as genuine source qualification.
 */
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const temp=await mkdtemp('/tmp/wls-browser-retrieval-'),out='docs/qualification/continuation';await mkdir(out,{recursive:true});
const original=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
const records=[{record:{id:'fixture:ontology',revision:'r:1'},kind:'wls:retrieval-ontology',value:{schema:'wls.document-retrieval-ontology.v1',revision:'r:1',relation_types:[]}},{record:{id:'fixture:roles',revision:'r:1'},kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}}];
let kernelCalls=0,denied=false;
const native=kernelBinding();
const reader=attachRetrieval({...original,async query(params){return {...await original.query(params),admissionRef:'fixture:ui-binding-not-a-canonical-admission'};},async findingsContext(scope){return {schema:'wls.findings-context.v1',...scope,reports:[],physicalTruthAttested:false,limitations:['This UI read double contains no verification findings.']};},async analysisContext(scope){return {schema:'wls.analysis-context.v1',...scope,payload:null,coverage:{state:'unavailable'},physicalAcceptance:'not-established'};},async authorizeDelivery(){if(denied)throw Object.assign(Error('fixture revoked'),{code:'rights-blocked'});},async frozenRetrieval(){return {records,documents:Array.from({length:17},(_,i)=>({record:{id:'fixture:browser-document:'+String(i).padStart(2,'0'),revision:'r:1'},text:'polymer evidence fixture '+i,embedding:null})),relations:[],prerequisites:[],coverage:{state:'partial',reason:'Authored UI fixtures only; source qualification is not exercised.'},currentAccessEpoch:'fixture:epoch',guardProjectionRef:'fixture:ui-binding-not-a-canonical-admission'};}},{kernel:{...native,execute:async(...args)=>{kernelCalls++;return native.execute(...args);}},principalRef:'fixture:ui-role',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'});
const app=createMapServer(reader,{storageRoot:temp,retrievalPurpose:'fixture-ui-only'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.server.address().port,errors=[],external=[];
const receipt={schema:'wls.browser-retrieval-walkthrough.v1',scope:'Synthetic UI read doubles plus actual Rust ranking; not native Ledger, genuine product, hardware GPU or assistive-technology qualification',checks:[],status:'not-run'};
let browser,page;const expectedDenials=[];
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
 page.on('console',m=>{if(m.type()==='error'){if(denied&&m.text()==='Failed to load resource: the server responded with a status of 403 (Forbidden)')expectedDenials.push(m.text());else errors.push(m.text());}});page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records/}).waitFor();
 await page.locator('#evidence-query').fill('polymer');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 await page.locator('#retrieval-result').filter({hasText:/fixture:browser-document:09/}).waitFor();
 const first=JSON.parse(await page.locator('#retrieval-result').innerText());if(first.page.ordinal!==0||first.candidates.length!==10)throw Error('FIRST_PAGE');
 await page.getByRole('button',{name:'Next evidence page',exact:true}).click();await page.locator('#retrieval-result').filter({hasText:/fixture:browser-document:16/}).waitFor();
 const second=JSON.parse(await page.locator('#retrieval-result').innerText());if(second.page.ordinal!==1||second.candidates.length!==7||second.attempt!==first.attempt||second.semanticSnapshot!==first.semanticSnapshot||kernelCalls!==1)throw Error('PINNED_PAGE_IDENTITY');
 receipt.checks.push({name:'two-pages-one-native-ranking',status:'pass',firstCount:10,secondCount:7,sameAttempt:true,sameSnapshot:true});
 const screenshot=out+'/browser-retrieval-page.png';await page.screenshot({path:screenshot,fullPage:true});receipt.screenshot=screenshot;
 await page.locator('#evidence-query').fill('changed query');if(!await page.locator('#retrieval-next').isDisabled())throw Error('STALE_QUERY_PAGE');
 denied=true;await page.locator('#evidence-query').fill('polymer');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();if(!(await page.locator('#retrieval-next').isDisabled()))throw Error('REVOKED_PAGE_CAPABILITY');
 receipt.checks.push({name:'changed-query-and-rights-denial-clear-page-capabilities',status:'pass'});
 if(errors.length||external.length)throw Error('BROWSER_CONSOLE_OR_EXTERNAL_REQUEST');receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;throw e;}
finally{receipt.consoleErrors=errors;receipt.expectedRightsDenialDiagnostics=expectedDenials;receipt.externalRequests=external;receipt.kernelCalls=kernelCalls;if(browser)await browser.close();await new Promise(r=>app.server.close(r));await rm(temp,{recursive:true,force:true});await writeFile(out+'/browser-retrieval.json',JSON.stringify(receipt,null,2)+'\n');}
