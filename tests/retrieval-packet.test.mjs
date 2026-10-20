import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {recordedReader,retainProjection} from '../services/query-api/recorded.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';import {retrievalIndex} from '../services/query-api/retrieval-index.mjs';
import {createMapServer} from '../services/map-browser-bff/server.mjs';
import {readDetails} from '../apps/map-workbench/retrieval-details.ts';
const exec=promisify(execFile),at='2026-10-19T01:08:00Z',purpose='fixture-packet-inspection',authority='fixture:packet-reviewer';
test('AssemblePacket binds native bytes, source revisions/locators, restart and fresh delivery without admission',{timeout:90000},async t=>{
 // The later explicit clock advance tests expiry; wall-clock ageing must not
 // expire this authored fixture before the inclusion/reopen assertions run.
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-10-19T12:00:00Z')});
 const root=await mkdtemp('/tmp/wls-retrieval-packet-');let ledger=await openLedger(root),web=null;
 try{
 const doc=(id,kind,body,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions:['Authored technical fixture only; no production source permission.'],rightsDecision:'PERMITTED'});
 const raw=await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url)),capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:'2026-10-19T01:07:33.676Z',artifactDigest:sha(raw)};
 await doc('fixture:terms','wls:source-terms',Buffer.from('Technical fixture terms only.'));
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
 // Two source qualifications isolate redistribution from internal display.
 for(const [suffix,redistribution] of [['yes',true],['no',false]]){
  const sourceRaw=suffix==='yes'?raw:Buffer.from(raw.toString('utf8').replaceAll('02FE015','02FE016')),sourceCapture={...capture,artifactDigest:sha(sourceRaw)};
  await doc('fixture:rights:'+suffix,'wls:rights-qualification',{sourceId:'eccc-water',allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['retention','transformation','internal-display',...(redistribution?['redistribution']:[])].map(k=>[k,k==='redistribution'?{...gate,expiresAt:'2026-10-20T00:00:00Z'}:gate]))});
  await doc('fixture:raw:'+suffix,'wls:collector-document',sourceRaw,{capture:sourceCapture});
  const normalized=await pipelineCall({action:'normalize',capture:sourceCapture,rawBytesHex:sourceRaw.toString('hex')});
  await doc('fixture:rows:'+suffix,'wls:normalized-source-rows',normalized,{rawRecordRef:'fixture:raw:'+suffix,qualificationRecordRef:'fixture:rights:'+suffix,sourceId:'eccc-water',purpose});
 }
 const conditions=['Authored technical fixture only.'],inputRefs=['fixture:rows:yes','fixture:rows:no'];
 const ncp=await analyzeRetained(ledger,{inputRefs,product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['windsor-border'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,purpose,authority,conditions});
 await retainProjection(ledger,{id:'fixture:projection',occurrenceRef:ncp.id,inputRefs,product:'corridor',inputCutoff:at,authority,conditions});
 await doc('fixture:ontology','wls:retrieval-ontology',{schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]});
 await doc('fixture:roles','wls:dependency-role-registry',{schema:'wls.dependency-role-registry.v1',revision:'fixture:1',roles:Object.fromEntries(['derived-from','extracted-from','execution-input','model-input'].map(k=>[k,{world_valid_required:false}]))});
 await doc('fixture:args-rights','wls:rights-qualification',{sourceId:'fixture:authored',recordRefs:['fixture:seed','fixture:packet'],allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
 for(const [id,kind,parameters] of [['fixture:seed','ResolveEntity',{record_ids:inputRefs}],['fixture:packet','AssemblePacket',{}]])await doc(id,'wls:retrieval-arguments',{schema:'wls.retrieval-plan-arguments.v1',kind,parameters},{inputRefs:[],purpose,accessBinding:{qualificationRef:'fixture:args-rights',sourceId:'fixture:authored'}});
 const request={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'request:packet',intent:{type:'typed_plan',ast_profile_ref:'wls:retrieval-packet-ast.v1',nodes:[{node_id:'seed',kind:'ResolveEntity',input_refs:[],arguments_ref:'fixture:seed'},{node_id:'packet',kind:'AssemblePacket',input_refs:['seed'],arguments_ref:'fixture:packet'}]},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:new Date(Date.now()+1000).toISOString().replace(/\.\d{3}Z$/,'Z')},requested_scope:{product:'corridor',purpose,action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'evidence_packet',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
 let calls=0;const native=kernelBinding(),bindings={kernel:{...native,execute:async(...args)=>{calls++;return native.execute(...args);}},principalRef:'fixture:reader',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles',cache:retrievalCache(root+'/cache'),index:retrievalIndex(root+'/index')};
 const reader=()=>attachRetrieval(recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'},purpose}),bindings);
 const count=(await ledger.list()).length,r=reader(),result=await r.retrieval(JSON.stringify(request));
 assert.equal(result.operation_status,'partial',JSON.stringify(result));assert.equal(result.evidence_packet_adapter.target_schema,'wls.evidence-packet.v1');
 const adapter=result.evidence_packet_adapter,packet=(await r.retrievalArtifact(adapter.native_packet_ref)).value,mapping=(await r.retrievalArtifact(adapter.mapping_manifest_ref)).value;
 assert.equal(packet.packetDigest,adapter.native_packet_digest);assert.equal(packet.externalDelivery,false);assert.equal(packet.manifest.find(e=>e.id==='fixture:raw:yes').included,true);assert.equal(packet.artifactsHex['fixture:raw:yes'],raw.toString('hex'));
 assert.equal(packet.manifest.find(e=>e.id==='fixture:raw:no').included,false);assert.equal(Object.hasOwn(packet.artifactsHex,'fixture:raw:no'),false);
 const mapped=mapping.entries.find(e=>e.native_evidence_ref==='fixture:rows:yes');assert.equal(mapped.retrieval_record.revision,(await ledger.read('fixture:rows:yes')).row.data.candidate.provenance.artifactDigest);assert.equal(mapped.source_anchors[0].source_record.id,'fixture:raw:yes');assert.equal(mapped.source_anchors[0].locator.artifactDigest,sha(raw));assert.ok(mapped.source_anchors[0].locator.byteEnd>mapped.source_anchors[0].locator.byteStart);
 const exposure=(await r.retrievalArtifact(result.exposure_manifest_ref)).value;assert.ok(exposure.byte_delivered.includes('fixture:raw:yes'));assert.ok(exposure.reference_only.includes('fixture:raw:no'));assert.deepEqual(exposure.model_exposed,[]);assert.deepEqual(exposure.cited,[]);
 const sidecar=(await r.retrievalArtifact(adapter.retrieval_sidecar_ref)).value;assert.equal(sidecar.current_access_attestation_ref,result.current_access_attestation_ref);assert.equal(sidecar.normalized_request_ref,result.normalized_request_ref);assert.equal(sidecar.semantic_snapshot_ref,result.semantic_snapshot_ref);assert.equal(sidecar.build_manifest_ref,result.build_manifest_ref);
 await writeFile(root+'/native.json',JSON.stringify(packet));assert.equal(JSON.parse((await exec('.venv/bin/python',['tools/verify_packet.py',root+'/native.json'])).stdout).integrity,'pass');
 const retry=await r.retrieval(JSON.stringify(request));assert.equal(retry.evidence_packet_adapter.native_packet_ref,adapter.native_packet_ref);assert.notEqual(retry.evidence_packet_adapter.retrieval_sidecar_ref,adapter.retrieval_sidecar_ref);assert.notEqual(retry.current_access_attestation_ref,result.current_access_attestation_ref);
 const restarted=reader(),saved=await restarted.retrieval(JSON.stringify(request));assert.equal(saved.attempt_id,result.attempt_id);assert.equal(saved.evidence_packet_adapter.native_packet_digest,packet.packetDigest);assert.equal(calls,1);assert.equal((await ledger.list()).length,count);
 const missingPacket=await r.retrieval(JSON.stringify({...request,request_id:'request:no-packet',intent:{...request.intent,nodes:request.intent.nodes.slice(0,1)}}));assert.equal(missingPacket.outputs.length,0);
 const wrongOutput=await r.retrieval(JSON.stringify({...request,request_id:'request:wrong-output',output_kind:'structured_result'}));assert.equal(wrongOutput.outputs.length,0);
 const readRecipes=JSON.parse(await readFile('fixtures/synthetic/read-recipes.json','utf8'));
 web=createMapServer(r,{storageRoot:root+'/views',retrievalPurpose:purpose,readRecipes});await new Promise(resolve=>web.server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+web.server.address().port;
 let headers={origin,'content-type':'application/json','x-wls-bootstrap':web.bootstrap};const post=(path,input)=>fetch(origin+path,{method:'POST',headers,body:JSON.stringify(input)}),get=path=>fetch(origin+path,{headers});
 const session=await(await post('/api/session',{client:'map-workbench'})).json();headers={origin,'content-type':'application/json','x-wls-session':session.sessionToken};
 assert.equal((await get('/api/projection?'+new URLSearchParams({product:'corridor',cutoff:request.temporal_scope.system_cutoff,limit:'100'}))).status,200);
 assert.equal((await(await get('/api/read-recipes')).json()).recipes.length,2);
 const browserInput={requestId:'web-read:00000000-0000-4000-8000-000000000002',recipeId:'fixture:packet-recipe'},browserResponse=await post('/api/retrieval',browserInput);assert.equal(browserResponse.status,200);const browserResult=await browserResponse.json();assert.ok(browserResult.evidence_packet_adapter,JSON.stringify(browserResult));
 const delivered=[];for(const ref of [browserResult.evidence_packet_adapter.native_packet_ref,browserResult.evidence_packet_adapter.mapping_manifest_ref,browserResult.evidence_packet_adapter.retrieval_sidecar_ref]){const response=await get('/api/retrieval-artifact?'+new URLSearchParams({ref}));assert.equal(response.status,200);delivered.push(await response.json());}
 const displayed=readDetails(browserResult,...delivered);assert.ok(displayed.records.some(r=>r.id==='fixture:raw:yes'&&r.included));assert.ok(displayed.records.some(r=>r.id==='fixture:raw:no'&&!r.included));assert.ok(displayed.records.find(r=>r.id==='fixture:rows:yes').anchors.length);assert.equal(calls,2);
 const browserRetry=await(await post('/api/retrieval',browserInput)).json();assert.equal(browserRetry.attempt_id,browserResult.attempt_id);assert.notEqual(browserRetry.current_access_attestation_ref,browserResult.current_access_attestation_ref);assert.equal(calls,2);assert.equal((await ledger.list()).length,count,'Browser plans/packet inspection create neither admission nor NCP occurrence');
 const viewState=await (await get('/api/state')).json();
 assert.equal((await post('/api/saved-view',{projectionId:viewState.state.projectionId,narrative:{title:'Private retained comparison',note:'Authored interpretation, no independent source qualification.'},readRequestId:browserInput.requestId})).status,200);
 const disk=JSON.parse(await readFile(root+'/views/saved-view.json','utf8'));assert.equal(disk.read.request.request_id,browserInput.requestId);assert.equal(disk.state.session,undefined);assert.equal(disk.state.seen,undefined);
 const reopening=await post('/api/saved-view/restore',{});assert.equal(reopening.status,200);const reopened=await reopening.json();assert.equal(reopened.result.attempt_id,browserResult.attempt_id);assert.equal(reopened.saved.read.request,undefined,'Server-side argument references are not copied into saved-view DTOs');assert.notEqual(reopened.result.current_access_attestation_ref,browserResult.current_access_attestation_ref);assert.equal(calls,2);
 const restartedRead=await reader().reopenRetrieval(JSON.stringify(disk.read.request));assert.equal(restartedRead.attempt_id,browserResult.attempt_id);assert.equal(calls,2);
 assert.equal((await ledger.list()).length,count,'Save and restore create no canonical or execution records');
 const realNow=Date.now;try{Date.now=()=>Date.parse('2026-10-20T00:00:01Z');await assert.rejects(r.authorizeDelivery(result),/Current access/);await assert.rejects(r.retrievalArtifact(adapter.native_packet_ref),/Current access/);}finally{Date.now=realNow;}
 await doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights:yes',reason:'Technical revocation'});
 await assert.rejects(r.authorizeDelivery(result),/Current access/);await assert.rejects(r.retrievalArtifact(adapter.native_packet_ref),/Current access/);await assert.rejects(restarted.retrievalArtifact(saved.evidence_packet_adapter.retrieval_sidecar_ref),/Current access/);
 assert.equal((await get('/api/saved-view')).status,403,'Saved note and read references are current-access fenced');
 assert.equal((await post('/api/saved-view/restore',{})).status,403,'Revocation cannot be bypassed by reopening without a current projection');
 }finally{if(web)await new Promise(r=>web.server.close(r));await ledger.close();await rm(root,{recursive:true,force:true});}
});

test('negotiated native member rejects rehashed shape/byte/authority forgeries',async()=>{
 const {verifyNativePacket}=await import('../services/query-api/retrieval-packet.mjs'),{digest}=await import('../contracts/codec.ts');
 const body={schema:'wls.evidence-packet.v1',investigation:{},manifest:[{id:'fixture:artifact',digest:sha(Buffer.from('a')),sizeBytes:1,rightsRef:'fixture:rights',included:true,disposition:'qualified-scope'}],artifactsHex:{'fixture:artifact':'61'},createdAt:at,externalDelivery:false,limitations:[]};
 assert.equal(verifyNativePacket({...body,packetDigest:digest(body)}).externalDelivery,false);
 for(const mutate of [p=>p.externalDelivery=true,p=>p.undocumentedField='not-native-v1',p=>p.manifest[0].included=1,p=>p.manifest[0].sizeBytes=true,p=>p.manifest[0].extra='not-native-v1',p=>p.createdAt='not-a-time',p=>p.manifest.push(p.manifest[0]),p=>p.artifactsHex['fixture:extra']='61',p=>p.manifest[0].included=false,p=>p.artifactsHex['fixture:artifact']='00']){
  const p=structuredClone(body);mutate(p);assert.throws(()=>verifyNativePacket({...p,packetDigest:digest(p)}));
 }
});
