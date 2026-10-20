/** Actual bounded graph reads through the browser product panel, CPU only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {createHash} from 'node:crypto';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {domainGraphFixture} from './domain_graph_fixture.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;
if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/domain-graphs/browser';
await mkdir(out,{recursive:true});const root=await mkdtemp('/tmp/wls-graph-browser-'),ledger=await openLedger(root+'/ledger');
const receipt={schema:'wls.domain-graph-browser-check.v1',status:'running',
 scope:'Actual native Ledger, typed graph and relationship review reads with authored structural sources and fixture permission declarations. CPU Chromium; no genuine source, rights, physical or named assistive-technology qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,
 checks:[],errors:[],externalRequests:[]};
let app,browser;const releases=[],calls=[],spawn=childProcess.spawn;
childProcess.spawn=function(...args){const child=Reflect.apply(spawn,this,args);
 if(args[1]?.includes('wls.pipeline_worker')){const end=child.stdin.end;child.stdin.end=function(raw,...rest){
  calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};}return child;
};syncBuiltinESMExports();
try{
 const f=await domainGraphFixture(ledger),before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 app=createMapServer(f.reader,{initialCutoff:f.cutoff,storageRoot:root+'/map'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 browser=await chromium.launch({executablePath:executable,headless:true,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(20000);
 await page.route('**/*',route=>{const url=route.request().url();
  if(!url.startsWith(origin+'/')&&!url.startsWith('blob:')&&!url.startsWith('data:')){receipt.externalRequests.push(url);return route.abort();}
  return route.continue();});
 page.on('pageerror',e=>receipt.errors.push(e.message));
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.waitForFunction(c=>document.getElementById('cutoff').value===c,f.cutoff);
 const panel=page.locator('#domain-graph'),status=panel.getByRole('status'),inspector=panel.getByRole('region',{name:'Original graph record'});
 const load=async product=>{await page.locator('#product').selectOption(product);await page.locator('#refresh').click();await status.filter({hasText:'Retained '+product+' graph'}).waitFor();};
 await load('materials');
 const text=await panel.textContent();
 for(const expected of ['4 nodes','2 relationships','Inference basis: not recorded','Active adjudication: not evaluated',
  'Original accepted review','Original rejected review','2026-10-19T12:00:00Z','Authored entity E','Authored facility F','Authored material M'])
  if(!text.includes(expected))throw Error('ORIGINAL_GRAPH_SEMANTICS_MISSING: '+expected);
 const selected=panel.locator('button[data-graph-ref="'+f.nodeRefs[1]+'"]').first();
 await selected.focus();await page.keyboard.press('Enter');await inspector.getByRole('heading',{name:'Original record: '+f.nodeRefs[1],exact:true}).waitFor();
 if(await selected.getAttribute('aria-pressed')!=='true')throw Error('GRAPH_SELECTION_NOT_SHARED');
 const source=inspector.getByRole('button',{name:'Inspect original input '+f.sourceRef,exact:true});
 await source.focus();await page.keyboard.press('Enter');await inspector.getByRole('heading',{name:'Original record: '+f.sourceRef,exact:true}).waitFor();
 const bytes=(await ledger.read(f.sourceRef)).bytes;
 if(await inspector.locator('pre').textContent()!==bytes.toString('utf8'))throw Error('ORIGINAL_SOURCE_BYTES_CHANGED');
 if(!await inspector.evaluate(e=>e===document.activeElement))throw Error('GRAPH_INSPECTOR_FOCUS');
 await panel.screenshot({path:out+'/graph-and-original-source.png'});
 receipt.checks.push({originalTypedNodesAndRelationships:'pass',originalAcceptedRejectedReviewIntervals:'pass',
  noInferredAdjudication:'pass',keyboardRecordAndSourceTraversal:'pass',exactOriginalSourceContent:'pass',inspectorFocus:'pass'});
 let arrive,release,used=false;const seen=new Promise(r=>arrive=r),gate=new Promise(r=>release=r);releases.push(release);
 await page.route('**/api/domain-graph',async route=>{
  if(used)return route.fallback();used=true;const response=await route.fetch();if(!response.ok())throw Error('HELD_GRAPH_REFUSED');
  arrive();await gate;await route.fulfill({response}).catch(()=>{});
 });
 await panel.getByRole('button',{name:'Reload domain graph',exact:true}).click();
 let timeout;try{await Promise.race([seen,new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error('GRAPH_HOLD_TIMEOUT')),20000))]);}finally{clearTimeout(timeout);}
 if(await panel.locator('[data-graph-ref]').count()!==0)throw Error('GRAPH_NOT_CLEARED_DURING_REFRESH');
 await load('procurement');release();await status.filter({hasText:'Retained procurement graph'}).waitFor();
 if((await panel.textContent()).includes(f.projectionRefs.materials))throw Error('LATE_GRAPH_RESTORED_OLD_SCOPE');
 receipt.checks.push({pendingRefreshClearsGraph:'pass',lateOldProductResponseIgnored:'pass',newProductExactProjection:'pass'});
 if((await ledger.list()).length!==before||calls.filter(c=>c==='analyze').length!==analyses)throw Error('GRAPH_READ_ADMITTED_OR_EXECUTED_ANALYSIS');
 await f.revokeGraph();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 if(await panel.locator('[data-graph-ref]').count()!==0||await panel.locator('svg').count()!==0||await inspector.textContent())
  throw Error('REVOKED_GRAPH_RETAINED');
 receipt.checks.push({independentGraphSourceRevocationClearsView:'pass',noAnalysisOrAdmissionOnRead:'pass'});
 receipt.ledgerRowsBeforeRead=before;receipt.ledgerRowsAfterRevocation=(await ledger.list()).length;
 if(receipt.ledgerRowsAfterRevocation!==before+1||receipt.externalRequests.length||receipt.errors.length)throw Error('GRAPH_BROWSER_UNEXPECTED_EFFECT');
 receipt.screenshotSha256=createHash('sha256').update(await readFile(out+'/graph-and-original-source.png')).digest('hex');
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.errors.push(error.stack??String(error));process.exitCode=1;}
finally{
 for(const release of releases)release();await browser?.close();
 if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
 childProcess.spawn=spawn;syncBuiltinESMExports();await ledger.close();await rm(root,{recursive:true,force:true});
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
