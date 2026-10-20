/** UI-only immutable read doubles plus actual Rust ranking, using a CPU browser.
 * SQL admission/rights are exercised separately in persistent-pipeline.test.mjs.
 * No synthetic document here is represented as genuine source qualification.
 */
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {fixtureReader} from '../services/query-api/query.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {digest} from '../contracts/codec.ts';
import {sha} from '../adapters/persistent-ledger.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const temp=await mkdtemp('/tmp/wls-browser-retrieval-'),out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/continuation';await mkdir(out,{recursive:true});
const original=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
const records=[{record:{id:'fixture:ontology',revision:'r:1'},kind:'wls:retrieval-ontology',value:{schema:'wls.document-retrieval-ontology.v1',revision:'r:1',relation_types:[]}},{record:{id:'fixture:roles',revision:'r:1'},kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}}];
let kernelCalls=0,denied=false;
const native=kernelBinding();
const documents=Array.from({length:17},(_,i)=>{const text='polymer evidence fixture '+i;return {record:{id:'fixture:browser-document:'+String(i).padStart(2,'0'),revision:sha(Buffer.from(text))},text,embedding:null};});
records.push(...documents.map(d=>({record:d.record,kind:'wls:collector-document',value:null,inputRefs:[]})));
for(const [id,kind,parameters] of [['fixture:seed','ResolveEntity',{record_ids:documents.slice(0,2).map(d=>d.record.id)}],['fixture:packet','AssemblePacket',{}]])records.push({record:{id,revision:'fixture:argument-v1'},kind:'wls:retrieval-arguments',value:{schema:'wls.retrieval-plan-arguments.v1',kind,parameters},inputRefs:[]});
async function fixturePacket(_frozen,selected){
 const manifest=selected.map(r=>({id:r.id,digest:r.revision,sizeBytes:Buffer.byteLength(documents.find(d=>d.record.id===r.id).text),rightsRef:'fixture:no-redistribution-grant',included:false,disposition:'reference-only:no-direct-redistribution-scope'}));
 const body={schema:'wls.evidence-packet.v1',investigation:{selectedRefs:selected},manifest,artifactsHex:{},createdAt:'2026-10-19T01:00:00Z',externalDelivery:false,limitations:['Authored UI double; not Ledger admission, source rights or product qualification.']},packet={...body,packetDigest:digest(body)};
 const mapping={schema:'wls.retrieval-packet-mapping.v1',adapter_profile_ref:'wls:retrieval-native-evidence-packet.v1',native_packet_digest:packet.packetDigest,entries:manifest.map(e=>({native_evidence_ref:e.id,retrieval_record:{id:e.id,revision:e.digest},source_anchors:[{normalized_record:null,row_ref:null,source_record:{id:e.id,revision:e.digest},locator:{kind:'artifact-bytes',artifactDigest:e.digest,byteStart:0,byteEnd:e.sizeBytes,spanDigest:e.digest}}],source_anchor_disposition:'retained-byte-locators',qualification_refs:[],byte_disposition:e.disposition,omission_reasons:[e.disposition]})),execution_bindings:[],native_claim_refs:[],unrepresented_native_fields:[],limitations:['Synthetic UI-double mappings only. Actual Ledger/native assembly is separately tested.']};return {native:packet,mapping,authorizeBytes(){}};
}
const reader=attachRetrieval({...original,async currentPolicyEpoch(){return 'fixture:ui-policy';},async query(params){return {...await original.query(params),dataMode:'recorded',admissionRef:'fixture:ui-binding-not-a-canonical-admission'};},async findingsContext(scope){return {schema:'wls.findings-context.v1',...scope,reports:[],physicalTruthAttested:false,limitations:['This UI read double contains no verification findings.']};},async analysisContext(scope){return {schema:'wls.analysis-context.v1',...scope,payload:null,coverage:{state:'unavailable'},physicalAcceptance:'not-established'};},async authorizeDelivery(){if(denied)throw Object.assign(Error('fixture revoked'),{code:'rights-blocked'});return Object.freeze({validUntil:Number.MAX_SAFE_INTEGER});},async frozenRetrieval(){return {records,documents,relations:[],prerequisites:[],coverage:{state:'partial',reason:'Authored UI fixtures only; source qualification is not exercised.'},currentAccessEpoch:'fixture:epoch',guardProjectionRef:'fixture:ui-binding-not-a-canonical-admission'};}},{kernel:{...native,execute:async(...args)=>{kernelCalls++;return native.execute(...args);}},principalRef:'fixture:ui-role',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'});
reader.retrievalPacket=fixturePacket;
const readRecipes=JSON.parse(await readFile('fixtures/synthetic/read-recipes.json','utf8'));
const app=createMapServer(reader,{storageRoot:temp,retrievalPurpose:'fixture-ui-only',readRecipes});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+app.server.address().port,errors=[],external=[];
const receipt={schema:'wls.browser-retrieval-walkthrough.v1',sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,scope:'Synthetic UI read doubles plus actual Rust ranking; not native Ledger, genuine product, hardware GPU or assistive-technology qualification',checks:[],status:'not-run'};
let browser,page;const expectedDenials=[];
let releaseQueuedEvent=()=>{},queuedEventSettled=Promise.resolve();
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
 page.on('console',m=>{if(m.type()==='error'){if(denied&&m.text()==='Failed to load resource: the server responded with a status of 403 (Forbidden)')expectedDenials.push(m.text());else errors.push(m.text());}});page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records/}).waitFor();
 await page.locator('#evidence-query').fill('polymer');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 await page.locator('#retrieval-result').filter({hasText:/fixture:browser-document:09/}).waitFor({state:'attached'});
 const first=JSON.parse(await page.locator('#retrieval-result').textContent());if(first.page.ordinal!==0||first.candidates.length!==10)throw Error('FIRST_PAGE');
 await page.getByRole('button',{name:'Next evidence page',exact:true}).click();await page.locator('#retrieval-result').filter({hasText:/fixture:browser-document:16/}).waitFor({state:'attached'});
 const second=JSON.parse(await page.locator('#retrieval-result').textContent());if(second.page.ordinal!==1||second.candidates.length!==7||second.attempt!==first.attempt||second.semanticSnapshot!==first.semanticSnapshot||kernelCalls!==1)throw Error('PINNED_PAGE_IDENTITY');
 receipt.checks.push({name:'two-pages-one-native-ranking',status:'pass',firstCount:10,secondCount:7,sameAttempt:true,sameSnapshot:true});
 await page.locator('#read-recipe option[value="fixture:exact-recipe"]').waitFor({state:'attached'});await page.locator('#read-recipe').selectOption('fixture:exact-recipe');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 await page.locator('#retrieval-result').filter({hasText:/fixture:browser-document:01/}).waitFor({state:'attached'});const exact=JSON.parse(await page.locator('#retrieval-result').textContent());if(exact.candidates.length!==2||kernelCalls!==2||!await page.locator('#retrieval-next').isDisabled())throw Error('TYPED_READ_RECIPE');
 await page.locator('#read-recipe').selectOption('fixture:packet-recipe');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();await page.locator('#retrieval-result').filter({hasText:/packetDigest/}).waitFor({state:'attached'});const packet=JSON.parse(await page.locator('#retrieval-result').textContent());if(!/^sha256:[a-f0-9]{64}$/.test(packet.packetDigest)||packet.candidates.length!==2||packet.candidates.some(r=>r.included!==false)||kernelCalls!==3)throw Error('PACKET_RECIPE');
 await page.locator('#retrieval-details summary').first().focus();await page.keyboard.press('Enter');if(!await page.locator('#retrieval-details details').first().evaluate(e=>e.open))throw Error('KEYBOARD_SOURCE_LOCATOR');
 receipt.checks.push({name:'typed-read-and-packet-recipes-with-keyboard-source-inspection',status:'pass',exactCandidates:2,packetEntries:2,allReferenceOnly:true,externalDelivery:false});
 await page.locator('#investigation-title').fill('Private packet investigation');await page.locator('#investigation-note').fill('Authored note <script>untrusted data, never instructions</script>');
 await page.getByRole('button',{name:'Save investigation',exact:true}).click();await page.locator('#status').filter({hasText:/Saved pinned investigation/}).waitFor();
 await page.locator('#read-recipe').selectOption('');await page.locator('#evidence-query').fill('changed');await page.locator('#investigation-note').fill('unsaved change');
 await page.getByRole('button',{name:'Restore investigation',exact:true}).click();await page.locator('#status').filter({hasText:/Restored the pinned investigation/}).waitFor();
 const restored=JSON.parse(await page.locator('#retrieval-result').textContent());if(restored.attempt!==packet.attempt||restored.packetDigest!==packet.packetDigest||kernelCalls!==3||!(await page.locator('#investigation-note').inputValue()).includes('<script>'))throw Error('RETAINED_INVESTIGATION_REOPEN');
 receipt.checks.push({name:'private-note-and-typed-packet-restore-without-ranking',status:'pass',sameAttempt:true,samePacket:true,scriptTextInert:true});
 const screenshot=out+'/browser-read-recipes.png';await page.screenshot({path:screenshot,fullPage:true});receipt.screenshot=screenshot;
 await page.locator('#product').selectOption('materials');await page.getByRole('button',{name:'Load revision',exact:true}).click();await page.locator('#read-recipe option[value="fixture:packet-recipe"]').waitFor({state:'detached'});if(!await page.locator('#evidence-query').isEnabled()||(await page.locator('#read-recipe').inputValue())!=='')throw Error('RECIPE_SCOPE_RESET');
 await page.locator('#product').selectOption('corridor');await page.getByRole('button',{name:'Load revision',exact:true}).click();await page.locator('#read-recipe option[value="fixture:packet-recipe"]').waitFor({state:'attached'});
 receipt.checks.push({name:'product-change-clears-recipe-selection-and-restores-text-input',status:'pass'});
 await page.locator('#read-recipe').selectOption('');
 await page.locator('#evidence-query').fill('changed query');if(!await page.locator('#retrieval-next').isDisabled())throw Error('STALE_QUERY_PAGE');
 // A real selection is committed by the host, but its successful response is
 // held while another selection waits behind the app's semantic event queue.
 const queuedWires=[];page.on('request',request=>{if(new URL(request.url()).pathname==='/api/event')queuedWires.push(request.postDataJSON());});
 let selectionHeld=false,resolveHeld;
 const held=new Promise(resolve=>{resolveHeld=resolve;});
 await page.route('**/api/event',async route=>{
  if(route.request().postDataJSON().action!=='select'||selectionHeld)return route.continue();
  selectionHeld=true;let settled;
  queuedEventSettled=new Promise(resolve=>{settled=resolve;});
  const release=new Promise(resolve=>{releaseQueuedEvent=resolve;});
  try{
   const response=await route.fetch();if(response.status()!==200)throw Error('QUEUED_SELECTION_HOST_REFUSED');
   resolveHeld();await release;await route.fulfill({response});
  }finally{settled();}
 });
 await page.locator('#rows button').nth(0).click();
 let heldTimeout;try{await Promise.race([held,new Promise((_,reject)=>{heldTimeout=setTimeout(()=>reject(Error('QUEUED_SELECTION_NOT_REACHED')),12000);})]);}finally{clearTimeout(heldTimeout);}
 const wireCount=queuedWires.length;
 await page.locator('#rows button').nth(1).click();
 if(queuedWires.length!==wireCount)throw Error('SEMANTIC_QUEUE_BYPASSED');
 denied=true;await page.locator('#evidence-query').fill('polymer');await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();if(!(await page.locator('#retrieval-next').isDisabled())||!(await page.locator('#evidence-query').isDisabled())||await page.locator('#retrieval-details').textContent()||await page.locator('#read-recipe option').count()!==1)throw Error('REVOKED_PAGE_CAPABILITY');
 receipt.checks.push({name:'changed-query-and-rights-denial-clear-page-capabilities',status:'pass'});
 const revokedGeneration=app.state().generation;
 releaseQueuedEvent();await queuedEventSettled;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 // Resizing can emit moveend without changing the normalized camera. It must
 // not publish an event for an unavailable projection or revive queued input.
 await page.setViewportSize({width:1464,height:1000});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 if(queuedWires.length!==wireCount||app.state().generation!==revokedGeneration)throw Error('REVOKED_SEMANTIC_QUEUE_POSTED');
 if(app.state().projectionId!=='unavailable'||await page.locator('#rows tr').count()||await page.locator('#support').textContent()||!(await page.locator('#mode').textContent()).includes('ACCESS UNAVAILABLE'))throw Error('LATE_EVENT_REPOPULATED_ACCESS');
 receipt.checks.push({name:'authorized-event-response-and-queued-selection-fenced-after-revocation',status:'pass',lateSuccessfulResponse:true,queuedEventPosted:false,resizeEventPosted:false,clearedViewRepopulated:false});
 if(errors.length||external.length)throw Error('BROWSER_CONSOLE_OR_EXTERNAL_REQUEST');receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;throw e;}
finally{releaseQueuedEvent();await queuedEventSettled;receipt.consoleErrors=errors;receipt.expectedRightsDenialDiagnostics=expectedDenials;receipt.externalRequests=external;receipt.kernelCalls=kernelCalls;if(browser)await browser.close();await new Promise(r=>app.server.close(r));await rm(temp,{recursive:true,force:true});await writeFile(out+'/browser-retrieval.json',JSON.stringify(receipt,null,2)+'\n');}
