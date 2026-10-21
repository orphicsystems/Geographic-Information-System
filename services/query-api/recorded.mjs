/** Rights-aware projections read from native Ledger, never a second canonical store. */
import {performance} from 'node:perf_hooks';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {parseTime,QueryError} from './query.mjs';
import {resolveSourceRows,reopenRetained,retainDocument,eligible} from '../pipeline/runtime.mjs';
import {assembleNativePacket} from './retrieval-packet.mjs';
import {TEMPORAL_PROFILE,DEPENDENCY_ROLES,worldSubject,validityDescriptor,roleRegistry,qualifiedWorldRoots} from './retrieval-validity.mjs';
import {resolveRetainedAnalysis} from './retrieval-analysis.mjs';
import {policyEpoch,checkServing} from '../pipeline/access.mjs';
import {productExecutions} from './product-executions.mjs';
import {boundedRead} from '../pipeline/read-budget.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
import {jsonWire} from '../../contracts/json-wire.ts';
import {validateAssetScope} from '../../contracts/map-workbench/assets.ts';
import {createRetainedSpatialAssets} from './spatial-assets.mjs';
import {createRetainedScientificResults} from './scientific-results.mjs';
import {createRetainedProductAnalysis} from './product-analysis.mjs';
import {createRetainedDomainGraph} from './domain-graph.mjs';
import {loadInvestigation} from './investigation.mjs';
const fail=(code,message)=>{throw new QueryError(code,message);};
export async function retainProjection(ledger,{id,occurrenceRef,inputRefs,product,inputCutoff,authority,conditions}){
 const occurrence=await reopenRetained(ledger,occurrenceRef);
 if(occurrence.status!=='completed')throw Error('COMPLETED_NCP_OCCURRENCE_REQUIRED');
 const native=occurrence.result;
 const retained=await ledger.read(occurrenceRef),metadata=retained.row.data.candidate.assertion.metadata;
 if(metadata.product!==product||metadata.cutoff!==inputCutoff||JSON.stringify(metadata.sourceInputRefs??metadata.inputRefs)!==JSON.stringify(inputRefs))throw Error('PROJECTION_OCCURRENCE_BINDING');
 const purpose=metadata.purpose;
 const rows=await resolveSourceRows(ledger,inputRefs,{cutoff:inputCutoff,product,purpose});
 const at=new Date().toISOString();
 const document={schema:metadata.reviewDecisionRefs?.length?'wls.recorded-projection.v3':'wls.recorded-projection.v2',product,inputCutoff,inputRefs,occurrenceRef,
  ...(metadata.reviewDecisionRefs?.length?{reviewScopes:metadata.reviewScopes,reviewDecisionRefs:metadata.reviewDecisionRefs}:{}),
  nativeExecutionId:native.execution_id,nativeResultId:native.result_id,nativeRecordDigest:native.record_digest,
  sourceRowIds:rows.map(r=>r.id),coverage:{state:'partial',reason:'Only explicitly retained source captures are present; absent sources are gaps.'},
  scope:'Canonical admission of documented capture/normalization/execution records is not independent authentication or physical-truth acceptance.'};
 return retainDocument(ledger,{id,kind:'wls:recorded-projection',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:[...inputRefs,occurrenceRef],product,inputCutoff,...(purpose===undefined?{}:{purpose})},publishedAt:at,capturedAt:at,availableAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}
export function recordedReader(ledger,{projectionRefs,purpose,domainRefs=[],spatialAssetPins=[],scientificPins=[],graphPins=[]}){
 if(!Array.isArray(domainRefs)||domainRefs.length>256||new Set(domainRefs).size!==domainRefs.length||domainRefs.some(ref=>typeof ref!=='string'||!ref||ref.length>256))throw Error('PINNED_DOMAIN_REFS_REQUIRED');
 if(!projectionRefs||Object.keys(projectionRefs).some(k=>!['corridor','materials','procurement'].includes(k)))throw Error('PINNED_PROJECTION_REFS_REQUIRED');
 if(purpose!==undefined&&(typeof purpose!=='string'||!purpose.trim()||purpose.length>256||purpose.includes('\0')))throw Error('EXPLICIT_READ_PURPOSE_REQUIRED');
 // Constructor configuration and original query identities remain private.
 // Object-spread adapters retain these lexical closures and original keys.
 projectionRefs=Object.freeze({...projectionRefs});
 const deliveries=new WeakMap(), investigations=new WeakMap();
 const productAnalysis=createRetainedProductAnalysis(ledger,{projectionRefs,purpose,
  async loadProjection(scope,options,readLedger){
   const {document,rows,guard}=await load(scope.product,scope.cutoff,purpose,{...options,readLedger});
   const b=boundedRead(readLedger,options);
   return {document,rows,authorization:await fence(guard,b.ledger,b.check)};
  },
 });
 const scientificBackend=createRetainedScientificResults(ledger,{pins:scientificPins,authorizeProjection:authorizeScientificProjection});
 const graphBackend=createRetainedDomainGraph(ledger,{pins:graphPins,authorizeProjection:authorizeScientificProjection});
 const hasDomainGraphPins=graphPins.some(pin=>pin.nodeRefs.length>0);
 for(const pin of graphPins){
  if(purpose===undefined||pin.purpose!==purpose||projectionRefs[pin.product]!==pin.projectionRef)
   fail('rights-blocked','Graph pins must match the reader product, projection and explicit purpose');
 }
 const hasScientificPins=scientificPins.some(pin=>pin.occurrenceRefs.length>0);
 for(const pin of scientificPins){
  if(purpose===undefined||pin.purpose!==purpose||projectionRefs[pin.product]!==pin.projectionRef)
   fail('rights-blocked','Scientific pins must match the reader product, projection and explicit purpose');
 }
 async function authorizeScientificProjection(scope,options,readLedger){
  if(scope.purpose!==purpose||projectionRefs[scope.product]!==scope.projectionRef)
   fail('rights-blocked','Scientific projection is outside this reader scope');
  const b=boundedRead(readLedger,options);
  const {document,guard}=await load(scope.product,scope.cutoff,scope.purpose,{...options,readLedger:b.ledger});
  const authorization=await fence(guard,b.ledger,b.check);b.check();
  return {inputCutoff:document.inputCutoff,authorization};
 }
 async function fence(guard,readLedger=ledger,budget=()=>{}){
  budget();
  try{
   const permits=[deliveryPermit(await checkServing(readLedger,guard.epoch,guard.rows,guard.product))];
   // Byte checks are synchronous, returning a finite redistribution horizon.
   // Do not insert asynchronous asset or view callbacks into this array.
   for(const check of guard.packetChecks??[]){budget();permits.push(deliveryPermit(check()));}
   budget();return deliveryPermit(...permits);
  }catch{budget();fail('rights-blocked','Current access permission is unavailable or changed');}
 }
 async function deliver(value,guard,readLedger=ledger,budget=()=>{}){
  const permit=await fence(guard,readLedger,budget);
  budget();deliveryPermit(permit);deliveries.set(value,guard);return value;
 }
 const assetBackend=createRetainedSpatialAssets(ledger,{pins:spatialAssetPins,authorizeView});
 // The backend validates the complete closed pin schema and snapshots its refs.
 // A configured scope must also belong to this exact projection reader.
 for(const pin of spatialAssetPins){
  if(purpose===undefined||pin.purpose!==purpose||projectionRefs[pin.product]!==pin.projectionRef)
   fail('rights-blocked','Spatial asset pins must match the reader product, projection and explicit purpose');
 }
 const hasSpatialAssetPins=spatialAssetPins.some(pin=>(pin.occurrenceRefs??[]).length>0);
 const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&[Object.prototype,null].includes(Object.getPrototypeOf(value));
 const emptyKey=value=>plain(value)&&Object.isFrozen(value)&&Reflect.ownKeys(value).length===0;
 const freeze=value=>{
  if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}
  return value;
 };
 function assetOptions(options,allowBytes=false){
  if(!plain(options)||Object.keys(options).some(key=>!['signal','deadline',...(allowBytes?['maxBytes']:[])].includes(key)))
   fail('malformed','Closed spatial asset read options required');
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal)
   ||options.deadline!==undefined&&(!Number.isFinite(options.deadline)||options.deadline<0))
   fail('malformed','Host signal and monotonic asset deadline required');
  return options;
 }
 function viewGuard(value){
  const guard=plain(value)?deliveries.get(value):undefined,binding=guard?.projectionBinding;
  if(!binding||guard.kind!==undefined||guard.purpose!==purpose
   ||value.canonicalAdmission!==true||value.dataMode!=='recorded'
   ||binding.product!==guard.product||binding.projectionRef!==projectionRefs[guard.product]
   ||digest(binding)!==digest({product:guard.product,cutoff:value.cutoff,projectionId:value.id,
    projectionRef:value.admissionRef,dataMode:value.dataMode}))
   fail('rights-blocked','Original recorded query projection required for a spatial asset');
  // Query guards contain only normalized input policy bindings. Assets do not
  // retain projection rows, retrieval documents or callbacks in their view key.
  if(!Array.isArray(guard.rows)||guard.rows.length>64||(guard.packetChecks?.length??0)!==0)
   fail('limit-exceeded','Spatial asset view guard budget exceeded');
  const small={epoch:guard.epoch,rows:guard.rows,product:guard.product,purpose:guard.purpose};
  const wire=jsonWire(small);
  if(Buffer.byteLength(wire)>32768)fail('limit-exceeded','Spatial asset view guard byte budget exceeded');
  return {binding,guard:freeze(parseStrict(wire))};
 }
 function assetViewRead(options,readLedger){
  const b=boundedRead(readLedger,options);let reads=0,bytes=0;
  const before=()=>{b.check();if(++reads>512)fail('limit-exceeded','Spatial view read count budget exceeded');};
  return {check:b.check,ledger:Object.freeze({
   async read(id){before();const item=await b.ledger.read(id);bytes+=item.bytes.length;
    if(bytes>8388608)fail('limit-exceeded','Spatial view read byte budget exceeded');return item;},
   async list(){before();const rows=await b.ledger.list();
    if(!Array.isArray(rows)||rows.length>10000)fail('limit-exceeded','Spatial view policy inventory budget exceeded');return rows;},
  })};
 }
 async function authorizeView(authorization,scope,options={},readLedger){
  assetOptions(options);
  if(!readLedger||typeof readLedger.read!=='function'||typeof readLedger.list!=='function')
   fail('unavailable','Shared asset read budget is required');
  const state=emptyKey(authorization)?deliveries.get(authorization):undefined;
  if(state?.kind!=='spatial-asset-view'||state.scopeDigest!==digest(scope))
   fail('rights-blocked','Original spatial view authorization required');
  const b=assetViewRead(options,readLedger),permits=[];
  const epoch=await policyEpoch(b.ledger);b.check();
  for(const guard of state.guards)permits.push(await fence(guard,b.ledger,b.check));
  // Recheck the primary scope after comparison reads, then close the shared
  // policy epoch. Earlier finite horizons still constrain the returned permit.
  if(state.guards.length===2)permits.push(await fence(state.guards[0],b.ledger,b.check));
  if(await policyEpoch(b.ledger)!==epoch)fail('rights-blocked','Spatial view policy changed');
  b.check();return deliveryPermit(...permits);
 }
 function assetState(scope,descriptor,authorization){
  const state=emptyKey(authorization)?deliveries.get(authorization):undefined;
  if(state?.kind!=='spatial-asset'||state.scopeDigest!==digest(scope)
   ||state.descriptorDigest!==digest(descriptor))
   fail('rights-blocked','Original spatial asset delivery authorization required');
  return state;
 }
 function spatialAssetView(input){
  if(!hasSpatialAssetPins)fail('unavailable','No owner-pinned spatial assets configured');
  if(!plain(input)||Object.keys(input).sort().join(',')!=='comparison,current,purpose'
   ||input.purpose!==purpose)
   fail('rights-blocked','Exact spatial asset view purpose required');
  const primary=viewGuard(input.current),comparison=input.comparison===null?null:viewGuard(input.comparison);
  const scope=validateAssetScope({purpose,projection:primary.binding,comparison:comparison?.binding??null});
  const viewAuthorization=Object.freeze({});
  deliveries.set(viewAuthorization,Object.freeze({kind:'spatial-asset-view',scopeDigest:digest(scope),
   guards:Object.freeze(comparison?[primary.guard,comparison.guard]:[primary.guard])}));
  return {scope,viewAuthorization};
 }
 async function spatialAssetChoices(input,options={}){
  assetOptions(options);
  const {scope,viewAuthorization}=spatialAssetView(input);
  return assetBackend.choices(scope,{...options,viewAuthorization});
 }
 async function spatialAssetContext(input,occurrenceRef,options={}){
  assetOptions(options);
  const {scope,viewAuthorization}=spatialAssetView(input);
  const resolved=await assetBackend.resolve(scope,occurrenceRef,{...options,viewAuthorization});
  if(!emptyKey(resolved.authorization))fail('unavailable','Asset backend authorization contract failed');
  // The key is the backend's ORIGINAL frozen empty object. Do not serialize,
  // clone or replace it; the transport separately clones only the descriptor.
  deliveries.set(resolved.authorization,Object.freeze({kind:'spatial-asset',scope,descriptor:resolved.descriptor,
   scopeDigest:digest(scope),descriptorDigest:digest(resolved.descriptor)}));
  return Object.freeze({scope,descriptor:resolved.descriptor,authorization:resolved.authorization});
 }
 async function authorizeSpatialAsset(scope,descriptor,authorization,options={}){
  assetOptions(options);assetState(scope,descriptor,authorization);
  return deliveryPermit(await assetBackend.authorize(scope,descriptor,authorization,options));
 }
 async function spatialAssetBytes(scope,descriptor,authorization,options={}){
  assetOptions(options,true);assetState(scope,descriptor,authorization);
  return assetBackend.readBytes(scope,descriptor,authorization,options);
 }
 async function load(product,viewCutoff,requestedPurpose=purpose,options={}){
  const readLedger=options.readLedger??ledger;
  const budget=()=>{if(options.signal?.aborted)throw Error('cancelled');if(options.deadline!==undefined&&performance.now()>=options.deadline)throw Error('execution-inspection-time-budget');};budget();
  if(purpose!==undefined&&requestedPurpose!==purpose)fail('rights-blocked','Requested purpose is outside this reader scope');
  const epoch=await policyEpoch(readLedger);
  const id=projectionRefs[product];if(!id)fail('unavailable','No admitted recorded projection for this product');
  const retained=await readLedger.read(id);
  if(retained.row.predicate!=='wls:recorded-projection')fail('unavailable','Projection document binding failed');
  const boundPurpose=retained.row.data.candidate.assertion.metadata?.purpose;
  if(boundPurpose!==undefined&&boundPurpose!==requestedPurpose)fail('rights-blocked','Projection purpose does not match this read');
  if(Math.max(parseTime(retained.row.data.candidate.knownAt),parseTime(retained.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Projection result was unavailable at this view cutoff');
  const document=parseStrict(retained.bytes.toString('utf8'));
  if(!['wls.recorded-projection.v2','wls.recorded-projection.v3'].includes(document.schema)||document.product!==product)fail('unavailable','Recorded projection contract failed');
  budget();let rows;try{rows=await resolveSourceRows(readLedger,document.inputRefs,{cutoff:document.inputCutoff,product,purpose:requestedPurpose,signal:options.signal,deadline:options.deadline});}catch(error){if(/SOURCE_RIGHTS|CURRENT_ACCESS/.test(error.message))fail('rights-blocked','Current access permission is unavailable or changed');throw error;}
  if(document.schema==='wls.recorded-projection.v3'){
   if(product!=='procurement')fail('unavailable','Revision reviews are outside this product');
   const {resolveProcurementRevisions}=await import('../pipeline/procurement.mjs');
   const reviewed=await resolveProcurementRevisions(readLedger,rows,{inputRefs:document.inputRefs,reviewScopes:document.reviewScopes,cutoff:document.inputCutoff});
   if(digest(reviewed.decisionRefs)!==digest(document.reviewDecisionRefs))fail('unavailable','Pinned revision decision membership changed');rows=reviewed.rows;
  }
  if(JSON.stringify(rows.map(r=>r.id))!==JSON.stringify(document.sourceRowIds))fail('unavailable','Pinned source membership changed');
  const occurrence=await readLedger.read(document.occurrenceRef);
  if(Math.max(parseTime(occurrence.row.data.candidate.knownAt),parseTime(occurrence.row.data.ruling.ruledAt))>parseTime(viewCutoff))fail('unavailable','Execution result was unavailable at view cutoff');
  // Bind permissions even for an empty normalized document. A zero-row source
  // must not evade expiry checks on cached delivery.
  const accessRows=[];
  for(const ref of document.inputRefs){const item=await readLedger.read(ref),m=item.row.data.candidate.assertion.metadata;accessRows.push({qualificationRef:m.qualificationRecordRef,sourceId:m.sourceId,...(requestedPurpose===undefined?{}:{requiredPurposes:[requestedPurpose]})});}
  const guard={epoch,rows:accessRows,product,purpose:requestedPurpose};await fence(guard,readLedger,budget);budget();return {retained,document,rows,guard};
 }
 return {
  get hasSpatialAssetPins(){return hasSpatialAssetPins;},
  get hasScientificPins(){return hasScientificPins;},
  get hasDomainGraphPins(){return hasDomainGraphPins;},
  spatialAssetChoices,spatialAssetContext,authorizeSpatialAsset,spatialAssetBytes,
  async currentPolicyEpoch(options={}){const b=boundedRead(ledger,options);return policyEpoch(b.ledger);},
  async frozenRetrieval(product,cutoff,registryRefs,scope,{argumentRefs=[],temporalScope=null,contractProfile=null,signal,deadline}={}){
   if(!scope||scope.product!==product||scope.action!=='internal-display'||typeof scope.purpose!=='string'||!scope.purpose.trim()||scope.purpose.length>256||scope.purpose.includes('\0'))fail('rights-blocked','Explicit retrieval purpose is required');
   const checkBudget=()=>{if(signal?.aborted)throw Error('cancelled');if(deadline!==undefined&&performance.now()>=deadline)throw Error('deadline');};checkBudget();
   let inputBytes=0;const temporalProfile=contractProfile===TEMPORAL_PROFILE;
   const loaded=await load(product,cutoff,scope.purpose),{document,rows,guard}=loaded;
   if(!Array.isArray(argumentRefs)||argumentRefs.length>16||new Set(argumentRefs).size!==argumentRefs.length)throw Error('RETRIEVAL_ARGUMENT_REFS');
   const records=new Map(),edges=[],visiting=new Set(),unboundSources=new Set(),qualifiedSources=new Set();
   const internalKinds=new Set(['wls:rights-qualification','wls:source-terms','wls:ncp-occurrence','wls:review-decision','wls:recorded-projection','wls:retrieval-ontology','wls:dependency-role-registry','wls:normalized-source-rows','wls:collector-document']);
   async function visit(id){
    checkBudget();
    if(records.has(id))return;if(visiting.has(id))throw Error('COMPUTATIONAL_DEPENDENCY_CYCLE');if(records.size+visiting.size>=5000)throw Error('RETRIEVAL_CLOSURE_BUDGET');visiting.add(id);
    const item=await ledger.read(id),candidate=item.row.data.candidate;inputBytes+=item.bytes.length;if(inputBytes>67108864)throw Error('RETRIEVAL_CLOSURE_BYTE_LIMIT');checkBudget();
    if(Math.max(parseTime(candidate.knownAt),parseTime(item.row.data.ruling.ruledAt))>parseTime(cutoff))throw Error('RETRIEVAL_DEPENDENCY_AFTER_CUTOFF');
    const record={id,revision:candidate.provenance.artifactDigest},metadata=candidate.assertion.metadata??{},dependencies=[];
    const binding=metadata.accessBinding;
    if(!internalKinds.has(item.row.predicate)&&!binding)fail('rights-blocked','Dependency requires a scoped access binding');
    if(item.row.predicate==='wls:collector-document'){
     if(!metadata.capture||metadata.capture.artifactDigest!==record.revision||typeof metadata.capture.sourceId!=='string'||!metadata.capture.sourceId||binding&&binding.sourceId!==metadata.capture.sourceId)fail('rights-blocked','Collector source qualification does not match its retained capture');
     if(parseTime(metadata.capture.receivedAt)>parseTime(cutoff))throw Error('RETRIEVAL_SOURCE_AFTER_CUTOFF');
     if(!binding)unboundSources.add(id);
    }
    if(binding){
     if(Object.keys(binding).sort().join(',')!=='qualificationRef,sourceId'||typeof binding.sourceId!=='string')fail('rights-blocked','Dependency access binding is unavailable');
     dependencies.push([binding.qualificationRef,'execution-input']);
    }
    if(item.row.predicate==='wls:normalized-source-rows'){
     // Domain/argument dependencies may introduce source rows outside the initial
     // product input list. They receive the same independent rights resolution.
     await resolveSourceRows(ledger,[id],{cutoff,product,purpose:scope.purpose});
     qualifiedSources.add(metadata.rawRecordRef);
     guard.rows.push({qualificationRef:metadata.qualificationRecordRef,sourceId:metadata.sourceId,requiredPurposes:[scope.purpose]});
     dependencies.push([metadata.rawRecordRef,'extracted-from'],[metadata.qualificationRecordRef,'execution-input']);
    }
    if(item.row.predicate==='wls:rights-qualification'){const q=parseStrict(item.bytes.toString('utf8'));for(const gate of Object.values(q.gates))if(gate.reviewedTermsRef)dependencies.push([gate.reviewedTermsRef,'execution-input']);}
    const roleMap=metadata.dependencyRoles;
    if((roleMap!==undefined||metadata.validity!==undefined)&&!temporalProfile)throw Error('RETRIEVAL_TEMPORAL_PROFILE_REQUIRED');
    if(roleMap!==undefined&&(typeof roleMap!=='object'||roleMap===null||Array.isArray(roleMap)||Object.keys(roleMap).sort().join('\0')!==[...(metadata.inputRefs??[])].sort().join('\0')||Object.values(roleMap).some(r=>!DEPENDENCY_ROLES.includes(r))))throw Error('RETRIEVAL_DEPENDENCY_ROLE_BINDING');
    for(const ref of metadata.inputRefs??[])dependencies.push([ref,roleMap?.[ref]??'derived-from']);
    for(const [ref,role] of dependencies){if(!ref)throw Error('RETRIEVAL_DEPENDENCY_MISSING');await visit(ref);edges.push({source:record,role,target:records.get(ref).record});}
    if(binding){
     const retainedPolicy=await ledger.read(binding.qualificationRef),q=parseStrict(retainedPolicy.bytes.toString('utf8'));
     if(retainedPolicy.row.predicate!=='wls:rights-qualification'||!Array.isArray(q.recordRefs)||!q.recordRefs.includes(id))fail('rights-blocked','Dependency qualification scope is unavailable');
     for(const action of ['access','retention','transformation','internal-display'])if(!eligible(q,binding.sourceId,product,action,parseTime(cutoff)))fail('rights-blocked','Dependency historical permission is unavailable');
     guard.rows.push({qualificationRef:binding.qualificationRef,sourceId:binding.sourceId,requiredActions:['access'],requiredPurposes:[scope.purpose]});
    }
    const projected={record,kind:item.row.predicate,value:['wls:retrieval-ontology','wls:dependency-role-registry','wls:retrieval-arguments','wls:retrieval-node','wls:retrieval-relation','wls:scientific-artifact'].includes(item.row.predicate)?parseStrict(item.bytes.toString('utf8')):null,inputRefs:metadata.inputRefs??[]};
    if(temporalProfile&&worldSubject(projected))projected.validity=validityDescriptor(projected.value,metadata.validity);
    else if(metadata.validity!==undefined)throw Error('RETRIEVAL_VALIDITY_SUBJECT_REQUIRED');
    visiting.delete(id);records.set(id,projected);
   }
   // Original source documents can be non-JSON. Their bytes are verified by
   // native readback; only typed registry/metadata documents need parsing.
   const activeDomainRefs=[];await visit(projectionRefs[product]);for(const ref of registryRefs)await visit(ref);
   for(const ref of domainRefs){
    if(temporalProfile){const item=await ledger.read(ref);checkBudget();if(Math.max(parseTime(item.row.data.candidate.knownAt),parseTime(item.row.data.ruling.ruledAt))>parseTime(cutoff))continue;}
    await visit(ref);activeDomainRefs.push(ref);
   }
   for(const ref of argumentRefs)await visit(ref);
   if([...unboundSources].some(id=>!qualifiedSources.has(id)))fail('rights-blocked','Source dependency has no independently qualified binding');
   const effective=temporalScope?.mode==='valid-at-system-as-of'?parseTime(temporalScope.effective_at):null;
   let temporalUnknown=false,selectedDomainRefs=new Set(activeDomainRefs);
   if(temporalProfile){
    const roles=roleRegistry(records.get(registryRefs[1]));
    if(effective!==null){const valid=qualifiedWorldRoots(records,edges,{roots:activeDomainRefs,required:[projectionRefs[product],...registryRefs,...argumentRefs],roles,effective,budget:checkBudget});selectedDomainRefs=valid.selected;temporalUnknown=valid.unknown;for(const id of records.keys())if(!valid.kept.has(id))records.delete(id);}
   }
   for(const ref of argumentRefs){const record=records.get(ref);if(record?.kind==='wls:retrieval-arguments'&&['Aggregate','TemporalJoin','SpatialFilter'].includes(record.value?.kind))record.analysis=await resolveRetainedAnalysis(ledger,record,{kind:record.value.kind,product,purpose:scope.purpose,closureRecords:records,options:{signal,deadline}});}
   const valid=(from,to)=>{if(from===null||from===undefined)return false;const a=parseTime(from),b=to===null?Infinity:parseTime(to);if(b<=a)throw Error('DOMAIN_VALID_INTERVAL');return effective===null||a<=effective&&effective<b;};
   const selectedRows=effective===null?rows:rows.filter(row=>{if(!row.effectiveFrom||row.effectiveTo==null&&row.effectiveEndKind!=='declared-open'){temporalUnknown=true;return false;}return valid(row.effectiveFrom,row.effectiveTo);});
   const documents=document.inputRefs.filter(id=>effective===null||selectedRows.some(row=>row.admissionRef===id)).map(id=>({record:records.get(id).record,text:selectedRows.filter(r=>r.admissionRef===id).map(r=>r.summary).join('\n'),embedding:null}));
   const domainNodes=[],relations=[];
   const exactKeys=(v,keys)=>v&&Object.keys(v).sort().join(',')===keys.split(',').sort().join(',');
   for(const ref of activeDomainRefs){if(!selectedDomainRefs.has(ref))continue;const r=records.get(ref),v=r.value;
    if(r.kind==='wls:retrieval-node'){
     if(!exactKeys(v,'schema,node_type,text,effective_from,effective_to')||v.schema!=='wls.retrieval-domain-node.v1'||typeof v.node_type!=='string'||!v.node_type||v.node_type.length>256||typeof v.text!=='string'||Buffer.byteLength(v.text)>4096||!r.inputRefs.length)throw Error('DOMAIN_NODE_CONTRACT');
     if(v.effective_from===null){if(effective!==null){temporalUnknown=true;continue;}if(v.effective_to!==null)throw Error('DOMAIN_VALID_INTERVAL');}else if(!valid(v.effective_from,v.effective_to))continue;
     domainNodes.push({record:r.record,nodeType:v.node_type});documents.push({record:r.record,text:v.text,embedding:null});
    }else if(r.kind!=='wls:retrieval-relation')throw Error('DOMAIN_ROOT_TYPE');
   }
   const nodeRecords=new Map(domainNodes.map(n=>[n.record.id,n.record]));
   for(const ref of activeDomainRefs){if(!selectedDomainRefs.has(ref))continue;const r=records.get(ref),v=r.value;if(r.kind!=='wls:retrieval-relation')continue;
    if(!exactKeys(v,'schema,source_ref,target_ref,relation_type,effective_from,effective_to')||v.schema!=='wls.retrieval-domain-relation.v1'||!r.inputRefs.includes(v.source_ref)||!r.inputRefs.includes(v.target_ref)||!domainRefs.includes(v.source_ref)||!domainRefs.includes(v.target_ref)||typeof v.relation_type!=='string'||!v.relation_type||v.relation_type.length>256)throw Error('DOMAIN_RELATION_CONTRACT');
    if(v.effective_from===null){if(effective!==null){temporalUnknown=true;continue;}if(v.effective_to!==null)throw Error('DOMAIN_VALID_INTERVAL');}else if(!valid(v.effective_from,v.effective_to))continue;
    if(nodeRecords.has(v.source_ref)&&nodeRecords.has(v.target_ref))relations.push({record:r.record,source:nodeRecords.get(v.source_ref),target:nodeRecords.get(v.target_ref),relation_type:v.relation_type});
   }
   const uniqueEdges=[...new Map(edges.filter(e=>records.has(e.source.id)&&records.has(e.target.id)).map(e=>[digest(e),e])).values()];const permit=await fence(guard);
   const value={documents,relations,domainNodes,records:[...records.values()],prerequisites:uniqueEdges,coverage:temporalUnknown?{state:'partial',reason:'Effective interval is unknown for part of this scope.'}:document.coverage,currentAccessEpoch:guard.epoch,guardProjectionRef:projectionRefs[product]};
   guard.retrievalCutoff=cutoff;checkBudget();deliveryPermit(permit);deliveries.set(value,guard);return value;
  },
  async retrievalPacket(frozen,selected,options={}){const guard=deliveries.get(frozen);if(!guard)fail('rights-blocked','Packet is not bound to an authorized projection');if(Object.keys(options).some(k=>!['cutoff','createdAt','signal','deadline','occurrenceRefs'].includes(k))||options.cutoff!==guard.retrievalCutoff)throw Error('PACKET_FROZEN_SCOPE_REQUIRED');await fence(guard);const packet=await assembleNativePacket(ledger,frozen,selected,{product:guard.product,purpose:guard.purpose,...options});guard.packetChecks??=[];if(guard.packetChecks.length>=16)throw Error('PACKET_DELIVERY_BUDGET');guard.packetChecks.push(packet.authorizeBytes);deliveryPermit(await fence(guard));return packet;},
  async authorizeDelivery(value,options={}){
   if(investigations.has(value)){
    const saved=investigations.get(value);
    if(digest(value)!==saved.digest)fail('rights-blocked','Original investigation required');
    const permits=[];
    for(const child of saved.children)permits.push(await productAnalysis.authorizeDelivery(child,options));
    return deliveryPermit(...permits);
   }
   if(graphBackend.has(value))return graphBackend.authorizeDelivery(value,options);
   if(productAnalysis.has(value))return productAnalysis.authorizeDelivery(value,options);
   if(scientificBackend.has(value))return scientificBackend.authorizeDelivery(value,options);
   const guard=deliveries.get(value);if(!guard)fail('rights-blocked','Delivery is not bound to an authorized read');
   if(guard.kind==='spatial-asset')return authorizeSpatialAsset(guard.scope,guard.descriptor,value,options);
   if(guard.kind==='spatial-asset-view')fail('rights-blocked','Spatial view keys require their complete bound scope');
   const b=boundedRead(ledger,options);return fence(guard,b.ledger,b.check);
  },
  scientificContext(args,options={}){return scientificBackend.context(args,options);},
  domainContext(args,options={}){return graphBackend.context(args,options);},
  async executionContext({product,projectionRef,cutoff},options={}){
   if(projectionRefs[product]!==projectionRef)fail('unavailable','Execution history does not match the pinned product projection');
   if(Object.keys(options).some(k=>!['ref','signal'].includes(k))||options.ref!==undefined&&(typeof options.ref!=='string'||!options.ref||options.ref.length>256||options.ref.includes('\0')))fail('malformed','Invalid execution inspection reference');
   const deadline=performance.now()+3000;
   const b=boundedRead(ledger,{signal:options.signal,deadline});b.check();
   const {document,rows,guard}=await load(product,cutoff,purpose,{signal:options.signal,deadline,readLedger:b.ledger});
   const value=await productExecutions(b.ledger,{document,rows,product,projectionRef,cutoff,purpose},{...options,deadline});
   await deliver(value,guard,b.ledger,b.check);b.check();
   return value;
  },
  analysisContext(args,options={}){return productAnalysis.context(args,options);},
  async investigationContext({cutoff}={},options={}){
   if(typeof cutoff!=='string'||!cutoff)fail('malformed','Investigation cutoff required');
   parseTime(cutoff);const children=[];
   const value=await loadInvestigation({cutoff,purpose,projectionRefs,load:async(product,projectionRef)=>{
    const child=await productAnalysis.context({product,projectionRef,cutoff},options);children.push(child);return child;
   }});
   investigations.set(value,{children,digest:digest(value)});return value;
  },
  async query(params){
   for(const key of params.keys())if(!['product','cutoff','mode','limit','cursor','snapshot'].includes(key)||params.getAll(key).length!==1)fail('malformed','Unknown or duplicate parameter');
   const product=params.get('product')??'corridor',cutoff=params.get('cutoff');
   if(!['corridor','materials','procurement'].includes(product)||!cutoff)fail('malformed','Product and explicit view cutoff required');
   const mode=params.get('mode')??'system-available-as-of';if(mode!=='system-available-as-of')fail('unsupported','Recorded view currently requires system-available-as-of');
   parseTime(cutoff);const limit=Number(params.get('limit')??100);if(!/^[1-9]\d{0,2}$/.test(params.get('limit')??'100')||limit>100)fail('limit-exceeded','Page limit 1..100');
   const {retained,document,rows,guard}=await load(product,cutoff);
   const binding=digest({projection:projectionRefs[product],digest:retained.row.data.candidate.provenance.artifactDigest,cutoff,product,limit});
   const snapshot='recorded-projection:'+binding.slice(7);let offset=0;
   guard.projectionBinding=Object.freeze({product,cutoff,projectionId:snapshot,
    projectionRef:projectionRefs[product],dataMode:'recorded'});
   if(params.has('snapshot')&&params.get('snapshot')!==snapshot)fail('stale','Pinned snapshot mismatch');
   if(params.has('cursor')){
    try{if(params.get('snapshot')!==snapshot)throw Error();const token=params.get('cursor');if(token.length>1024||!/^[\w-]+$/.test(token))throw Error();
     const c=parseStrict(Buffer.from(token,'base64url').toString());if(Object.keys(c).sort().join(',')!=='binding,offset'||c.binding!==binding||!Number.isSafeInteger(c.offset)||c.offset<0||c.offset>rows.length)throw Error();offset=c.offset;
    }catch{fail('stale','Recorded cursor binding failed');}
   }
   const selected=rows.slice(offset,offset+limit).map(row=>({...row,assertion:{value:row.summary,availableAt:row.availableAt,
    clocks:{usable:{value:row.availableAt},publication:{value:row.publisherPublishedAt??null},event:{value:row.eventAt},received:{value:row.receivedAt},admitted:{value:row.admittedAt},effectiveStart:{value:row.effectiveFrom??null},effectiveEnd:{value:row.effectiveTo??null},correctionLearned:{value:row.correctionLearnedAt??null},trustedTimestamp:{value:null}},
    support:row.support.map(s=>({...s,digest:s.spanDigest,artifactRef:row.admissionRef}))}}));
   return deliver({schemaId:'wls.ProjectionEnvelope.v2',schemaVersion:'2.0.0',id:snapshot,dataMode:'recorded',canonicalAdmission:true,
    admissionRef:projectionRefs[product],releaseRef:retained.row.data.releaseId,cutoff,inputCutoff:document.inputCutoff,queryMode:mode,
    availableAt:retained.row.data.candidate.knownAt,executionRef:document.occurrenceRef,inputRefs:document.inputRefs,coverage:document.coverage,limitations:[document.scope],rows:selected,
    parameters:[{name:'product',value:product}],
    nextCursor:offset+limit<rows.length?Buffer.from(JSON.stringify({binding,offset:offset+limit})).toString('base64url'):null,outputRefs:selected.map(r=>r.id)},guard);
  },
  async evidence(id){
   // Only source-row documents reachable through this reader's pinned products.
   for(const product of Object.keys(projectionRefs)){
    const {document,guard}=await load(product,new Date().toISOString());
    if(!document.inputRefs.includes(id))continue;
    const rows=await resolveSourceRows(ledger,[id],{cutoff:document.inputCutoff,product,purpose:guard.purpose});
    return deliver({id,kind:'exact-source-support',rows:rows.map(r=>({id:r.id,support:r.support,sourceUrl:r.sourceUrl})),internalDisplay:true,exportPermission:'not-granted-by-read-route'},guard);
   }
   fail('not-found','Evidence is not in the pinned projection');
  },
  async analysis(product){const {document,guard}=await load(product,new Date().toISOString());return deliver(await reopenRetained(ledger,document.occurrenceRef),guard);}
 };
}
