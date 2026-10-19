/** One loopback origin, view-only sessions and a separate native capability.
 * No arbitrary URL, provider script, source collection, job or canonical write API.
 */
import {jsonWire} from '../../contracts/json-wire.ts';
import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile,mkdir,writeFile,rename,readdir,open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseStrict} from '../../contracts/codec.ts';
import {digest} from '../../contracts/codec.ts';
import {catalog,recipeRequest} from '../../contracts/retrieval/read-recipes.ts';
import {request as validateRead} from '../../contracts/retrieval/validate.ts';
import {reduce,annotationRevision} from '../../contracts/map-workbench/state.ts';
import {fixtureReader} from '../query-api/query.mjs';
const assets=resolve(import.meta.dirname,'../../local-results/map-workbench');
const token=()=>randomBytes(32).toString('base64url');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
async function body(req){
 if(req.headers['content-type']!=='application/json')throw Error('json-required');
 let size=0,chunks=[];for await(const b of req){size+=b.length;if(size>16384)throw Error('body-limit');chunks.push(b);}
 return parseStrict(Buffer.concat(chunks).toString('utf8'));
}
async function boundedFile(path){
 const file=await open(path,'r');try{const stat=await file.stat();if(!stat.isFile()||stat.size>16384)throw Error('view-file-budget');const bytes=Buffer.alloc(16385);const {bytesRead}=await file.read(bytes,0,bytes.length,0);if(bytesRead>16384)throw Error('view-file-budget');return parseStrict(bytes.subarray(0,bytesRead).toString('utf8'));}finally{await file.close();}
}
export function createMapServer(reader,{storageRoot=null,sessionTtlMs=900000,clock=()=>Date.now(),initialCutoff='2026-10-18T17:00:00Z',retrievalPurpose=null,readRecipes={schema:'wls.read-recipe-catalog.v1',recipes:[]}}={}){
 if(!Number.isSafeInteger(sessionTtlMs)||sessionTtlMs<1||sessionTtlMs>900000)throw Error('session-ttl');
 if(retrievalPurpose!==null&&(typeof retrievalPurpose!=='string'||!retrievalPurpose.trim()||retrievalPurpose.length>256))throw Error('retrieval-purpose');
 const recipes=catalog(readRecipes).recipes;
 const bootstrap=token(),nativeCapability=token(),sessions=new Map();let bootUsed=false;
 let state={schema:'wls.map-view.v1',session:token(),generation:0,projectionId:'unloaded',cutoff:initialCutoff,selectedId:null,selectionOrigin:'restore',seen:[],staleSelection:false,camera:{longitude:-81,latitude:43,zoom:6},layers:[]};
 let domainIds=[],projection=null,annotations=new Map(),mutations=Promise.resolve();
 const serial=fn=>{const p=mutations.then(fn);mutations=p.catch(()=>{});return p;};
 let restored=null;
 const restoreAnnotations=()=>restored??=(async()=>{
  if(!storageRoot)return;
  let files;try{files=await readdir(storageRoot);}catch(e){if(e.code==='ENOENT')return;throw e;}
  if(files.length>2048)throw Error('annotation-file-budget');
  const revisions=[];
  for(const file of files.filter(f=>/^[a-f0-9]{64}\.json$/.test(f))){
   const value=await boundedFile(resolve(storageRoot,file));
   const fields=['id','parentRevision','author','reason','geometry','frame','evidenceRefs','status'];
   const draft=Object.fromEntries(fields.map(k=>[k,value[k]]));
   const previous=value.revision===0?null:{id:value.id,revision:value.revision-1};
   const rebuilt=annotationRevision(previous,draft);
   if(JSON.stringify(rebuilt)!==JSON.stringify(value)||value.assertionId!=='sha256:'+file.slice(0,-5))throw Error('annotation-file-binding');
   revisions.push(value);
  }
  revisions.sort((a,b)=>a.revision-b.revision||a.id.localeCompare(b.id));
  const next=new Map();
  for(const value of revisions){const previous=next.get(value.id)??null;if(value.revision!==(previous?.revision??-1)+1)throw Error('annotation-history-conflict');next.set(value.id,value);}
  if(next.size>256)throw Error('annotation-budget');annotations=next;
 })();
 const server=http.createServer({maxHeaderSize:8192,requestTimeout:3000,headersTimeout:3000},async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  const send=(status,value,type='application/json')=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(type==='application/json'?jsonWire(value):value);};
  try{
   const port=req.socket.localPort,origin=`http://127.0.0.1:${port}`;
   if(req.headers.host!==`127.0.0.1:${port}`)throw Error('host-refused');
   if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.length>4096)throw Error('request-target-refused');
   const url=new URL(req.url,origin);
   if(req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')throw Error('origin-refused');
   const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript'],'/app.css':['app.css','text/css'],'/map-worker.js':['map-worker.js','text/javascript']};
   if(req.method==='GET'&&Object.hasOwn(staticFiles,url.pathname)){
    if(url.search)throw Error('static-query-refused');const [name,type]=staticFiles[url.pathname];return send(200,await readFile(resolve(assets,name)),type);
   }
   if(url.pathname==='/api/session'&&req.method==='POST'){
    if(req.headers.origin!==origin||bootUsed||!equal(req.headers['x-wls-bootstrap'],bootstrap)||sessions.size>=1)throw Error('bootstrap-refused');
    const input=await body(req);if(Object.keys(input).join(',')!=='client'||input.client!=='map-workbench')throw Error('client-refused');
    bootUsed=true;const sessionToken=token();sessions.set(sessionToken,{expiresAt:clock()+sessionTtlMs,requests:0,mutations:0,retrievalRefs:new Set(),retrievalTokens:new Map()});
    return send(200,{sessionToken,expiresAt:clock()+sessionTtlMs,capabilities:['view','draft-annotation','saved-view',...(retrievalPurpose&&typeof reader.retrieval==='function'?['retrieval-read']:[])],state});
   }
   const native=['/native/event','/native/state'].includes(url.pathname);
   if(native){if(req.headers.origin||!equal(req.headers['x-wls-native'],nativeCapability))throw Error('native-capability-refused');}
   else{
    const session=sessions.get(req.headers['x-wls-session']);if(!session||session.expiresAt<=clock())throw Error('session-expired-or-absent');
    if(++session.requests>2048||(req.method==='POST'&&++session.mutations>120))throw Error('session-request-budget');
    if(req.method==='POST'&&req.headers.origin!==origin)throw Error('mutation-origin-required');
   }
   if(projection&&reader.authorizeDelivery)await reader.authorizeDelivery(projection);
   if(req.method==='GET'&&url.pathname==='/api/state'&&!url.search){await restoreAnnotations();return send(200,{state,annotations:[...annotations.values()]});}
   if(req.method==='GET'&&url.pathname==='/native/state'&&!url.search)return send(200,{state});
   if(req.method==='GET'&&url.pathname==='/api/projection'){
    // Query and apply one revision atomically so a late request cannot overwrite
    // a more recent cutoff or native semantic event.
    const requestedGeneration=state.generation;
    const data=await reader.query(url.searchParams);await reader.authorizeDelivery?.(data);
    if(requestedGeneration!==state.generation)throw Error('stale-query-generation');
    projection=data;domainIds=data.rows.map(r=>r.id);
    for(const session of sessions.values()){session.retrievalRefs.clear();session.retrievalTokens.clear();}
    state={...state,generation:state.generation+1,product:url.searchParams.get('product')??'corridor',lastEvent:{origin:'web',action:'projection-load',requestId:'projection:'+data.id},projectionId:data.id,cutoff:data.cutoff,staleSelection:state.selectedId!==null&&!domainIds.includes(state.selectedId)};
    return send(200,{projection,state});
   }
   if(req.method==='GET'&&url.pathname==='/api/findings'&&!url.search){
    if(!projection?.admissionRef||typeof reader.findingsContext!=='function')throw Error('findings-unavailable');
    const binding=projection,generation=state.generation;
    const value=await reader.findingsContext({product:state.product,projectionRef:binding.admissionRef,cutoff:binding.cutoff});
    if(generation!==state.generation||projection!==binding)throw Error('stale-findings-generation');
    await reader.authorizeDelivery?.(value);if(Buffer.byteLength(JSON.stringify(value))>1048576)throw Error('findings-output-budget');return send(200,value);
   }
   if(req.method==='GET'&&url.pathname==='/api/analysis'&&!url.search){
    if(!projection?.admissionRef||typeof reader.analysisContext!=='function')throw Error('analysis-unavailable');
    const binding=projection,generation=state.generation;
    const value=await reader.analysisContext({product:state.product,projectionRef:binding.admissionRef,cutoff:binding.cutoff});
    if(generation!==state.generation||projection!==binding)throw Error('stale-analysis-generation');
    await reader.authorizeDelivery?.(value);if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('analysis-output-budget');return send(200,value);
   }
   if(req.method==='GET'&&url.pathname==='/api/read-recipes'&&!url.search){
    if(!retrievalPurpose||typeof reader.retrieval!=='function'||!projection?.admissionRef)throw Error('retrieval-unavailable');
    return send(200,{schema:'wls.read-recipe-view.v1',recipes:recipes.filter(r=>r.product===state.product).map(r=>({id:r.id,label:r.label,product:r.product,output_kind:r.output_kind,stages:r.intent.nodes.map(n=>n.kind)})),limitations:['Host template labels only, not evidence availability. Argument/model record references remain server-side until the requested read independently checks Ledger eligibility and current access. No analysis is executed.']});
   }
   if(req.method==='POST'&&url.pathname==='/api/retrieval'&&!url.search){
    if(!retrievalPurpose||typeof reader.retrieval!=='function'||!projection?.admissionRef)throw Error('retrieval-unavailable');
    const input=await body(req);
    const keys=Object.keys(input).sort().join(','),isRecipe=['recipeId,requestId','continuationToken,recipeId,requestId'].includes(keys);
    if(!isRecipe&&(!['requestId,text','continuationToken,requestId,text'].includes(keys)||typeof input.text!=='string'||!input.text.trim()||Buffer.byteLength(input.text)>4096)||typeof input.requestId!=='string'||!/^web-read:[a-f0-9-]{36}$/.test(input.requestId))throw Error('retrieval-read-fields');
    const generation=state.generation,binding=projection,session=sessions.get(req.headers['x-wls-session']);
    const selection=digest(isRecipe?{recipeId:input.recipeId??null}:{text:input.text});
    if(input.continuationToken!==undefined&&(typeof input.continuationToken!=='string'||Buffer.byteLength(input.continuationToken)>2048||session.retrievalTokens.get(input.continuationToken)!==input.requestId+'\0'+selection))throw Error('session-page-token-unavailable');
    const recipe=isRecipe?recipes.find(r=>r.id===input.recipeId&&r.product===state.product):null;
    if(isRecipe&&!recipe)throw Error('read-recipe-unavailable');
    const request=recipe?recipeRequest(recipe,{product:state.product,purpose:retrievalPurpose,cutoff:binding.cutoff,requestId:input.requestId,continuationToken:input.continuationToken}):{schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:input.requestId,intent:{type:'text',text:input.text},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:binding.cutoff},requested_scope:{product:state.product,purpose:retrievalPurpose,action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive-paged.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1',...(input.continuationToken===undefined?{}:{page_request:{continuation_token:input.continuationToken}})};
    validateRead(jsonWire(request));
    const abort=new AbortController();req.once('aborted',()=>abort.abort());res.once('close',()=>{if(!res.writableEnded)abort.abort();});
    const value=await reader.retrieval(jsonWire(request),{signal:abort.signal});
    if(generation!==state.generation||projection!==binding||session.expiresAt<=clock())throw Error('stale-retrieval-generation');
    await reader.authorizeDelivery?.(value);
    const adapter=value.evidence_packet_adapter;
    const refs=[...['candidate_manifest_ref','build_manifest_ref','evidence_paths_ref','exposure_manifest_ref'].map(k=>value[k]),...(value.outputs??[]).map(o=>o.ref),...(adapter?[adapter.native_packet_ref,adapter.mapping_manifest_ref,adapter.retrieval_sidecar_ref]:[])].filter(Boolean);
    if(new Set([...session.retrievalRefs,...refs]).size>128)throw Error('retrieval-reference-budget');for(const ref of refs)session.retrievalRefs.add(ref);
    if(value.page?.next_token){if(session.retrievalTokens.size>=32&&!session.retrievalTokens.has(value.page.next_token))throw Error('retrieval-token-budget');session.retrievalTokens.set(value.page.next_token,input.requestId+'\0'+selection);}
    if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('retrieval-output-budget');return send(200,value);
   }
   if(req.method==='GET'&&url.pathname==='/api/retrieval-artifact'&&[...url.searchParams.keys()].join(',')==='ref'){
    const session=sessions.get(req.headers['x-wls-session']),ref=url.searchParams.get('ref');
    if(!session.retrievalRefs.has(ref)||typeof reader.retrievalArtifact!=='function')throw Error('retrieval-artifact-unavailable');
    const generation=state.generation,binding=projection,value=await reader.retrievalArtifact(ref);
    if(generation!==state.generation||projection!==binding||session.expiresAt<=clock())throw Error('stale-retrieval-generation');await reader.authorizeDelivery?.(value);
    if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('retrieval-output-budget');return send(200,value);
   }
   if(req.method==='POST'&&['/api/event','/native/event'].includes(url.pathname)&&!url.search){
    const event=await body(req);
    if(event.origin!==(native?'native':'web'))throw Error('event-origin-binding');
    const next=reduce(state,event,domainIds);state=next;return send(200,{state});
   }
   if(req.method==='POST'&&url.pathname==='/api/annotation'&&!url.search){
    const draft=await body(req);
    await restoreAnnotations();
    const result=await serial(async()=>{
     const previous=annotations.get(draft.id)??null,result=annotationRevision(previous,draft);
     if(!previous&&annotations.size>=256)throw Error('annotation-budget');
     if(storageRoot){await mkdir(storageRoot,{recursive:true,mode:0o700});
      const path=resolve(storageRoot,result.assertionId.slice(7)+'.json');await writeFile(path,jsonWire(result),{flag:'wx',mode:0o600});}
     annotations.set(result.id,result);return result;
    });return send(200,result);
   }
   if(url.pathname==='/api/saved-view'&&!url.search){
    if(!storageRoot)throw Error('persistent-view-storage-unbound');
    if(req.method==='POST'){
     const input=await body(req);if(Object.keys(input).join(',')!=='projectionId'||input.projectionId!==projection?.id)throw Error('saved-projection-binding');
     const saved={schema:'wls.map-saved-view.v1',state,projectionRef:projection.admissionRef??null,dataMode:projection.dataMode,readOnly:true};
     await serial(async()=>{await mkdir(storageRoot,{recursive:true,mode:0o700});await writeFile(resolve(storageRoot,'saved-view.tmp'),jsonWire(saved),{mode:0o600});await rename(resolve(storageRoot,'saved-view.tmp'),resolve(storageRoot,'saved-view.json'));});
     return send(200,saved);
    }
    if(req.method==='GET')return send(200,await boundedFile(resolve(storageRoot,'saved-view.json')));
   }
   throw Error('route-or-capability-not-registered');
  }catch(error){if(error.code==='rights-blocked'){projection=null;domainIds=[];for(const s of sessions.values()){s.retrievalRefs.clear();s.retrievalTokens.clear();}state={...state,projectionId:'unavailable',selectedId:null,staleSelection:true,generation:state.generation+1};return send(403,{schema:'wls.map-error.v1',status:'refused',code:'access-revoked',retryable:false});}send(400,{schema:'wls.map-error.v1',status:'refused',code:error.message?.match(/^[a-z][a-z0-9_-]{0,80}$/)?error.message:'request-unavailable',retryable:false});}
 });
 return {server,bootstrap,nativeCapability,resetSession(){sessions.clear();state={...state,session:token(),generation:state.generation+1,seen:[]};},state:()=>structuredClone(state)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(await readFile(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 const app=createMapServer(reader,{storageRoot:resolve('local-results/map-state')});
 app.server.listen(8174,'127.0.0.1',async()=>{
  await mkdir('local-results/map-state',{recursive:true,mode:0o700});
  await writeFile('local-results/map-state/native-capability.json',JSON.stringify({origin:'http://127.0.0.1:8174',capability:app.nativeCapability}),{mode:0o600});
  console.log('Open local workbench: http://127.0.0.1:8174/#bootstrap='+app.bootstrap);
 });
}
