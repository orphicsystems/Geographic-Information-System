/** Actual selected editor; authored CPU observations, never source/AT acceptance. */
import {readFile,mkdir,mkdtemp,rm,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/geometry-continuation';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-geometry-browser-');let denied=false;
const base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
const app=createMapServer({...base,authorizeDelivery:async()=>{if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});}},{storageRoot:root,enableNarratives:true});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
const receipt={schema:'wls.geometry-editor-browser-check.v1',status:'running',scope:'Synthetic authored CPU Chromium; selected GeoEditor 0.11.2 and Geoman 0.9.1. No surveyed, genuine-source, physical GPU or named AT acceptance.',checks:[],externalRequests:[],errors:[],sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision};
let browser,page;const writes=[],releases=[];
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(15000);
 await page.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(origin+'/')&&!u.startsWith('blob:')&&!u.startsWith('data:')){receipt.externalRequests.push(u);return r.abort();}return r.continue();});page.on('pageerror',e=>receipt.errors.push(e.message.replace(/data:image[^\s]+/g,'[embedded image]')));page.on('request',r=>{if(new URL(r.url()).pathname==='/api/annotation')writes.push(r.postDataJSON());});
 const hold=async(path,accept=()=>true)=>{let used=false,arrived,release;const seen=new Promise(r=>arrived=r),gate=new Promise(r=>release=r);releases.push(release);await page.route('**'+path+'*',async route=>{if(used||!accept(route.request()))return route.fallback();used=true;const response=await route.fetch();arrived();await gate;await route.fulfill({response}).catch(()=>{});});return {seen,release};};
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records ·/}).waitFor();
 await page.locator('#annotate').click();await page.locator('#annotation-status').filter({hasText:'UNSAVED DRAFT'}).waitFor();
 await page.locator('#reason').fill('Cancelled interpretation');await page.locator('#annotation-cancel').click();if(writes.length)throw Error('CANCEL_WROTE_REVISION');
 receipt.checks.push({cancelNoMutation:'pass'});
 await page.locator('#annotate').click();await page.locator('#reason').fill('Keyboard-authored line');await page.locator('#annotation-type').selectOption('LineString');await page.locator('#annotation-coordinates').fill('2, 0\n1, 0\n0, 0');
 await page.locator('#annotation-apply').focus();await page.keyboard.press('Enter');await page.locator('#annotation-status').filter({hasText:'coordinates validated'}).waitFor();
 const firstResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/annotation');await page.locator('#annotation-save').click();const first=await(await firstResponse).json();await page.locator('#annotation-status').filter({hasText:'Saved draft annotation'}).waitFor();if(first.geometry?.type!=='LineString'||JSON.stringify(first.geometry.coordinates)!=='[[2,0],[1,0],[0,0]]'||first.revision!==0)throw Error('LINE_SAVE_FAILED');
 await page.locator('#annotation-list').selectOption(first.id);await page.locator('#annotation-status').filter({hasText:'editing revision 0'}).waitFor();await page.locator('#reason').fill('Second interpretation');const secondResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/annotation');await page.locator('#annotation-save').click();const second=await(await secondResponse).json();if(JSON.stringify(second.geometry)!==JSON.stringify(first.geometry)||second.revision!==1||second.parentRef!==first.assertionId)throw Error('REVISION_PARENT');
 await page.locator('#annotation-status').filter({hasText:'Saved draft annotation'}).waitFor();await page.locator('#annotation-list').selectOption(first.id);await page.locator('#annotation-status').filter({hasText:'editing revision 1'}).waitFor();await page.locator('#annotation-history').selectOption('0');await page.locator('#annotation-revert').click();await page.locator('#annotation-status').filter({hasText:'UNSAVED REVERT'}).waitFor();const revertedResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/annotation');await page.locator('#annotation-save').click();const reverted=await(await revertedResponse).json();if(JSON.stringify(reverted.geometry)!==JSON.stringify(first.geometry)||reverted.revision!==2||reverted.parentRef!==second.assertionId||reverted.reason!==first.reason)throw Error('REVERT_MUTATED_HISTORY');
 receipt.checks.push({coordinateKeyboardSave:'pass',parentHistory:'pass',revertNewRevision:'pass'});
 await page.locator('#annotation-status').filter({hasText:'Saved draft annotation'}).waitFor();
 await page.locator('#annotate').click();await page.locator('#annotation-type').selectOption('Polygon');await page.locator('#annotation-coordinates').fill('0, 0\n1, 1\n0, 1\n1, 0\n0, 0');await page.locator('#annotation-apply').click();await page.locator('#annotation-status').filter({hasText:'Coordinates refused'}).waitFor();if(await page.locator('#annotation-save').isEnabled())throw Error('INVALID_GEOMETRY_SAVE_ENABLED');await page.locator('#annotation-cancel').click();
 receipt.checks.push({selfIntersectionRefused:'pass'});
 await page.locator('#annotate').click();await page.locator('#reason').fill('Map-created marker');await page.locator('#annotation-draw').click();await page.locator('#map').scrollIntoViewIfNeeded();const canvas=await page.locator('#map canvas').boundingBox();await page.mouse.click(canvas.x+canvas.width*.6,canvas.y+canvas.height*.5);await page.locator('#annotation-status').filter({hasText:'reviewed geometry'}).waitFor();
 const markerResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/annotation');await page.locator('#annotation-save').click();const marker=await(await markerResponse).json();if(marker.geometry?.type!=='Point')throw Error('ACTUAL_EDITOR_POINT_FAILED');await page.locator('#annotation-status').filter({hasText:'Saved draft annotation'}).waitFor();
 receipt.checks.push({actualEditorMarker:'pass'});
 await page.locator('#annotation-list').selectOption(marker.id);await page.locator('#annotation-status').filter({hasText:'editing revision 0'}).waitFor();
 const history=await hold('/api/annotation-history',r=>new URL(r.url()).searchParams.get('id')===first.id);await page.locator('#annotation-list').selectOption(first.id);await history.seen;
 for(const id of ['annotation-save','reason','annotation-coordinates'])if(!await page.locator('#'+id).isDisabled())throw Error('DRAFT_EDITABLE_DURING_HISTORY_LOAD');history.release();await page.locator('#annotation-status').filter({hasText:'editing revision 2'}).waitFor();
 const saving=await hold('/api/annotation');await page.locator('#reason').fill('Guarded pending save');await page.locator('#annotation-save').click();await saving.seen;
 for(const id of ['reason','annotation-type','annotation-coordinates','annotation-list'])if(!await page.locator('#'+id).isDisabled())throw Error('DRAFT_INPUT_EDITABLE_DURING_SAVE');saving.release();await page.locator('#annotation-status').filter({hasText:'Saved draft annotation'}).waitFor();
 receipt.checks.push({historyLoadIsolation:'pass',pendingSaveInputsFrozen:'pass',coordinateOrderPreserved:'pass'});
 receipt.screenshot=out+'/geometry-editor.png';await page.locator('#annotation-status').scrollIntoViewIfNeeded();await page.screenshot({path:receipt.screenshot});
 const files=(await readdir(root)).filter(f=>/^[a-f0-9]{64}\.json$/.test(f));if(files.length!==5)throw Error('UNEXPECTED_REVISION_FILES');
 // An explicit view change clears unsaved geometry and its evidence links.
 await page.locator('#annotate').click();await page.locator('#reason').fill('Revoked private geometry');denied=true;
 await page.locator('#annotation-status').filter({hasText:'No authorized view available'}).waitFor();if(await page.locator('#reason').inputValue()||await page.locator('#annotation-coordinates').inputValue())throw Error('REVOKED_DRAFT_RETAINED');
 if(receipt.externalRequests.length||receipt.errors.length)throw Error('BROWSER_BOUNDARY_FAILURE');receipt.checks.push({revocationClearsDraft:'pass'});receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;if(page)await page.screenshot({path:out+'/failed-geometry-browser.png',fullPage:true}).catch(()=>{});throw e;}
finally{for(const release of releases)release();await browser?.close();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});await writeFile(out+'/geometry-browser.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));}
