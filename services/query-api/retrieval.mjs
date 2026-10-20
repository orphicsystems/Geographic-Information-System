/** D1 read projections over the existing recorded reader and native Ledger.
 * Cache entries are rebuildable immutable projections, never canonical evidence.
 * No collection, model upload, analytical execution or admission route exists.
 */
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {request as readRequest,result as readResult} from '../../contracts/retrieval/validate.ts';
import {manifest,semanticIdentity} from '../../contracts/retrieval/manifests.ts';
import {QueryError} from './query.mjs';
import {compilePlan,validateDomain,ontologyProfile} from './retrieval-plan.mjs';
import {PACKET_ADAPTER,validatePacketSidecar} from './retrieval-packet.mjs';
import {TEMPORAL_PROFILE} from './retrieval-validity.mjs';
import {PAGED_PROFILE,preparePages,selectPage} from './retrieval-pages.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
const hostRecipe=['./retrieval.mjs','./recorded.mjs','./query.mjs','./retrieval-plan.mjs','./retrieval-pages.mjs','./retrieval-index.mjs','./retrieval-analysis.mjs','./retrieval-semantic.mjs','./retrieval-packet.mjs','./retrieval-validity.mjs','../../contracts/json-schema/wls.retrieval-validity.v1.json','../../contracts/json-schema/wls.read-chronological-input.v1.json','../../contracts/json-schema/wls.retrieval-native-packet-member.v1.json','../../contracts/json-schema/wls.retrieval-packet-mapping.v1.json','../../contracts/json-schema/wls.retrieval-packet-sidecar.v1.json','../pipeline/read-analysis.mjs','../pipeline/lineage.mjs','../../contracts/codec.ts','../../contracts/json-wire.ts','../../contracts/measurement.ts','../../contracts/json-schema/wls.quantity-basis.v2.json','../pipeline/procurement.mjs','../pipeline/decisions.mjs','../pipeline/access.mjs','../pipeline/delivery-permit.mjs','../pipeline/runtime.mjs','../../contracts/retrieval/validate.ts','../../contracts/retrieval/manifests.ts'].map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL(path,import.meta.url))).digest('hex')}));
const hostRecipeDigest=digest(hostRecipe);
export function attachRetrieval(reader,{kernel,principalRef,ontologyRef,roleRegistryRef,cache=null,index=null}){
 if(!principalRef||!ontologyRef||!roleRegistryRef||typeof reader.frozenRetrieval!=='function')throw Error('EXPLICIT_RETRIEVAL_BINDINGS_REQUIRED');
 const baseAuthorize=reader.authorizeDelivery.bind(reader),requests=new Map(),artifacts=new Map(),guards=new WeakMap(),indexGuards=new WeakMap();let pending=0,tail=Promise.resolve();
 const id=kind=>kind+':'+randomUUID();
 const artifact=(kind,value,guard,owned)=>{const ref=id(kind);if(Buffer.byteLength(JSON.stringify(value))>1048576)throw Error('artifact-budget');artifacts.set(ref,{value:structuredClone(value),guard});owned.push(ref);return ref;};
 const check=async(guard,options)=>{
  if(guard===null)return deliveryPermit(); // Request metadata without retained evidence.
  const first=deliveryPermit(await baseAuthorize(guard,options));
  const binding=indexGuards.get(guard);
  if(binding){
   try{await index.resolve(binding.context,indexCorpus(guard),{exact:binding.generationRef});}
   catch{throw new QueryError('unavailable','Pinned index generation is unavailable');}
   return deliveryPermit(first,await baseAuthorize(guard,options));
  }
  return deliveryPermit(first);
 };
 const cacheBindings={principalRef,ontologyRef,roleRegistryRef};
 // Access epochs are current serving facts, not historical content identity.
 const closure=f=>digest({documents:f.documents,relations:f.relations,domainNodes:f.domainNodes??[],records:f.records,prerequisites:f.prerequisites,coverage:f.coverage,projectionRef:f.guardProjectionRef});
 const indexCorpus=f=>({documents:f.documents,relations:f.relations,domainNodes:f.domainNodes??[]});
 const indexContext=(f,r,snapshotRef)=>({principalRef,product:r.requested_scope.product,purpose:r.requested_scope.purpose,policyEpoch:f.currentAccessEpoch,snapshotRef,recipeDigest:hostRecipeDigest});
 const checkIndex=async(f,r,snapshotRef,exact)=>{if(!index)throw Error('index-generation-unavailable');const first=deliveryPermit(await baseAuthorize(f));const context=indexContext(f,r,snapshotRef),result=await index.resolve(context,indexCorpus(f),{...(exact?{exact}:{})});deliveryPermit(first,await baseAuthorize(f));indexGuards.set(f,{context,generationRef:result.generationRef});return result;};
 const freeze=(r,options)=>reader.frozenRetrieval(r.requested_scope.product,r.temporal_scope.system_cutoff,[ontologyRef,roleRegistryRef],r.requested_scope,{argumentRefs:r.intent.type==='typed_plan'?[...new Set(r.intent.nodes.map(n=>n.arguments_ref))]:[],temporalScope:r.temporal_scope,contractProfile:r.contract_profile_ref,...options});
 const attestation=(guard,snapshot,scope,owned)=>artifact('current-access-attestation',{schema:'wls.current-access-attestation.v1',semantic_snapshot_ref:snapshot,principal_ref:principalRef,authorization_epoch:guard.currentAccessEpoch,scope,checked_at:new Date().toISOString(),verdict:'allow'},guard,owned);
 function profile(r){
  if(!['wls:retrieval-cpu.v1',TEMPORAL_PROFILE].includes(r.contract_profile_ref)||!['wls:interactive.v1',PAGED_PROFILE].includes(r.budget_profile_ref)||r.branch_policy_ref!=='wls:baseline.v1')throw Error('profile-unavailable');
  if(r.data_mode!=='admitted'||r.requested_scope.action!=='internal-display'||!['system-available-as-of','valid-at-system-as-of','current-retained'].includes(r.temporal_scope.mode)||r.spatial_scope||r.page_request||r.analytical_operation_refs.some(op=>!['wls.read.aggregate.v1','wls.read.temporal-join.v1','wls.read.chronological-paths.v1','wls.geo.route-region-intersection.v1','wls.geo.region-intersection.v1'].includes(op))||!['structured_result','graph_view','evidence_packet'].includes(r.output_kind))throw Error('feature-unavailable');
  if(r.analytical_operation_refs.includes('wls.read.chronological-paths.v1')&&r.contract_profile_ref!==TEMPORAL_PROFILE)throw Error('chronological-profile-unavailable');
  if(r.temporal_scope.mode==='current-retained'&&r.contract_profile_ref!==TEMPORAL_PROFILE)throw Error('current-retained-profile-unavailable');
  if(r.output_kind==='evidence_packet'&&(r.intent.type!=='typed_plan'||r.budget_profile_ref!== 'wls:interactive.v1'))throw Error('packet-profile-unavailable');
  if(r.intent.type==='text'&&(r.relation_type_refs.length||r.analytical_operation_refs.length||r.model_profile_ref))throw Error('text-relation-scope-unavailable');
  if(r.intent.type==='typed_plan'&&r.entity_refs.length)throw Error('typed-plan-requires-explicit-resolve-node');
 }
 const packetSidecar=(result,guard,owned)=>artifact('retrieval-packet-sidecar',validatePacketSidecar({schema:'wls.retrieval-packet-sidecar.v1',adapter_profile_ref:PACKET_ADAPTER,normalized_request_ref:result.normalized_request_ref,semantic_snapshot_ref:result.semantic_snapshot_ref,build_manifest_ref:result.build_manifest_ref,current_access_attestation_ref:result.current_access_attestation_ref,candidate_manifest_ref:result.candidate_manifest_ref,exposure_manifest_ref:result.exposure_manifest_ref,native_packet_ref:result.evidence_packet_adapter.native_packet_ref,native_packet_digest:result.evidence_packet_adapter.native_packet_digest,mapping_manifest_ref:result.evidence_packet_adapter.mapping_manifest_ref,operation_status:result.operation_status,coverage:result.coverage}),guard,owned);
 async function delivery(result,entry,r,requestDigest,token){
  await service.authorizeDelivery(result);
  if(!guards.has(result))return result;
  const guard=guards.get(result);
  const fresh={...structuredClone(result),result_id:id('retrieval-result'),current_access_attestation_ref:attestation(guard,result.semantic_snapshot_ref,r.requested_scope,entry.owned)};
  if(r.budget_profile_ref===PAGED_PROFILE){
   const candidate=artifacts.get(result.candidate_manifest_ref);if(!candidate)throw new QueryError('unavailable','Retained page is unavailable');
   let selected,page;try{({selected,page}=selectPage(candidate.value.paging,{request:r,requestDigest,snapshotRef:result.semantic_snapshot_ref,principalRef,token}));}catch{throw new QueryError('stale','Page token is outside the pinned result scope');}
   fresh.page=page;fresh.outputs=[{...fresh.outputs[0],ref:selected.output_ref,provenance_refs:selected.record_refs.map(r=>r.id)}];
   if(!artifacts.has(selected.output_ref))throw new QueryError('unavailable','Retained page artifact is unavailable');
   fresh.exposure_manifest_ref=artifact('retrieval-exposure',{schema:'wls.retrieval-exposure.v1',retrieved:candidate.value.rerank_candidates,model_exposed:[],cited:[],delivered:selected.record_refs},guard,entry.owned);
  }else if(token!==undefined)throw new QueryError('stale','Paging is unavailable for this budget profile');
  // Reattestation runs periodically in native clients. Bound these transient
  // delivery artifacts separately from the immutable retained computation.
  entry.transient??=[];entry.transient.push(fresh.current_access_attestation_ref);
  if(fresh.evidence_packet_adapter){fresh.evidence_packet_adapter.retrieval_sidecar_ref=packetSidecar(fresh,guard,entry.owned);entry.transient.push(fresh.evidence_packet_adapter.retrieval_sidecar_ref);}
  if(fresh.exposure_manifest_ref!==result.exposure_manifest_ref)entry.transient.push(fresh.exposure_manifest_ref);
  while(entry.transient.length>64){const old=entry.transient.shift();artifacts.delete(old);entry.owned.splice(entry.owned.indexOf(old),1);}
  guards.set(fresh,guard);const permit=await check(guard);readResult(JSON.stringify(fresh));deliveryPermit(permit);return fresh;
 }
 const service={
  async reopenRetrieval(raw,{signal}={}){return service.retrieval(raw,{signal,retainedOnly:true});},
  async retrieval(raw,{signal,retainedOnly=false}={}){
   const started=performance.now(),parsed=readRequest(raw),{page_request,...r}=parsed,token=page_request?.continuation_token,requestDigest=digest(r),previous=requests.get(r.request_id);
   if(token!==undefined&&r.budget_profile_ref!==PAGED_PROFILE)throw new QueryError('stale','Paging is unavailable for this budget profile');
   if(previous){if(previous.digest!==requestDigest)throw new QueryError('malformed','Request ID conflicts with prior parameters');return delivery(await previous.promise,previous,r,requestDigest,token);}
   if(token!==undefined&&!cache)throw new QueryError('stale','Retained page is unavailable');
   if(pending>=8)throw new QueryError('unavailable','Retrieval queue is full');
   const entry={digest:requestDigest,owned:[],promise:null};
   const operation=async()=>{
    const owned=entry.owned;
    const base={schema:'wls.retrieval-result.v1',contract_profile_ref:r.contract_profile_ref,request_id:r.request_id,result_id:id('retrieval-result'),attempt_id:id('retrieval-attempt'),normalized_request_ref:id('normalized-request'),operation_status:'unavailable',answer_disposition:'unavailable',branch_results:[],coverage:{state:'unavailable',reason_codes:['request-not-executed']},budget_usage:{budget_profile_ref:r.budget_profile_ref,stages:[]},outputs:[],limitations:[],errors:[],page:{ordinal:0,total:null,terminal:true}};
    base.normalized_request_ref=artifact('normalized-request',r,null,owned);
    let frozen;
    try{
     profile(r);if(signal?.aborted)throw Error('cancelled');if(performance.now()-started>=10000)throw Error('deadline');
     const cacheKey=cache?.key(cacheBindings,r.request_id);
     if(cache){
      let saved=await cache.lookup(cacheKey);
      if(token!==undefined&&!saved)throw Error('retained-page-unavailable');
      if(retainedOnly&&!saved)throw Error('retained-result-unavailable');
      if(!saved&&!await cache.claim(cacheKey,requestDigest))saved=await cache.lookup(cacheKey);
      if(saved){
       if(saved.claim.requestDigest!==requestDigest)throw new QueryError('malformed','Request ID conflicts with retained parameters');
       if(!saved.result)throw Error('retained-publication-unavailable');
       const stored=saved.result;readResult(JSON.stringify(stored.result));
       if(stored.result.outputs.length){
        frozen=await freeze(r,{signal,deadline:started+10000});
        if(closure(frozen)!==stored.closureDigest)throw Error('retained-snapshot-unavailable');await check(frozen);
       }
       if(stored.result.evidence_packet_adapter){
        const adapter=stored.result.evidence_packet_adapter,native=stored.artifacts.find(a=>a.ref===adapter.native_packet_ref)?.value,mapping=stored.artifacts.find(a=>a.ref===adapter.mapping_manifest_ref)?.value;
        if(!native||native.packetDigest!==adapter.native_packet_digest)throw Error('retained-packet-unavailable');
        const verified=await reader.retrievalPacket(frozen,native.investigation.selectedRefs,{cutoff:r.temporal_scope.system_cutoff,createdAt:native.createdAt,occurrenceRefs:native.investigation.occurrenceRefs,signal,deadline:started+10000});
        if(digest(verified.native)!==digest(native)||digest(verified.mapping)!==digest(mapping))throw Error('retained-packet-binding');
       }
       const transient=owned.shift();artifacts.delete(transient);
       for(const a of stored.artifacts){if(typeof a.ref!=='string'||artifacts.has(a.ref)||digest(a.value)!==a.digest)throw Error('retained-artifact-binding');artifacts.set(a.ref,{value:a.value,guard:frozen??null});owned.push(a.ref);}
       for(const ref of [stored.result.normalized_request_ref,stored.result.candidate_manifest_ref,stored.result.build_manifest_ref,stored.result.exposure_manifest_ref].filter(Boolean))if(!owned.includes(ref))throw Error('retained-artifact-missing');
       Object.assign(base,structuredClone(stored.result),{result_id:id('retrieval-result')});
       const indexRef=artifacts.get(base.build_manifest_ref)?.value.index_generation_ref;
       if(indexRef)await checkIndex(frozen,r,base.semantic_snapshot_ref,indexRef);
       if(frozen){base.current_access_attestation_ref=attestation(frozen,base.semantic_snapshot_ref,r.requested_scope,owned);guards.set(base,frozen);}
       readResult(JSON.stringify(base));return base;
      }
     }
     if(retainedOnly)throw Error('retained-result-unavailable');
     frozen=await freeze(r,{signal,deadline:started+10000});
     const ontology=frozen.records.find(x=>x.record.id===ontologyRef),roles=frozen.records.find(x=>x.record.id===roleRegistryRef);
     if(ontology?.kind!=='wls:retrieval-ontology'||roles?.kind!=='wls:dependency-role-registry'||roles.value?.schema!=='wls.dependency-role-registry.v1'||JSON.stringify(Object.keys(roles.value.roles).sort())!==JSON.stringify(['derived-from','execution-input','extracted-from','model-input']))throw Error('registry-unavailable');
     if(Object.values(roles.value.roles).some(v=>!v||Object.keys(v).join(',')!=='world_valid_required'||typeof v.world_valid_required!=='boolean')||frozen.prerequisites.some(e=>!Object.hasOwn(roles.value.roles,e.role)))throw Error('registry-unavailable');
     const signatures=ontologyProfile(ontology.value);validateDomain(frozen,ontology.value);
     if(r.relation_type_refs.some(ref=>!signatures.has(ref)))throw Error('relation-profile-unavailable');
     if(r.contract_profile_ref!==TEMPORAL_PROFILE&&r.temporal_scope.mode==='valid-at-system-as-of'&&Object.values(roles.value.roles).some(v=>v.world_valid_required))throw Error('world-valid-dependency-profile-unavailable');
     const plan=compilePlan(r,frozen,ontology.value);
     const blocks={};const build=(kind,entries,order,key)=>{const m=manifest(kind,entries,order,key);Object.assign(blocks,m.blocks);return m.rootDigest;};
     const recordRoot=build('eligible-records',frozen.records.map(x=>x.record),'wls.record-id-revision-order.v1',r=>[r.id,r.revision]);
     const dependencyRoot=build('prerequisite-edges',frozen.prerequisites,'wls.prerequisite-order.v1',e=>[e.source.id,e.source.revision,e.role,e.target.id,e.target.revision]);
     const ontologyRoot=build('ontology-revisions',[ontology.record],'wls.record-id-revision-order.v1',r=>[r.id,r.revision]);
     const policyRoot=build('historical-policy-revisions',frozen.records.filter(x=>['wls:rights-qualification','wls:source-terms'].includes(x.kind)).map(x=>x.record),'wls.record-id-revision-order.v1',r=>[r.id,r.revision]);
     const identityRoot=build('identity-adjudications',[],'wls.record-id-revision-order.v1',r=>[r.id,r.revision]);
     const coverageRoot=build('semantic-coverage',[{scope:r.requested_scope.product,state:frozen.coverage.state,reason:frozen.coverage.reason??'declared-scope'}],'wls.coverage-scope-order.v1',r=>[r.scope]);
     const semantic={schema:'wls.semantic-projection.v1',contractProfile:r.contract_profile_ref,adapterVersions:{kernel:kernel.semanticAdapterVersion,readProjection:hostRecipeDigest,tokenizer:'wls.nfkc-casefold-alnum.v1'},ontologyManifestRoot:ontologyRoot,dependencyRoleRegistryRevision:roles.record.revision,knowledgeMode:r.temporal_scope.mode,cutoff:r.temporal_scope.system_cutoff,effectiveScope:r.temporal_scope.effective_at??null,canonicalSelectionPredicate:{pinnedProjectionRef:frozen.guardProjectionRef,dataMode:r.data_mode},product:r.requested_scope.product,purpose:r.requested_scope.purpose,historicalPolicyManifestRoot:policyRoot,identityAdjudicationManifestRoot:identityRoot,recordManifestRoot:recordRoot,dependencyManifestRoot:dependencyRoot,coverageManifestRoot:coverageRoot};
     const semanticDigest=semanticIdentity(semantic),snapshotRef='semantic-snapshot:'+semanticDigest.slice(7);
     if(r.snapshot_requirement.type==='exact'&&r.snapshot_requirement.semantic_snapshot_ref!==snapshotRef)throw Error('snapshot-unavailable');
     const indexed=index||r.snapshot_requirement.index_generation_ref?await checkIndex(frozen,r,snapshotRef,r.snapshot_requirement.index_generation_ref):null;
     const accessRef=attestation(frozen,snapshotRef,r.requested_scope,owned);
     const seeds=r.entity_refs.map(ref=>{const d=frozen.documents.find(d=>d.record.id===ref);if(!d)throw Error('exact-evidence-unavailable');return d.record;});
     const timeoutMs=Math.floor(10000-(performance.now()-started));await check(frozen);
     const corpus=indexed?.manifest.corpus??frozen;
     const kernelScope={documents:corpus.documents,relations:corpus.relations,...(plan?{plan}:{})};
     const output=await kernel.execute({schema:'wls.retrieval-kernel.v1',snapshot_ref:snapshotRef,access_attestation_ref:accessRef,snapshot_digest:digest(kernelScope),...kernelScope,query:plan?'':r.intent.text,query_vector:null,seeds:plan?[]:seeds,transitions:[],accepting:[]},{signal,timeoutMs});
     await check(frozen);
     if(r.budget_profile_ref===PAGED_PROFILE)output.paging=preparePages(output,{request:r,requestDigest,snapshotRef,principalRef,artifact:(kind,value)=>artifact(kind,value,frozen,owned)});
     const candidateRef=artifact('retrieval-candidates',output,frozen,owned),buildRef=artifact('retrieval-build-manifest',{schema:'wls.snapshot-manifest.v1',semantic,semantic_digest:semanticDigest,blocks,input_record_refs:frozen.records.map(x=>x.record),kernel_code_digest:kernel.codeDigest,host_recipe:hostRecipe,normalized_request:r,...(indexed?{index_generation_ref:indexed.generationRef,index_profile:indexed.manifest.profile,index_corpus_digest:indexed.manifest.corpus_digest}:{}),built_at:new Date().toISOString()},frozen,owned);
     const exposureRef=artifact('retrieval-exposure',{schema:'wls.retrieval-exposure.v1',retrieved:output.rerank_candidates,model_exposed:[],cited:[],delivered:output.generation_candidates},frozen,owned);
     const coverage=frozen.coverage.state==='complete'&&(!plan||output.plan.status==='complete')?'complete':'partial';
     Object.assign(base,{operation_status:coverage==='complete'?'complete':'partial',answer_disposition:coverage==='complete'?(output.generation_candidates.length?'complete':'insufficient_evidence'):'partial',semantic_snapshot_ref:snapshotRef,build_manifest_ref:buildRef,current_access_attestation_ref:attestation(frozen,snapshotRef,r.requested_scope,owned),candidate_manifest_ref:candidateRef,evidence_paths_ref:candidateRef,exposure_manifest_ref:exposureRef,
      branch_results:plan?output.plan.stages.map(s=>({branch_id:s.node_id,requirement:'required',operation_status:s.status,coverage:s.status==='complete'?'complete':'partial',budget_usage:[]})):[{branch_id:'lexical',requirement:'required',operation_status:'complete',coverage:'complete',budget_usage:[]},{branch_id:'semantic',requirement:'optional',operation_status:'unavailable',coverage:'unavailable',budget_usage:[],reason:{code:'model-profile-unavailable',stage:'semantic',message:'No registered embedding model is enabled.'}},{branch_id:'graph',requirement:'optional',operation_status:'unavailable',coverage:'unavailable',budget_usage:[],reason:{code:'graph-plan-unrequested',stage:'graph',message:'Graph expansion requires an explicit typed plan.'}}],coverage:{state:coverage,reason_codes:coverage==='partial'?[...(frozen.coverage.state==='complete'?[]:['source-pack-incomplete']),...(plan&&output.plan.status!=='complete'?['required-operator-incomplete']:[])]:[]},outputs:[{kind:r.output_kind==='graph_view'?'graph_view':'evidence_candidates',ref:candidateRef,provenance_refs:output.generation_candidates.map(x=>x.id),operation_refs:plan?[...new Set(output.plan.stages.flatMap(s=>(s.operation_refs??[]).map(r=>r.id)))]:[]}],limitations:[{code:'document-scope',stage:'projection',message:'Admitted documented captures and derivations; physical truth and full source coverage are not established.'}]});
     if(r.output_kind==='evidence_packet'){
      if(digest(output.generation_candidates)!==digest(output.plan.record_refs))throw Error('packet-selection-truncated');
      const occurrenceRefs=[...new Map(output.plan.stages.flatMap(s=>s.operation_refs??[]).map(r=>[r.id,r])).values()].sort((a,b)=>Buffer.compare(Buffer.from(a.id),Buffer.from(b.id)));
      const packet=await reader.retrievalPacket(frozen,output.generation_candidates,{occurrenceRefs,cutoff:r.temporal_scope.system_cutoff,signal,deadline:started+10000});await check(frozen);
      const delivered=packet.native.manifest.map(e=>frozen.records.find(r=>r.record.id===e.id).record);
      artifacts.get(exposureRef).value={...artifacts.get(exposureRef).value,delivered,byte_delivered:packet.native.manifest.filter(e=>e.included).map(e=>e.id),reference_only:packet.native.manifest.filter(e=>!e.included).map(e=>e.id)};
      const nativeRef=artifact('native-evidence-packet',packet.native,frozen,owned),mappingRef=artifact('retrieval-packet-mapping',packet.mapping,frozen,owned);
      base.evidence_packet_adapter={adapter_profile_ref:PACKET_ADAPTER,target_schema:'wls.evidence-packet.v1',native_packet_ref:nativeRef,native_packet_digest:packet.native.packetDigest,retrieval_sidecar_ref:'pending:sidecar',mapping_manifest_ref:mappingRef};
      base.evidence_packet_adapter.retrieval_sidecar_ref=packetSidecar(base,frozen,owned);base.outputs[0].kind='structured_result';base.outputs[0].ref=nativeRef;
     }
     if(plan?.some(n=>n.kind==='Semantic'))base.limitations.push({code:'retained-embedding-provenance',stage:'semantic',message:'Exact cosine over qualified retained vectors. Declared model provenance does not independently verify embedding generation or retrieval quality.'});
     guards.set(base,frozen);
     if(cache){
      await check(frozen);
      // Validate the delivered envelope before publication; the retained copy's
      // attestation is replaced on every delivery, never used as a permit.
      readResult(JSON.stringify(base));
      const retainedArtifacts=owned.filter(ref=>artifacts.get(ref)?.value?.schema!=='wls.current-access-attestation.v1').map(ref=>({ref,value:artifacts.get(ref).value,digest:digest(artifacts.get(ref).value)}));
      await cache.publish(cacheKey,{requestDigest,closureDigest:closure(frozen),result:base,artifacts:retainedArtifacts});
      await check(frozen);
     }
    }catch(error){
     guards.delete(base);base.outputs=[];base.branch_results=[];base.coverage={state:'unavailable',reason_codes:['required-scope-unavailable']};
     for(const key of ['semantic_snapshot_ref','build_manifest_ref','current_access_attestation_ref','candidate_manifest_ref','evidence_paths_ref','exposure_manifest_ref','evidence_packet_adapter'])delete base[key];
     const cancelled=signal?.aborted||error.message==='cancelled'||error.message==='RETRIEVAL_CANCELLED';base.operation_status=cancelled?'cancelled':['rights-blocked','malformed'].includes(error.code)?'refused':'unavailable';base.answer_disposition=base.operation_status;
     base.errors=[{code:cancelled?'cancelled':'retrieval-unavailable',stage:'retrieval',message:'The requested scope or a required dependency is unavailable.'}];
     // Artifacts produced before failed authorization are never exposed.
     for(const ref of owned)if(ref!==base.normalized_request_ref)artifacts.delete(ref);owned.splice(0,owned.length,base.normalized_request_ref);
    }
    base.budget_usage.stages=[{stage:'total-including-queue',elapsed_ms:performance.now()-started,examined_count:null}];readResult(JSON.stringify(base));
    return base;
   };
   pending++;entry.promise=tail.then(operation);tail=entry.promise.catch(()=>{}).finally(()=>{pending--;});requests.set(r.request_id,entry);
   while(requests.size>32){const [key,old]=requests.entries().next().value;for(const ref of old.owned)artifacts.delete(ref);requests.delete(key);}
   return delivery(await entry.promise,entry,r,requestDigest,token);
  },
  async retrievalArtifact(ref){const entry=artifacts.get(ref);if(!entry)throw new QueryError('unavailable','Pinned retrieval artifact is unavailable');const permit=await check(entry.guard);const value={schema:'wls.retrieval-artifact.v1',id:ref,content_digest:digest(entry.value),value:structuredClone(entry.value)};guards.set(value,entry.guard);deliveryPermit(permit);return value;},
  async authorizeDelivery(value,options){if(guards.has(value))return check(guards.get(value),options);if(value?.schema==='wls.retrieval-result.v1'&&value.outputs.length===0)return deliveryPermit();return baseAuthorize(value,options);}
 };
 return Object.assign(reader,service);
}
