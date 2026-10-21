/** One loopback origin, view-only sessions and a separate native capability.
 * No arbitrary URL, provider script, source collection, job or canonical write API.
 */
import {jsonWire} from '../../contracts/json-wire.ts';
import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {readFile,mkdir,writeFile,rename,readdir,open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseStrict} from '../../contracts/codec.ts';
import {digest} from '../../contracts/codec.ts';
import {catalog,recipeRequest} from '../../contracts/retrieval/read-recipes.ts';
import {request as validateRead} from '../../contracts/retrieval/validate.ts';
import {reduce,annotationRevision} from '../../contracts/map-workbench/state.ts';
import {fixtureReader,QueryError} from '../query-api/query.mjs';
import {savedInvestigation,publicSaved,narrative,writeSaved} from './saved-investigation.mjs';
import {readNarrative,reviseNarrative} from './narratives.mjs';
import {layerRegistry,projectionBinding,currentPresentation,authorizePair} from './layers.mjs';
import {mapTime} from '../../contracts/map-workbench/time.ts';
import {domainGraph,graphRecord} from '../../contracts/map-workbench/domain-graph.ts';
import {scientificHistory,scientificDetail} from '../../contracts/map-workbench/scientific.ts';
import {pinScientific,verifySavedScientific} from '../../contracts/map-workbench/saved-scientific.ts';
import {pinGraph,verifySavedGraph,withGraphReview} from '../../contracts/map-workbench/saved-graph.ts';
import {AnnotationStore} from './annotations.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
import {createAssetTransport,AssetTransportError} from './assets.mjs';
import {sendAssetResponse} from './asset-http.mjs';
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
/** Request-local permission horizon. This is not a cache or a new grant. */
function deliveryHorizon(){
 let permit=deliveryPermit();
 return Object.freeze({
  add(value){
   // Synthetic fixture adapters may omit rights permits. Recorded projection
   // scopes and recorded reader wrappers require their finite Ledger horizon.
   // Compute before assignment: an unavailable narrative step cannot poison
   // the surviving steps' accumulator when its failure is handled locally.
   permit=value===undefined?deliveryPermit(permit):deliveryPermit(permit,value);
  },
  check(){deliveryPermit(permit);},
  permit(){return deliveryPermit(permit);},
 });
}
export function createMapServer(reader,{storageRoot=null,sessionTtlMs=900000,clock=()=>Date.now(),initialCutoff='2026-10-18T17:00:00Z',retrievalPurpose=null,spatialAssetPurpose=null,readRecipes={schema:'wls.read-recipe-catalog.v1',recipes:[]},enableNarratives=false}={}){
 if(!Number.isSafeInteger(sessionTtlMs)||sessionTtlMs<1||sessionTtlMs>900000)throw Error('session-ttl');
 if(retrievalPurpose!==null&&(typeof retrievalPurpose!=='string'||!retrievalPurpose.trim()||retrievalPurpose.length>256))throw Error('retrieval-purpose');
 if(spatialAssetPurpose!==null&&(typeof spatialAssetPurpose!=='string'||!spatialAssetPurpose.trim()||spatialAssetPurpose.length>256||spatialAssetPurpose.includes('\0')))throw Error('asset-purpose');
 const recipes=catalog(readRecipes).recipes;
 const bootstrap=token(),nativeCapability=token(),sessions=new Map();let bootUsed=false;
 let state={schema:'wls.map-view.v1',session:token(),generation:0,projectionId:'unloaded',cutoff:initialCutoff,selectedId:null,selectionOrigin:'restore',seen:[],staleSelection:false,camera:{longitude:-81,latitude:43,zoom:6},layers:[]};
 let domainIds=[],projection=null,comparisonProjection=null,annotations=new Map(),mutations=Promise.resolve();
 const spatialAssets=spatialAssetPurpose!==null&&reader.hasSpatialAssetPins===true;
 if(spatialAssets&&['spatialAssetChoices','spatialAssetContext','authorizeSpatialAsset','spatialAssetBytes'].some(key=>typeof reader[key]!=='function'))throw Error('asset-reader-unavailable');
 const assetTransport=spatialAssets?createAssetTransport({
  wallClock:clock,
  inspectContext(context){
   context.check();
   return {session:context.session,expiresAt:context.session.expiresAt,scope:context.scope};
  },
  async resolve(context,ref,options){
   const value=await reader.spatialAssetContext({current:context.binding,comparison:context.comparison,purpose:spatialAssetPurpose},ref,options);
   if(digest(value.scope)!==digest(context.scope))throw new AssetTransportError('asset-view-unavailable',410);
   return {descriptor:value.descriptor,authorization:value.authorization};
  },
  listChoices:(context,options)=>reader.spatialAssetChoices(
   {current:context.binding,comparison:context.comparison,purpose:spatialAssetPurpose},options),
  authorize:(context,descriptor,key,options)=>reader.authorizeSpatialAsset(context.scope,descriptor,key,options),
  readBytes:(context,descriptor,key,options)=>reader.spatialAssetBytes(context.scope,descriptor,key,options),
  send:sendAssetResponse,
 }):null;
 const serial=fn=>{const p=mutations.then(fn);mutations=p.catch(()=>{});return p;};
 const annotationStore=new AnnotationStore(storageRoot);
 const restoreAnnotations=async()=>{await annotationStore.refresh();annotations=annotationStore.heads;};
 const annotationVisible=(a,p=projection,product=state.product)=>a.evidenceRefs.every(ref=>p&&p.rows.some(row=>row.id===ref))&&(a.schema==='wls.annotation-draft.v1'||jsonWire(a.view)===jsonWire(projectionBinding(p,product)));
 const authorizeAnnotation=async(a,authorization)=>{
  if(!a)return;
  if(a.schema==='wls.annotation-draft.v2'){
   const v=a.view,p=await reader.query(new URLSearchParams({product:v.product,cutoff:v.cutoff,snapshot:v.projectionId,limit:'100'}));
   if(jsonWire(projectionBinding(p,v.product))!==jsonWire(v)||p.nextCursor||!annotationVisible(a,p,v.product))throw Error('annotation_context_unavailable');
   authorization.add(await reader.authorizeDelivery?.(p));
  }else if(!annotationVisible(a))throw Error('annotation_context_unavailable');
 };
 const issueRefs=(session,value)=>{
  const adapter=value.evidence_packet_adapter;
  const refs=[...['candidate_manifest_ref','build_manifest_ref','evidence_paths_ref','exposure_manifest_ref'].map(k=>value[k]),...(value.outputs??[]).map(o=>o.ref),...(adapter?[adapter.native_packet_ref,adapter.mapping_manifest_ref,adapter.retrieval_sidecar_ref]:[])].filter(Boolean);
  if(new Set([...session.retrievalRefs,...refs]).size>128)throw Error('retrieval-reference-budget');for(const ref of refs)session.retrievalRefs.add(ref);
 };
 const savedCheck=(options={})=>{
  if(options.signal?.aborted)throw Error('cancelled');
  if(options.deadline!==undefined&&performance.now()>=options.deadline)throw Error('saved-view-time-budget');
 };
 const authorizeSaved=async(checked,authorization,options={})=>{
  savedCheck(options);authorization.add(await authorizePair(reader,checked.projection,checked.comparisonProjection,options));
  for(const value of [checked.result,checked.scientific?.detail,checked.scientific?.history,checked.graph?.graph,checked.graph?.detail])
   if(value)authorization.add(await reader.authorizeDelivery(value,options));
  savedCheck(options);authorization.check();
 };
 const reopenScience=async(saved,p,authorization,options={})=>{
  if(!saved)return null;
  if(reader.hasScientificPins!==true||typeof reader.scientificContext!=='function'||typeof reader.authorizeDelivery!=='function')throw Error('saved-scientific-unavailable');
  savedCheck(options);
  const scope={product:saved.scope.product,projectionRef:p.admissionRef,cutoff:p.cutoff,inputCutoff:p.inputCutoff};
  const args={product:scope.product,projectionRef:scope.projectionRef,cutoff:scope.cutoff};
  const detail=await reader.scientificContext({...args,ref:saved.entry.occurrenceRef},options);
  const history=await reader.scientificContext(args,options);
  verifySavedScientific(saved,history,detail,scope);
  authorization.add(await reader.authorizeDelivery(detail,options));
  authorization.add(await reader.authorizeDelivery(history,options));savedCheck(options);
  return {history,detail};
 };
 const reopenGraph=async(saved,p,authorization,options={})=>{
  if(!saved)return null;
  if(reader.hasDomainGraphPins!==true||typeof reader.domainContext!=='function'||typeof reader.authorizeDelivery!=='function')throw Error('saved-graph-unavailable');
  savedCheck(options);
  const scope={product:saved.scope.product,projectionRef:p.admissionRef,cutoff:p.cutoff,inputCutoff:p.inputCutoff};
  const args={product:scope.product,projectionRef:scope.projectionRef,cutoff:scope.cutoff};
  const original=await reader.domainContext(args,options);
  savedCheck(options);
  const detail=await reader.domainContext({...args,ref:saved.recordRef},options);
  await verifySavedGraph(saved,original,detail,scope);savedCheck(options);const detailFingerprint=digest(detail);
  const graph=await reader.domainContext(args,options);
  await verifySavedGraph(saved,graph,detail,scope);
  for(const value of [original,detail,graph])authorization.add(await reader.authorizeDelivery(value,options));
  savedCheck(options);return {graph,detail,detailFingerprint};
 };
 const authorizedSavedValue=async(value,authorization,options={})=>{
  savedCheck(options);
  const saved=savedInvestigation(value);
  const p=await reader.query(new URLSearchParams({product:saved.state.product,cutoff:saved.state.cutoff,limit:'100',snapshot:saved.state.projectionId}));
  if(p.id!==saved.state.projectionId||p.cutoff!==saved.state.cutoff||(p.admissionRef??null)!==saved.projectionRef||p.dataMode!==saved.dataMode||p.nextCursor)throw Error('saved-projection-unavailable');
  authorization.add(await reader.authorizeDelivery?.(p,options));
  let comparison=null;
  if(saved.comparison){
   const c=saved.comparison;
   comparison=await reader.query(new URLSearchParams({product:c.product,cutoff:c.cutoff,limit:'100',snapshot:c.projectionId}));
   if(comparison.id!==c.projectionId||comparison.cutoff!==c.cutoff||(comparison.admissionRef??null)!==c.projectionRef||comparison.dataMode!==c.dataMode||comparison.nextCursor)throw Error('saved-comparison-unavailable');
  }
  authorization.add(await authorizePair(reader,p,comparison,options));
  let result=null;
  if(saved.read){
   if(typeof reader.reopenRetrieval!=='function'||saved.read.request.requested_scope.purpose!==retrievalPurpose)throw Error('saved-read-unavailable');
   result=await reader.reopenRetrieval(jsonWire(saved.read.request),options);
   if(result.operation_status==='refused')throw new QueryError('rights-blocked','Saved read no longer permitted');
   if(!['complete','partial'].includes(result.operation_status)||!result.outputs?.length||result.attempt_id!==saved.read.attemptId||result.semantic_snapshot_ref!==saved.read.semanticSnapshot)throw Error('saved-read-unavailable');
   authorization.add(await reader.authorizeDelivery?.(result,options));
  }
  const scientific=await reopenScience(saved.scientific,p,authorization,options);
  const graph=await reopenGraph(saved.graph,p,authorization,options);
  const checked={saved,projection:p,comparisonProjection:comparison,result,scientific,graph};
  await authorizeSaved(checked,authorization,options);return checked;
 };
 const authorizedSaved=async(authorization,options)=>authorizedSavedValue(await boundedFile(resolve(storageRoot,'saved-view.json')),authorization,options);
 const restoreSaved=(session,{saved,projection:p,comparisonProjection:comparison,result,scientific,graph})=>{
  const layers=layerRegistry(p,comparison??null,saved.layerPresentation??null);
  // Validate every selected pane before changing any visible host state.
  const h=scientific?scientificHistory(scientific.history,saved.scientific.scope):null;
  if(scientific)verifySavedScientific(saved.scientific,scientific.history,scientific.detail,saved.scientific.scope);
  if(graph){
   domainGraph(graph.graph,saved.graph.scope);
   graphRecord(graph.detail,saved.graph.scope,graph.graph,saved.graph.recordRef);
   if(digest(graph.graph)!==saved.graph.graphDigest||digest(graph.detail)!==graph.detailFingerprint)throw Error('saved-graph-changed');
  }
  assetTransport?.invalidateAll();
  for(const s of sessions.values()){s.graphGuard=null;s.graphSelection=null;s.graphSequence=(s.graphSequence??0)+1;s.analysisGuard=null;s.scientificHistory=null;s.scientificSelection=null;s.scientificSequence=(s.scientificSequence??0)+1;}
  projection=p;comparisonProjection=comparison??null;domainIds=p.rows.map(r=>r.id);session.retrievalRefs.clear();session.retrievalTokens.clear();session.savedRead=saved.read;session.readGuard=result;
  state={...state,...saved.state,generation:state.generation+1,selectedId:saved.state.selectedId,selectionOrigin:'restore',staleSelection:saved.state.selectedId!==null&&!domainIds.includes(saved.state.selectedId)};
  state.layers=layers;
  if(result){issueRefs(session,result);if(result.page?.next_token)session.retrievalTokens.set(result.page.next_token,saved.read.request.request_id+'\0'+digest(saved.read.selection));}
  if(scientific){
   session.scientificHistory={value:scientific.history,binding:p,comparison:comparison??null,product:saved.state.product,entries:h.entries,purpose:h.purpose};
   session.scientificSelection={history:session.scientificHistory,value:scientific.detail,saved:saved.scientific};
  }
  if(graph){
   session.graphGuard={value:graph.graph,binding:p,comparison:comparison??null,product:saved.state.product};
   session.graphSelection={guard:session.graphGuard,value:graph.detail,saved:saved.graph};
  }
  return {saved:publicSaved(saved),state,projection,comparisonProjection,result};
 };
 const publicNarrative=async(revision,session,authorization,options={})=>{
  session.narrativeGuards=[];
  if(!revision)return {schema:'wls.private-narrative-view.v1',ref:null,steps:[]};
  const recorded=revision.value.steps.some(s=>s.view.dataMode==='recorded');
  if(recorded&&typeof reader.currentPolicyEpoch!=='function')throw Error('narrative-policy-fence-unavailable');
  const epoch=recorded?await reader.currentPolicyEpoch():null;
  const steps=[],guards=[];
  for(const [index,step] of revision.value.steps.entries()){
   try{const stepAuthorization=deliveryHorizon(),checked=await authorizedSavedValue(step.view,stepAuthorization,options);if(step.annotations.some(a=>!annotationVisible(a,checked.projection,checked.saved.state.product)))throw Error('narrative-annotation-unavailable');guards.push({index,checked,authorization:stepAuthorization});steps.push({index,status:'available',id:step.id,saved:publicSaved(step.view),annotationRefs:step.annotations.map(a=>a.assertionId)});}
   catch{steps.push({index,status:'unavailable',reason:'Pinned step or current access unavailable; no replacement requested.'});}
  }
  // Earlier awaited reads can become revoked while a later step is checked.
  for(const {index,checked,authorization:stepAuthorization} of guards){try{await authorizeSaved(checked,stepAuthorization,options);}catch{steps[index]={index,status:'unavailable',reason:'Pinned step or current access unavailable; no replacement requested.'};}}
  if(recorded&&await reader.currentPolicyEpoch()!==epoch)throw new QueryError('rights-blocked','Narrative policy changed during delivery');
  // A prior step can expire while later steps or the final epoch are awaited.
  for(const guard of guards){if(steps[guard.index].status!=='available')continue;try{authorization.add(guard.authorization.permit());}catch{steps[guard.index]={index:guard.index,status:'unavailable',reason:'Pinned step or current access unavailable; no replacement requested.'};}}
  session.narrativeGuards=guards.filter(g=>steps[g.index].status==='available').map(g=>g.checked);
  return {schema:'wls.private-narrative-view.v1',ref:revision.ref,parentRef:revision.value.parentRef,revision:revision.value.revision,
   title:steps.every(s=>s.status==='available')?revision.value.title:'Partly unavailable investigation',steps};
 };
 const server=http.createServer({maxHeaderSize:8192,requestTimeout:3000,headersTimeout:3000},async(req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  const requestAbort=new AbortController();
  req.once('aborted',()=>requestAbort.abort());
  res.once('close',()=>{if(!res.writableEnded)requestAbort.abort();});
  const authorization=deliveryHorizon();
  let requestSession=null,requestSessionToken=null,responseDeadline=Infinity;
  const send=(status,value,type='application/json')=>{
   if(res.destroyed)return;
   // Serialize before the final synchronous fence. The earlier grant cannot
   // expire during a later await or response preparation and still be sent.
   const bytes=type==='application/json'?jsonWire(value):value;
   if(status===200){
    if(requestAbort.signal.aborted)throw Error('cancelled');
    if(requestSession&&(sessions.get(requestSessionToken)!==requestSession||requestSession.expiresAt<=clock()))throw Error('session-expired-or-absent');
    if(performance.now()>=responseDeadline)throw Error('execution-inspection-time-budget');
    authorization.check();
   }
   res.writeHead(status,{...headers,'Content-Type':type});res.end(bytes);
  };
  try{
   const port=req.socket.localPort,origin=`http://127.0.0.1:${port}`;
   if(req.headers.host!==`127.0.0.1:${port}`)throw Error('host-refused');
   if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.length>4096)throw Error('request-target-refused');
   const url=new URL(req.url,origin);
   const inspectionDeadline=['/api/investigation','/api/scientific-results','/api/scientific-result','/api/analysis','/api/domain-graph','/api/domain-record'].includes(url.pathname)
    ?performance.now()+8000:url.pathname==='/api/state'?performance.now()+4000:
     ['/api/saved-view','/api/saved-view/restore','/api/narrative','/api/narrative/restore'].includes(url.pathname)?performance.now()+10000:undefined;
   const savedOptions={signal:requestAbort.signal,deadline:inspectionDeadline};
   if(inspectionDeadline!==undefined)responseDeadline=inspectionDeadline;
   if(req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')throw Error('origin-refused');
   const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript'],'/app.css':['app.css','text/css'],'/map-worker.js':['map-worker.js','text/javascript'],'/annotation-marker.png':['annotation-marker.png','image/png']};
   if(req.method==='GET'&&Object.hasOwn(staticFiles,url.pathname)){
    if(url.search)throw Error('static-query-refused');const [name,type]=staticFiles[url.pathname];return send(200,await readFile(resolve(assets,name)),type);
   }
   if(url.pathname==='/api/session'&&req.method==='POST'){
    if(req.headers.origin!==origin||bootUsed||!equal(req.headers['x-wls-bootstrap'],bootstrap)||sessions.size>=1)throw Error('bootstrap-refused');
    const input=await body(req);if(Object.keys(input).join(',')!=='client'||input.client!=='map-workbench')throw Error('client-refused');
    bootUsed=true;const sessionToken=token();sessions.set(sessionToken,{expiresAt:clock()+sessionTtlMs,requests:0,mutations:0,retrievalRefs:new Set(),retrievalTokens:new Map()});
    return send(200,{sessionToken,expiresAt:clock()+sessionTtlMs,capabilities:['view','draft-annotation','saved-view',...(enableNarratives&&storageRoot?['private-narrative']:[]),...(retrievalPurpose&&typeof reader.retrieval==='function'?['retrieval-read']:[]),...(typeof reader.findingsContext==='function'?['scoped-findings']:[]),...(spatialAssets?['retained-spatial-assets']:[]),...(reader.hasDomainGraphPins===true&&typeof reader.domainContext==='function'?['retained-domain-graph']:[]),...(reader.hasScientificPins===true&&typeof reader.scientificContext==='function'?['retained-scientific-results']:[])],state});
   }
   const native=['/native/event','/native/state'].includes(url.pathname);
   if(native){if(req.headers.origin||!equal(req.headers['x-wls-native'],nativeCapability))throw Error('native-capability-refused');}
   else{
    const session=sessions.get(req.headers['x-wls-session']);if(!session||session.expiresAt<=clock())throw Error('session-expired-or-absent');
    requestSession=session;requestSessionToken=req.headers['x-wls-session'];
    if(++session.requests>2048||(req.method==='POST'&&++session.mutations>120))throw Error('session-request-budget');
    if(req.method==='POST'&&req.headers.origin!==origin)throw Error('mutation-origin-required');
   }
   if(req.method==='GET'&&['/api/spatial-assets','/api/spatial-asset','/api/spatial-asset-status','/api/spatial-asset-bytes'].includes(url.pathname)){
    const list=url.pathname==='/api/spatial-assets',status=url.pathname==='/api/spatial-asset-status';
    const bytes=url.pathname==='/api/spatial-asset-bytes',keys=[...url.searchParams.keys()].join(',');
    const key=bytes||status?'handle':keys;
    if(!assetTransport||!requestSession||!projection?.admissionRef)throw Error('asset-reader-unavailable');
    if(list?Boolean(url.search):bytes||status?keys!=='handle':!['ref','choice'].includes(keys))throw Error('asset-query');
    if(['if-range','if-match','if-none-match','if-modified-since','if-unmodified-since'].some(name=>Object.hasOwn(req.headers,name)))throw Error('asset-condition-unavailable');
    const rangeHeaders=req.rawHeaders.filter((_,index)=>index%2===0&&req.rawHeaders[index].toLowerCase()==='range').length;
    if(rangeHeaders>1||!bytes&&rangeHeaders)throw new AssetTransportError('asset-range-unavailable',416);
    const binding=projection,comparison=comparisonProjection,product=state.product,session=requestSession;
    const scope={purpose:spatialAssetPurpose,projection:projectionBinding(binding,product),comparison:projectionBinding(comparison,product)};
    const context={res,headers,session,binding,comparison,scope,check(){
     if(sessions.get(requestSessionToken)!==session||session.expiresAt<=clock())throw new AssetTransportError('asset-session-unavailable',410);
     if(projection!==binding||comparisonProjection!==comparison||state.product!==product||state.cutoff!==binding.cutoff||state.projectionId!==binding.id)throw new AssetTransportError('asset-view-unavailable',410);
     if(requestAbort.signal.aborted||res.destroyed)throw new AssetTransportError('asset-read-cancelled');
     authorization.check();
    }};
    if(list)return await assetTransport.list(context,{signal:requestAbort.signal});
    if(status)return await assetTransport.status(context,url.searchParams.get(key),{signal:requestAbort.signal});
    if(bytes)return await assetTransport.serve(context,url.searchParams.get(key),req.headers.range??null,{signal:requestAbort.signal});
    if(key==='choice')return await assetTransport.issueChoice(context,url.searchParams.get(key),{signal:requestAbort.signal});
    return await assetTransport.issue(context,url.searchParams.get(key),{signal:requestAbort.signal});
   }
   authorization.add(await authorizePair(reader,projection,comparisonProjection,{
    signal:requestAbort.signal,...(inspectionDeadline===undefined?{}:{deadline:inspectionDeadline}),
   }));
   const deliverInspection=async(value,binding,product,comparison,deadline,checkSelection=()=>{})=>{
    const options={signal:requestAbort.signal,...(deadline===undefined?{}:{deadline})};
    if(deadline!==undefined)responseDeadline=Math.min(responseDeadline,deadline);
    authorization.add(await reader.authorizeDelivery?.(value,options));
    authorization.add(await authorizePair(reader,binding,comparison,options));
    const session=sessions.get(req.headers['x-wls-session']);
    if(!session||session.expiresAt<=clock())throw Error('session-expired-or-absent');
    // Camera/selection/presentation generations do not change this read scope.
    // A cutoff intent or projection/comparison replacement does.
    if(projection!==binding||comparisonProjection!==comparison||state.product!==product||state.cutoff!==binding.cutoff||state.projectionId!==binding.id)throw Error('stale-inspection-view');
    if(requestAbort.signal.aborted||res.destroyed)throw Error('cancelled');
    if(deadline!==undefined&&performance.now()>=deadline)throw Error('execution-inspection-time-budget');
    if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('inspection-output-budget');
    checkSelection();
    return send(200,value);
   };
   if(req.method==='GET'&&url.pathname==='/api/state'&&!url.search){
    await restoreAnnotations();const session=sessions.get(req.headers['x-wls-session']);
    const options={signal:requestAbort.signal,deadline:inspectionDeadline};
    if(session.readGuard)authorization.add(await reader.authorizeDelivery?.(session.readGuard,options));
    for(const key of ['scientificHistory','analysisGuard','graphGuard']){
     const h=session[key];if(!h)continue;
     if(h.binding!==projection||h.comparison!==comparisonProjection||h.product!==state.product||h.binding.cutoff!==state.cutoff){
      session[key]=null;if(key==='graphGuard')session.graphSelection=null;
     }else{
      authorization.add(await reader.authorizeDelivery?.(h.value,options));
      if(session[key]!==h||projection!==h.binding||comparisonProjection!==h.comparison
       ||state.product!==h.product||state.cutoff!==h.binding.cutoff)
       throw Error('stale-retained-view');
     }
    }
    for(const g of session.narrativeGuards??[])await authorizeSaved(g,authorization,options);
    authorization.add(await authorizePair(reader,projection,comparisonProjection,options));
    return send(200,{state,annotations:[...annotations.values()].filter(a=>annotationVisible(a))});
   }
   if(req.method==='GET'&&url.pathname==='/native/state'&&!url.search)return send(200,{state});
   if(req.method==='GET'&&url.pathname==='/api/projection'){
    if(url.searchParams.has('effectiveAt')||(url.searchParams.has('mode')&&url.searchParams.get('mode')!=='system-available-as-of'))throw Error('unsupported-time-mode');
    if(url.searchParams.has('cutoff'))mapTime(url.searchParams.get('cutoff'),true);
    // Query and apply one revision atomically so a late request cannot overwrite
    // a more recent cutoff or native semantic event.
    const requestedGeneration=state.generation;
    const data=await reader.query(url.searchParams,requestAbort.signal);authorization.add(await reader.authorizeDelivery?.(data));
    const product=url.searchParams.get('product')??'corridor';
    const comparison=state.product===product&&projection?.dataMode===data.dataMode?(projection.id===data.id?comparisonProjection:projection):null;
    authorization.add(await authorizePair(reader,data,comparison));
    const layers=layerRegistry(data,comparison,currentPresentation(state.layers));
    if(requestAbort.signal.aborted||res.destroyed)throw Error('cancelled');
    if(requestedGeneration!==state.generation)throw Error('stale-query-generation');
    assetTransport?.invalidateAll();
    projection=data;comparisonProjection=comparison;domainIds=data.rows.map(r=>r.id);
    for(const session of sessions.values()){session.retrievalRefs.clear();session.retrievalTokens.clear();session.savedRead=null;session.readGuard=null;session.graphGuard=null;session.graphSelection=null;session.graphSequence=(session.graphSequence??0)+1;session.analysisGuard=null;session.scientificHistory=null;session.scientificSelection=null;session.scientificSequence=(session.scientificSequence??0)+1;}
    state={...state,generation:state.generation+1,product:url.searchParams.get('product')??'corridor',lastEvent:{origin:'web',action:'projection-load',requestId:'projection:'+data.id},projectionId:data.id,cutoff:data.cutoff,staleSelection:state.selectedId!==null&&!domainIds.includes(state.selectedId)};
    state.layers=layers;
    return send(200,{projection,comparisonProjection,state});
   }
   if(req.method==='GET'&&url.pathname==='/api/findings'&&!url.search){
    if(!projection?.admissionRef||typeof reader.findingsContext!=='function')throw Error('findings-unavailable');
    const binding=projection,product=state.product,comparison=comparisonProjection;
    const value=await reader.findingsContext({product:state.product,projectionRef:binding.admissionRef,cutoff:binding.cutoff});
    return await deliverInspection(value,binding,product,comparison);
   }
   if(req.method==='GET'&&url.pathname==='/api/investigation'&&!url.search){
    if(!projection?.cutoff||typeof reader.investigationContext!=='function')throw Error('investigation-unavailable');
    const binding=projection,product=state.product,comparison=comparisonProjection;
    const value=await reader.investigationContext({cutoff:binding.cutoff},{signal:requestAbort.signal,deadline:inspectionDeadline});
    return await deliverInspection(value,binding,product,comparison,inspectionDeadline);
   }
   if(req.method==='GET'&&url.pathname==='/api/analysis'&&!url.search){
    if(!projection?.admissionRef||typeof reader.analysisContext!=='function')throw Error('analysis-unavailable');
    const binding=projection,product=state.product,comparison=comparisonProjection,deadline=inspectionDeadline;
    const session=sessions.get(req.headers['x-wls-session']);
    const value=await reader.analysisContext({product,projectionRef:binding.admissionRef,cutoff:binding.cutoff},
     {signal:requestAbort.signal,deadline});
    const sent=await deliverInspection(value,binding,product,comparison,deadline);
    if(projection===binding&&comparisonProjection===comparison&&state.product===product
     &&state.cutoff===binding.cutoff&&sessions.get(req.headers['x-wls-session'])===session)
     session.analysisGuard={value,binding,comparison,product};
    return sent;
   }
   if(req.method==='GET'&&['/api/domain-graph','/api/domain-record'].includes(url.pathname)){
    const detail=url.pathname==='/api/domain-record';
    if(detail?[...url.searchParams.keys()].join(',')!=='ref':url.search)throw Error('graph-inspection-query');
    const ref=detail?url.searchParams.get('ref'):null;
    if(detail&&(typeof ref!=='string'||!ref.trim()||Buffer.byteLength(ref)>256||ref.includes('\0')))throw Error('graph-inspection-reference');
    if(reader.hasDomainGraphPins!==true||!projection?.admissionRef||!projection.inputCutoff
     ||typeof reader.domainContext!=='function'||typeof reader.authorizeDelivery!=='function')throw Error('graph-inspection-unavailable');
    const session=requestSession,binding=projection,product=state.product,comparison=comparisonProjection,deadline=inspectionDeadline;
    const options={signal:requestAbort.signal,deadline},scope={product,projectionRef:binding.admissionRef,cutoff:binding.cutoff,inputCutoff:binding.inputCutoff};
    const original=detail?session.graphGuard:null;
    if(detail&&(!original||original.binding!==binding||original.comparison!==comparison||original.product!==product
     ||!original.value.records.some(r=>r.id===ref)))throw Error('graph-history-required');
    const sequence=(session.graphSequence??0)+1;session.graphSequence=sequence;session.graphSelection=null;
    const current=()=>{if(sequence!==session.graphSequence||detail&&session.graphGuard!==original)throw Error('stale-graph-selection');};
    if(original)authorization.add(await reader.authorizeDelivery(original.value,options));
    const value=await reader.domainContext({product,projectionRef:binding.admissionRef,cutoff:binding.cutoff,...(detail?{ref}:{})},options);
    let pinned=null;
    if(detail)pinned=await pinGraph(original.value,value,scope);else domainGraph(value,scope);
    current();if(original)authorization.add(await reader.authorizeDelivery(original.value,options));
    const sent=await deliverInspection(value,binding,product,comparison,deadline,current);
    // The complete original graph remains the guard after selecting any narrower record.
    if(!detail&&sequence===session.graphSequence&&projection===binding&&comparisonProjection===comparison
     &&state.cutoff===binding.cutoff&&sessions.get(req.headers['x-wls-session'])===session)
     session.graphGuard={value,binding,comparison,product};
    if(detail&&sequence===session.graphSequence&&session.graphGuard===original
     &&projection===binding&&comparisonProjection===comparison&&state.cutoff===binding.cutoff
     &&sessions.get(req.headers['x-wls-session'])===session)
     session.graphSelection={guard:original,value,saved:pinned};
    return sent;
   }
   if(req.method==='GET'&&['/api/executions','/api/execution'].includes(url.pathname)){
    const detail=url.pathname==='/api/execution';
    if(detail?[...url.searchParams.keys()].join(',')!=='ref':url.search)throw Error('execution-inspection-query');
    const ref=detail?url.searchParams.get('ref'):null;
    if(detail&&(typeof ref!=='string'||!ref||ref.length>256||ref.includes('\0')))throw Error('execution-inspection-reference');
    if(!projection?.admissionRef||typeof reader.executionContext!=='function')throw Error('execution-inspection-unavailable');
    const binding=projection,product=state.product,comparison=comparisonProjection,deadline=performance.now()+3000;
    const value=await reader.executionContext({product:state.product,projectionRef:binding.admissionRef,cutoff:binding.cutoff},{...(detail?{ref}:{}),signal:requestAbort.signal});
    return await deliverInspection(value,binding,product,comparison,deadline);
   }
   if(req.method==='GET'&&['/api/scientific-results','/api/scientific-result'].includes(url.pathname)){
    const detail=url.pathname==='/api/scientific-result';
    if(detail?[...url.searchParams.keys()].join(',')!=='ref':url.search)throw Error('scientific-inspection-query');
    const ref=detail?url.searchParams.get('ref'):null;
    if(detail&&(typeof ref!=='string'||!/^wls:ncp:execution-[0-9a-f]{32}$/.test(ref)))
     throw Error('scientific-inspection-reference');
    if(reader.hasScientificPins!==true||!projection?.admissionRef||!projection.inputCutoff
     ||typeof reader.scientificContext!=='function'||typeof reader.authorizeDelivery!=='function')
     throw Error('scientific-inspection-unavailable');
    const session=sessions.get(req.headers['x-wls-session']);
    const binding=projection,product=state.product,comparison=comparisonProjection,deadline=inspectionDeadline;
    const scope={product,projectionRef:binding.admissionRef,cutoff:binding.cutoff,inputCutoff:binding.inputCutoff};
    const history=detail?session.scientificHistory:null;
    const selected=history?.entries.find(entry=>entry.occurrenceRef===ref);
    if(detail&&(!history||history.binding!==binding||history.comparison!==comparison
     ||history.product!==product||!selected))throw Error('scientific-history-required');
    if(history)authorization.add(await reader.authorizeDelivery(history.value,{signal:requestAbort.signal,deadline}));
    const sequence=(session.scientificSequence??0)+1;session.scientificSequence=sequence;session.scientificSelection=null;
    const value=await reader.scientificContext({product,projectionRef:binding.admissionRef,
     cutoff:binding.cutoff,...(detail?{ref}:{})},{signal:requestAbort.signal,deadline});
    const checked=detail?scientificDetail(value,scope,history.purpose,selected):scientificHistory(value,scope);
    if(sequence!==session.scientificSequence||detail&&session.scientificHistory!==history)
     throw Error('stale-scientific-selection');
    if(history)authorization.add(await reader.authorizeDelivery(history.value,{signal:requestAbort.signal,deadline}));
    const sent=await deliverInspection(value,binding,product,comparison,deadline,()=>{
     if(sequence!==session.scientificSequence||detail&&session.scientificHistory!==history)
      throw Error('stale-scientific-selection');
    });
    // Keep one original history guard, which covers every still-displayed
    // entry and its selected detail. A narrow detail cannot replace that guard.
    if(!detail&&sequence===session.scientificSequence&&projection===binding&&comparisonProjection===comparison
     &&state.cutoff===binding.cutoff&&sessions.get(req.headers['x-wls-session'])===session)
     session.scientificHistory={value,binding,comparison,product,entries:checked.entries,purpose:checked.purpose};
    if(detail&&sequence===session.scientificSequence&&session.scientificHistory===history)
     session.scientificSelection={history,value,saved:pinScientific(history.value,value,scope)};
    return sent;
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
    authorization.add(await reader.authorizeDelivery?.(value));
    issueRefs(session,value);session.readGuard=value.outputs?.length?value:null;
    const {page_request,...retainedRequest}=request;
    session.savedRead=['complete','partial'].includes(value.operation_status)&&value.outputs?.length&&value.attempt_id&&value.semantic_snapshot_ref?{request:retainedRequest,selection:isRecipe?{recipeId:input.recipeId}:{text:input.text},attemptId:value.attempt_id,semanticSnapshot:value.semantic_snapshot_ref}:null;
    if(value.page?.next_token){if(session.retrievalTokens.size>=32&&!session.retrievalTokens.has(value.page.next_token))throw Error('retrieval-token-budget');session.retrievalTokens.set(value.page.next_token,input.requestId+'\0'+selection);}
    if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('retrieval-output-budget');return send(200,value);
   }
   if(req.method==='GET'&&url.pathname==='/api/retrieval-artifact'&&[...url.searchParams.keys()].join(',')==='ref'){
    const session=sessions.get(req.headers['x-wls-session']),ref=url.searchParams.get('ref');
    if(!session.retrievalRefs.has(ref)||typeof reader.retrievalArtifact!=='function')throw Error('retrieval-artifact-unavailable');
    const generation=state.generation,binding=projection,value=await reader.retrievalArtifact(ref);
    if(generation!==state.generation||projection!==binding||session.expiresAt<=clock())throw Error('stale-retrieval-generation');authorization.add(await reader.authorizeDelivery?.(value));
    if(Buffer.byteLength(jsonWire(value))>1048576)throw Error('retrieval-output-budget');return send(200,value);
   }
   if(req.method==='POST'&&['/api/event','/native/event'].includes(url.pathname)&&!url.search){
    const event=await body(req);
    if(event.origin!==(native?'native':'web'))throw Error('event-origin-binding');
    const next=reduce(state,event,domainIds);if(next.cutoff!==state.cutoff||next.product!==state.product||next.projectionId!==state.projectionId)assetTransport?.invalidateAll();state=next;return send(200,{state});
   }
   if(req.method==='GET'&&url.pathname==='/api/annotation-history'){
    if([...url.searchParams.keys()].join(',')!=='id'||!url.searchParams.get('id'))throw Error('annotation_history_query');
    const generation=state.generation,binding=projection,session=sessions.get(req.headers['x-wls-session']);await restoreAnnotations();
    const history=annotationStore.histories.get(url.searchParams.get('id'))??[];
    if(history.length>64)throw Error('annotation_history_budget');
    for(const row of history)if(!annotationVisible(row))throw Error('annotation_context_unavailable');
    authorization.add(await authorizePair(reader,projection,comparisonProjection));
    if(generation!==state.generation||binding!==projection||session.expiresAt<=clock()||requestAbort.signal.aborted)throw Error('stale_annotation_generation');
    return send(200,{schema:'wls.annotation-history.v1',revisions:history});
   }
   if(req.method==='POST'&&url.pathname==='/api/annotation'&&!url.search){
    const session=sessions.get(req.headers['x-wls-session']),generation=state.generation,binding=projection;
    const input=await body(req);let draft=input,requestId=null;
    if(input.schema==='wls.annotation-write.v2'){
     if(Object.keys(input).sort().join(',')!=='capability,draft,generation,projectionId,requestId,schema'||input.capability!=='draft-annotation'||input.generation!==generation||input.projectionId!==binding?.id||typeof input.requestId!=='string'||!/^annotation:[a-f0-9-]{36}$/.test(input.requestId))throw Error('annotation_write_scope');
     if(!input.draft||Object.keys(input.draft).sort().join(',')!=='coordinateUnits,evidenceRefs,frame,geometry,id,parentRef,parentRevision,reason,status')throw Error('annotation_write_fields');
     draft={...input.draft,schema:'wls.annotation-edit.v2',author:'local-session-user',view:projectionBinding(binding,state.product)};requestId=input.requestId;
    }else if(Object.hasOwn(input,'schema'))throw Error('annotation_write_profile');
    const requestDigest=digest(input),guard=async previous=>{
     if(generation!==state.generation||binding!==projection||session.expiresAt<=clock()||requestAbort.signal.aborted)throw Error('stale_annotation_generation');
     if(!Array.isArray(draft.evidenceRefs)||new Set(draft.evidenceRefs).size!==draft.evidenceRefs.length||draft.evidenceRefs.some(ref=>!domainIds.includes(ref))||(draft.schema==='wls.annotation-edit.v2'&&!binding))throw Error('annotation_evidence_scope');
     await authorizeAnnotation(previous,authorization);authorization.add(await authorizePair(reader,binding,comparisonProjection));
     if(generation!==state.generation||binding!==projection||session.expiresAt<=clock()||requestAbort.signal.aborted)throw Error('stale_annotation_generation');
    };
    const result=await serial(async()=>{
     session.annotationRequests??=new Map();const known=requestId?session.annotationRequests.get(requestId):null;
     if(known){if(known.digest!==requestDigest)throw Error('annotation_idempotency_conflict');await guard(known.result);return known.result;}
     const value=await annotationStore.write(draft,guard);annotations=annotationStore.heads;
     if(requestId)session.annotationRequests.set(requestId,{digest:requestDigest,result:value});return value;
    });await guard(result);return send(200,result);
   }
   if(['/api/narrative','/api/narrative/restore'].includes(url.pathname)){
    if(!enableNarratives||!storageRoot)throw Error('private-narratives-disabled');
    const session=sessions.get(req.headers['x-wls-session']),generation=state.generation;
    if(req.method==='GET'&&url.pathname==='/api/narrative'){
     if([...url.searchParams.keys()].some(k=>k!=='ref')||url.searchParams.getAll('ref').length>1)throw Error('narrative-query');
     const value=await publicNarrative(await readNarrative(storageRoot,url.searchParams.get('ref')),session,authorization,savedOptions);
     if(generation!==state.generation||session.expiresAt<=clock())throw Error('stale-saved-generation');return send(200,value);
    }
    if(req.method==='POST'&&!url.search){
     const input=await body(req),keys=Object.keys(input).sort().join(',');
     if(url.pathname==='/api/narrative/restore'){
      if(keys!=='index,ref'||!Number.isSafeInteger(input.index)||input.index<0||typeof input.ref!=='string')throw Error('narrative-restore-fields');
      const revision=await readNarrative(storageRoot,input.ref),step=revision?.value.steps[input.index];if(!step)throw Error('narrative-step-index');
      const checked=await authorizedSavedValue(step.view,authorization,savedOptions);
      if(step.annotations.some(a=>!annotationVisible(a,checked.projection,checked.saved.state.product)))throw Error('narrative-annotation-unavailable');
      await authorizeSaved(checked,authorization,savedOptions);
      savedCheck(savedOptions);authorization.check();if(generation!==state.generation||session.expiresAt<=clock())throw Error('stale-saved-generation');
      return send(200,{...restoreSaved(session,checked),narrativeRef:revision.ref,stepIndex:input.index,annotations:step.annotations});
     }
     let mutation;
     if(input.action==='append'&&keys==='action,parentRef,title'||input.action==='replace'&&keys==='action,index,parentRef'){
      const saved=savedInvestigation(await boundedFile(resolve(storageRoot,'saved-view.json')));
      if(saved.state.projectionId!==projection?.id||saved.state.cutoff!==state.cutoff)throw Error('narrative-current-saved-view');
      const pinned=[];
      mutation={action:input.action,view:saved,annotations:pinned,...(input.action==='append'?{title:input.title}:{index:input.index})};
     }else if(input.action==='move'&&keys==='action,direction,index,parentRef')mutation={action:input.action,index:input.index,direction:input.direction};
     else if(input.action==='remove'&&keys==='action,index,parentRef')mutation={action:input.action,index:input.index};
     else throw Error('narrative-mutation');
     const revision=await serial(async()=>{
      if(generation!==state.generation||session.expiresAt<=clock())throw Error('stale-saved-generation');
      // Reopen once inside the serialized mutation. The original records are
      // immutable; each file guard reauthorizes the entire prepared dependency
      // set without repeatedly decoding the same graph under the shared budget.
      const checked=mutation.view?await authorizedSavedValue(mutation.view,authorization,savedOptions):null;
      if(checked){await restoreAnnotations();mutation.annotations=[...annotations.values()].filter(a=>annotationVisible(a,checked.projection,checked.saved.state.product));}
      const guard=async()=>{savedCheck(savedOptions);authorization.check();if(checked)await authorizeSaved(checked,authorization,savedOptions);if(generation!==state.generation||session.expiresAt<=clock()||requestAbort.signal.aborted)throw Error('stale-saved-generation');};
      await guard();return reviseNarrative(storageRoot,input.parentRef,mutation,guard);
     });
     const value=await publicNarrative(revision,session,authorization,savedOptions);
     if(generation!==state.generation||session.expiresAt<=clock())throw Error('stale-saved-generation');return send(200,value);
    }
   }
   if(['/api/saved-view','/api/saved-view/restore'].includes(url.pathname)&&!url.search){
    if(!storageRoot)throw Error('persistent-view-storage-unbound');
    const session=sessions.get(req.headers['x-wls-session']);
    if(req.method==='POST'&&url.pathname==='/api/saved-view'){
     const input=await body(req),keys=Object.keys(input).sort().join(',');
     if(!['projectionId','narrative,projectionId,readRequestId','narrative,projectionId,readRequestId,scientificRef','graphRef,narrative,projectionId,readRequestId,scientificRef','graphRef,graphReviewAt,narrative,projectionId,readRequestId,scientificRef'].includes(keys)||input.projectionId!==projection?.id||state.cutoff!==projection.cutoff)throw Error('saved-projection-binding');
     const binding=projection,generation=state.generation,hasScience=Object.hasOwn(input,'scientificRef'),hasGraph=Object.hasOwn(input,'graphRef');
     const selection=session.scientificSelection;
     let scientific=null;
     if(hasScience&&input.scientificRef!==null){
      if(typeof input.scientificRef!=='string'||!selection||selection.saved.entry.occurrenceRef!==input.scientificRef
       ||selection.history!==session.scientificHistory||selection.history.binding!==binding
       ||selection.history.comparison!==comparisonProjection||selection.history.product!==state.product)throw Error('saved-scientific-binding');
      scientific=selection.saved;
     }
     const graphSelection=session.graphSelection;let graph=null;
     if(hasGraph&&input.graphRef!==null){
      if(typeof input.graphRef!=='string'||!graphSelection||graphSelection.saved.recordRef!==input.graphRef
       ||graphSelection.guard!==session.graphGuard||graphSelection.guard.binding!==binding
       ||graphSelection.guard.comparison!==comparisonProjection||graphSelection.guard.product!==state.product)throw Error('saved-graph-binding');
      graph=graphSelection.saved;
     }
     if(Object.hasOwn(input,'graphReviewAt')){
      if(graph)graph=await withGraphReview(graph,graphSelection.guard.value,input.graphReviewAt);
      else if(input.graphReviewAt!==null)throw Error('saved-graph-review-binding');
     }
     let retainedRead=null,retainedGuard=null;
     if(input.readRequestId!==undefined&&input.readRequestId!==null){
      if(input.readRequestId!==session.savedRead?.request.request_id||typeof reader.reopenRetrieval!=='function')throw Error('saved-read-binding');
      retainedRead=structuredClone(session.savedRead);
      const checked=await reader.reopenRetrieval(jsonWire(retainedRead.request));retainedGuard=checked;
      if(checked.operation_status==='refused')throw new QueryError('rights-blocked','Saved read permission unavailable');
      if(!checked.outputs?.length||checked.attempt_id!==retainedRead.attemptId||checked.semantic_snapshot_ref!==retainedRead.semanticSnapshot)throw Error('saved-read-unavailable');authorization.add(await reader.authorizeDelivery?.(checked));
     }
     const comparison=comparisonProjection;
     const saved=savedInvestigation({schema:graph?.schema==='wls.saved-graph-selection.v2'?'wls.map-saved-view.v7':hasGraph?'wls.map-saved-view.v6':hasScience?'wls.map-saved-view.v5':'wls.map-saved-view.v4',...(hasScience?{scientific}:{}),...(hasGraph?{graph}:{}),state:{product:state.product,cutoff:binding.cutoff,projectionId:binding.id,selectedId:state.selectedId,camera:state.camera},projectionRef:binding.admissionRef??null,dataMode:binding.dataMode,readOnly:true,narrative:input.narrative===undefined?{title:'Saved investigation',note:''}:narrative(input.narrative),read:retainedRead,layerPresentation:currentPresentation(state.layers),comparison:projectionBinding(comparison,state.product)});
     const science=await reopenScience(scientific,binding,authorization,savedOptions);
     const graphRead=await reopenGraph(graph,binding,authorization,savedOptions);
     const guard=async()=>{
      await authorizeSaved({projection:binding,comparisonProjection:comparison,result:retainedGuard,scientific:science,graph:graphRead},authorization,savedOptions);
      if(generation!==state.generation||projection!==binding||comparisonProjection!==comparison||session.expiresAt<=clock()
       ||scientific&&(session.scientificSelection!==selection||session.scientificHistory!==selection.history)
       ||graph&&(session.graphSelection!==graphSelection||session.graphGuard!==graphSelection.guard))throw Error('stale-saved-generation');
     };
     await serial(async()=>{await guard();await writeSaved(storageRoot,saved,guard);});
     await guard();return send(200,publicSaved(saved));
    }
    if(req.method==='GET'&&url.pathname==='/api/saved-view'||req.method==='POST'&&url.pathname==='/api/saved-view/restore'){
     if(req.method==='POST'&&Object.keys(await body(req)).length)throw Error('saved-restore-fields');
     const generation=state.generation,checked=await authorizedSaved(authorization,savedOptions);const {saved}=checked;
     savedCheck(savedOptions);authorization.check();if(generation!==state.generation||session.expiresAt<=clock())throw Error('stale-saved-generation');
     if(req.method==='GET')return send(200,publicSaved(saved));
     return send(200,restoreSaved(session,checked));
    }
   }
   throw Error('route-or-capability-not-registered');
  }catch(error){if(res.headersSent||res.destroyed){if(!res.writableFinished)res.destroy();return;}if(error.code==='rights-blocked'){assetTransport?.invalidateAll();projection=null;comparisonProjection=null;domainIds=[];for(const s of sessions.values()){s.retrievalRefs.clear();s.retrievalTokens.clear();s.savedRead=null;s.readGuard=null;s.narrativeGuards=[];s.graphGuard=null;s.graphSelection=null;s.graphSequence=(s.graphSequence??0)+1;s.analysisGuard=null;s.scientificHistory=null;s.scientificSelection=null;s.scientificSequence=(s.scientificSequence??0)+1;}state={...state,layers:[],projectionId:'unavailable',selectedId:null,staleSelection:true,generation:state.generation+1};return send(403,{schema:'wls.map-error.v1',status:'refused',code:'access-revoked',retryable:false});}send(error instanceof AssetTransportError?error.status:400,{schema:'wls.map-error.v1',status:'refused',code:error.message?.match(/^[a-z][a-z0-9_-]{0,80}$/)?error.message:'request-unavailable',retryable:false});}
 });
 server.once('close',()=>assetTransport?.close());
 return {server,bootstrap,nativeCapability,resetSession(){assetTransport?.invalidateAll();sessions.clear();state={...state,session:token(),generation:state.generation+1,seen:[]};},state:()=>structuredClone(state)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reader=fixtureReader(await readFile(new URL('../../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 const app=createMapServer(reader,{storageRoot:resolve('local-results/map-state'),enableNarratives:process.env.WLS_PRIVATE_NARRATIVES==='1'});
 app.server.listen(8174,'127.0.0.1',async()=>{
  await mkdir('local-results/map-state',{recursive:true,mode:0o700});
  await writeFile('local-results/map-state/native-capability.json',JSON.stringify({origin:'http://127.0.0.1:8174',capability:app.nativeCapability}),{mode:0o600});
  console.log('Open local workbench: http://127.0.0.1:8174/#bootstrap='+app.bootstrap);
 });
}
