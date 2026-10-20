/** Authored UI/read/rights doubles plus actual Rust typed graph execution.
 * Does not represent real relationship adjudication or native Ledger admission. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
const {chromium}=await import(process.env.WLS_PLAYWRIGHT_MODULE??'playwright');
const executable=process.env.WLS_CHROMIUM_EXECUTABLE;if(!executable)throw Error('EXPLICIT_CPU_BROWSER_EXECUTABLE_REQUIRED');
const out=process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/graph-paths';await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-graph-browser-');
const base=fixtureReader(await readFile('fixtures/synthetic/investigations.json','utf8'));
const hostile='fixture:<img src=x onerror=alert(1)>',ids=Array.from({length:19},(_,i)=>i===0?hostile:'fixture:node:'+i);
const ref=id=>({id,revision:'revision:'+id});
const documents=[...ids,'fixture:root','fixture:b','fixture:c','fixture:d'].map(id=>({record:ref(id),text:'Author-created graph observation '+id,embedding:null}));
const relations=ids.map((id,i)=>({record:ref('fixture:edge:'+i),source:ref(id),target:ref('fixture:root'),relation_type:'fixture-supports'}));
for(const [source,target] of [['fixture:b',hostile],['fixture:c','fixture:b'],['fixture:d','fixture:c']])relations.push({record:ref('fixture:edge:'+source),source:ref(source),target:ref(target),relation_type:'fixture-supports'});
const records=[
 {record:ref('fixture:ontology'),kind:'wls:retrieval-ontology',value:{schema:'wls.domain-retrieval-ontology.v1',revision:'fixture:ontology-v1',relation_types:[{id:'fixture-supports',source_types:['fixture-node'],target_types:['fixture-node']}]}},
 {record:ref('fixture:roles'),kind:'wls:dependency-role-registry',value:{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','execution-input','extracted-from','model-input'].map(k=>[k,{world_valid_required:false}]))}},
 ...documents.map(d=>({record:d.record,kind:'wls:domain-node',value:{fixture:true},inputRefs:[]})),
 ...relations.map(r=>({record:r.record,kind:'wls:domain-relation',value:{fixture:true},inputRefs:[]})),
];
for(const [id,kind,parameters] of [
 ['fixture:seed','ResolveEntity',{record_ids:['fixture:root']}],
 ['fixture:expand','Expand',{transitions:Array.from({length:4},(_,i)=>({from:i,to:i+1,relation_type:'fixture-supports',reverse:true})),accepting:[1,2,3,4]}],
])records.push({record:ref(id),kind:'wls:retrieval-arguments',value:{schema:'wls.retrieval-plan-arguments.v1',kind,parameters},inputRefs:[]});
const recipe={id:'fixture:graph-recipe',label:'Retained graph fixture',product:'corridor',contract_profile_ref:'wls:retrieval-cpu.v1',intent:{type:'typed_plan',ast_profile_ref:'wls:retrieval-read-ast.v1',nodes:[{node_id:'seed',kind:'ResolveEntity',input_refs:[],arguments_ref:'fixture:seed'},{node_id:'paths',kind:'Expand',input_refs:['seed'],arguments_ref:'fixture:expand'}]},relation_type_refs:['fixture-supports'],analytical_operation_refs:[],model_profile_ref:null,output_kind:'graph_view',budget_profile_ref:'wls:interactive.v1'};
let denied=false,kernelCalls=0;const native=kernelBinding(),nativeOutputs=[];
const reader=attachRetrieval({...base,
 async query(params){return {...await base.query(params),dataMode:'recorded',admissionRef:'fixture:ui-binding-not-admission'};},
 async currentPolicyEpoch(){return 'fixture:graph-policy';},
 async findingsContext(scope){return {schema:'wls.findings-context.v1',...scope,reports:[],physicalTruthAttested:false,limitations:['Author-created UI fixture with no verification findings.']};},
 async analysisContext(scope){return {schema:'wls.analysis-context.v1',...scope,payload:null,coverage:{state:'unavailable'},physicalAcceptance:'not-established'};},
 async authorizeDelivery(){if(denied)throw Object.assign(Error('fixture revoked'),{code:'rights-blocked'});return {validUntil:Number.MAX_SAFE_INTEGER};},
 async frozenRetrieval(){return {records,documents,relations,domainNodes:documents.map(d=>({record:d.record,nodeType:'fixture-node'})),prerequisites:[],coverage:{state:'partial',reason:'Author-created UI doubles; not source qualification.'},currentAccessEpoch:'fixture:graph-policy',guardProjectionRef:'fixture:ui-binding-not-admission'};},
},{kernel:{...native,execute:async(...args)=>{kernelCalls++;const value=await native.execute(...args);nativeOutputs.push(value);return value;}},principalRef:'fixture:graph-role',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'});
const app=createMapServer(reader,{storageRoot:root,retrievalPurpose:'fixture-graph-inspection',readRecipes:{schema:'wls.read-recipe-catalog.v1',recipes:[recipe]}});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
const receipt={schema:'wls.graph-path-browser-check.v1',status:'running',sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision,scope:'Author-created read/rights doubles and actual Rust typed graph kernel; not native Ledger, genuine relationship, production, physical GPU or named assistive-technology acceptance.',checks:[],errors:[],externalRequests:[],consoleErrors:[],httpErrors:[]};
let browser,page,release=()=>{},settled=Promise.resolve();
try{
 browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 receipt.browser=browser.version();receipt.binarySha256=createHash('sha256').update(await readFile(executable)).digest('hex');
 page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});page.setDefaultTimeout(15000);
 page.on('pageerror',e=>receipt.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')receipt.consoleErrors.push({text:m.text(),expected:denied&&m.text()==='Failed to load resource: the server responded with a status of 403 (Forbidden)'});});
 page.on('response',r=>{if(r.status()>=400){const path=new URL(r.url()).pathname;receipt.httpErrors.push({path,status:r.status(),expected:r.status()===400&&path==='/api/state'||denied&&r.status()===403&&['/api/event','/api/projection','/api/state','/api/retrieval','/api/retrieval-artifact'].includes(path)});}});
 await page.route('**/*',route=>{const u=route.request().url();if(!u.startsWith(origin+'/')&&!u.startsWith('blob:')&&!u.startsWith('data:')){receipt.externalRequests.push(u);return route.abort();}return route.continue();});
 await page.goto(origin+'/#bootstrap='+app.bootstrap);await page.locator('#status').filter({hasText:/records/}).waitFor();
 await page.locator('#read-recipe option[value="fixture:graph-recipe"]').waitFor({state:'attached'});
 await page.locator('#read-recipe').selectOption(recipe.id);await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
 const panel=page.getByRole('region',{name:'Retained graph paths'});await panel.waitFor();
 await panel.getByLabel('Path stage').selectOption('1');
 if(!(await panel.textContent()).includes('partial · Paths 1–16 of 21')||await panel.locator('details').count()!==16||kernelCalls!==1)throw Error('PATH_PAGE_BOUND_OR_PARTIAL_LOST');
 const first=panel.locator('summary').first();await first.focus();await page.keyboard.press('Enter');
 const exact=await panel.locator('details').first().locator('tbody tr').allTextContents();
 const expected=nativeOutputs[0].plan.stages[1].evidence_paths[0];
 if(!exact[0].includes(expected.records[0].id)||!exact[0].includes(expected.records[0].revision)||!exact[0].includes(expected.edges[0].revision)||!exact[1].includes(expected.records[1].id))throw Error('EXACT_REVERSE_PATH_CHANGED');
 if(await panel.locator('img,script,a').count()||!(await panel.textContent()).includes('inferred/adjudicated status are not included'))throw Error('HOSTILE_TEXT_OR_INFERRED_SEMANTICS');
 receipt.checks.push({actualRustReversePaths:'pass',partialFrontier:'pass',exactRecordAndEdgeRevisions:'pass',keyboardDisclosure:'pass',inertHostileIdentity:'pass',shown:16,total:21});
 await panel.getByRole('button',{name:'Next path page',exact:true}).focus();await page.keyboard.press('Enter');
 if(!(await panel.textContent()).includes('Paths 17–21 of 21')||await panel.locator('details').count()!==5||!await panel.getByRole('button',{name:'Next path page',exact:true}).isDisabled()||kernelCalls!==1||!await panel.getByRole('button',{name:'Previous path page',exact:true}).evaluate(b=>b===document.activeElement))throw Error('PATH_LOCAL_PAGINATION');
 await panel.getByLabel('Path stage').selectOption('0');if(!(await panel.textContent()).includes('does not establish absence of relationships')||await panel.locator('details').count())throw Error('EMPTY_STAGE_FALSE_NEGATIVE');
 await panel.getByLabel('Path stage').selectOption('1');if(!(await panel.textContent()).includes('Paths 1–16 of 21'))throw Error('STAGE_PAGE_RESET');
 receipt.checks.push({localPaginationNoKernelCall:'pass',terminalPageKeyboardFocus:'pass',emptyStageNotRelationshipAbsence:'pass',stageSelectionResetsPage:'pass'});
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 await panel.locator('summary').first().focus();await page.keyboard.press('Enter');await panel.scrollIntoViewIfNeeded();
 if(await panel.locator('table').first().isVisible()||!await panel.locator('.graph-path-steps').first().isVisible()||!(await panel.locator('.graph-path-steps').first().textContent()).includes(expected.edges[0].revision))throw Error('NARROW_STRUCTURED_PATH_MISSING');
 const dimensions=await panel.evaluate(node=>({client:node.clientWidth,scroll:node.scrollWidth,page:document.documentElement.scrollWidth,viewport:innerWidth}));
 if(dimensions.scroll>dimensions.client+1||dimensions.page>dimensions.viewport+1)throw Error('NARROW_PATH_OVERFLOW');
 receipt.screenshot=out+'/graph-paths-forced-colors.png';await panel.screenshot({path:receipt.screenshot});receipt.checks.push({narrowForcedColors:'pass',dimensions,scope:'CPU emulation; no physical or named AT acceptance.'});
 // Hold the actual, already authorized artifact reply. A new read selection
 // must discard it. Then repeat while current permission is revoked.
 async function hold(){
  let arrived,done,used=false;const seen=new Promise(r=>arrived=r);settled=new Promise(r=>done=r);const gate=new Promise(r=>release=r);
  await page.route('**/api/retrieval-artifact?*',async route=>{
   if(used)return route.fallback();used=true;try{const response=await route.fetch();if(!response.ok())throw Error('ARTIFACT_HOLD_REFUSED');arrived();await gate;await route.fulfill({response}).catch(()=>{});}finally{done();}
  });
  await page.getByRole('button',{name:'Search pinned evidence',exact:true}).click();
  let timer;try{await Promise.race([seen,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('ARTIFACT_HOLD_TIMEOUT')),15000))]);}finally{clearTimeout(timer);}
 }
 await hold();await page.locator('#read-recipe').selectOption('');release();await settled;
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 if(await page.locator('#retrieval-details').textContent())throw Error('LATE_PATH_AFTER_READ_CHANGE');
 receipt.checks.push({lateAuthorizedArtifactAfterReadChange:'suppressed'});
 await page.locator('#read-recipe').selectOption(recipe.id);await hold();denied=true;
 await page.getByRole('button',{name:'Load revision',exact:true}).click();await page.locator('#mode').filter({hasText:'ACCESS UNAVAILABLE'}).waitFor();
 release();await settled;await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 if(await page.locator('#retrieval-details').textContent()||await page.locator('#rows tr').count())throw Error('REVOKED_PATH_REPOPULATED');
 receipt.checks.push({accessLossClearsPaths:'pass',lateAuthorizedArtifactAfterRevocation:'suppressed',kernelCalls});
 const startup=receipt.httpErrors.filter(e=>e.status===400&&e.path==='/api/state');
 const consoleStartup=receipt.consoleErrors.filter(e=>e.text==='Failed to load resource: the server responded with a status of 400 (Bad Request)');
 if(startup.length===1&&consoleStartup.length===1)consoleStartup[0].expected=true;
 if(receipt.errors.length||receipt.externalRequests.length||receipt.httpErrors.some(e=>!e.expected)||receipt.consoleErrors.some(e=>!e.expected))throw Error('BROWSER_ERROR_OR_EXTERNAL_REQUEST');
 receipt.status='pass';
}catch(e){receipt.status='fail';receipt.failure=e.message;throw e;}
finally{release();await settled;receipt.kernelCalls=kernelCalls;if(browser)await browser.close();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});await writeFile(out+'/graph-paths-browser.json',JSON.stringify(receipt,null,2)+'\n');}
