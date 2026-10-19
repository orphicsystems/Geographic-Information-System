import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {recordedReader,retainProjection} from '../services/query-api/recorded.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {retrievalCache} from '../services/query-api/retrieval-cache.mjs';import {retrievalIndex} from '../services/query-api/retrieval-index.mjs';
const at='2026-10-19T01:00:00Z',effective='2026-10-19T12:00:00Z',purpose='fixture-validity-review',authority='fixture:validity-reviewer';
test('role-qualified validity precedes Rust features, preserves false-role history and excludes unrelated future roots',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-role-validity-'),ledger=await openLedger(root);
 try{
 const conditions=['Authored temporal fixture only; not source or physical-truth adjudication.'];
 const doc=(id,kind,body,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 await doc('fixture:terms','wls:source-terms',Buffer.from('Technical fixture only.'));
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'},ids=['fixture:root','fixture:blocked','fixture:past','fixture:unknown','fixture:plain','fixture:future'];
 await doc('fixture:rights','wls:rights-qualification',{sourceId:'fixture:domain',recordRefs:ids,allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
 const accessBinding={qualificationRef:'fixture:rights',sourceId:'fixture:domain'},bound=(id,body,inputRefs,extra={},time=at)=>doc(id,'wls:retrieval-node',body,{inputRefs,accessBinding,purpose,...extra},time);
 const raw=await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url)),capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:at,artifactDigest:sha(raw)};
 await doc('fixture:raw','wls:collector-document',raw,{capture});
 await doc('fixture:source-rights','wls:rights-qualification',{sourceId:'eccc-water',allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))});
 await doc('fixture:rows','wls:normalized-source-rows',await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')}),{rawRecordRef:'fixture:raw',qualificationRecordRef:'fixture:source-rights',sourceId:'eccc-water',purpose});
 const ncp=await analyzeRetained(ledger,{inputRefs:['fixture:rows'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['fixture'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,purpose,authority,conditions});
 await retainProjection(ledger,{id:'fixture:projection',occurrenceRef:ncp.id,inputRefs:['fixture:rows'],product:'corridor',inputCutoff:at,authority,conditions});
 await doc('fixture:ontology','wls:retrieval-ontology',{schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]});
 await doc('fixture:roles','wls:dependency-role-registry',{schema:'wls.dependency-role-registry.v1',roles:Object.fromEntries(['derived-from','extracted-from','execution-input','model-input'].map(role=>[role,{world_valid_required:role==='model-input'}]))});
 const node=(text,end=null)=>({schema:'wls.retrieval-domain-node.v1',node_type:'documented-assertion',text,effective_from:at,effective_to:end});
 await bound('fixture:past',node('expired evidence','2026-10-19T02:00:00Z'),['fixture:rows']);
 await bound('fixture:root',node('eligible evidence'),['fixture:rows']);
 await bound('fixture:plain',node('eligible evidence'),['fixture:past'],{dependencyRoles:{'fixture:past':'derived-from'}});
 await bound('fixture:blocked',node('blocked evidence'),['fixture:past'],{dependencyRoles:{'fixture:past':'model-input'}});
 await bound('fixture:unknown',node('unknown evidence'),['fixture:rows'],{validity:{schema:'wls.retrieval-validity.v1',start:at,end:null,end_kind:'unknown'}});
 const baseIds=ids.slice(0,-1),actual=kernelBinding();let calls=0;
 const make=domainRefs=>attachRetrieval(recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'},purpose,domainRefs}),{kernel:{...actual,execute:async(...args)=>{calls++;return actual.execute(...args);}},principalRef:'fixture:principal',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles',cache:retrievalCache(root+'/cache'),index:retrievalIndex(root+'/index')});
 const cutoff=new Date(Date.now()+1000).toISOString().replace(/\.\d{3}Z$/,'Z'),wire={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-temporal-cpu.v1',request_id:'fixture:role-read',intent:{type:'text',text:'evidence'},entity_refs:[],relation_type_refs:[],temporal_scope:{mode:'valid-at-system-as-of',system_cutoff:cutoff,effective_at:effective},requested_scope:{product:'corridor',purpose,action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
 const before=(await ledger.list()).length,reader=make(baseIds),result=await reader.retrieval(JSON.stringify(wire));
 assert.equal(result.operation_status,'partial',JSON.stringify(result));
 const candidates=(await reader.retrievalArtifact(result.candidate_manifest_ref)).value;
 assert.deepEqual(candidates.generation_candidates.map(r=>r.id).sort(),['fixture:plain','fixture:root']);
 const build=(await reader.retrievalArtifact(result.build_manifest_ref)).value;assert.ok(build.input_record_refs.some(r=>r.id==='fixture:past'),'False-role historical prerequisite is preserved, not turned into a feature');
 assert.ok(!build.input_record_refs.some(r=>['fixture:blocked','fixture:unknown'].includes(r.id)));
 // Native Ledger correctly refuses future admission. Cross the rounded wire
 // cutoff, then admit a real late-arriving record instead of inventing its clock.
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(cutoff)-Date.now()+10)));
 await bound('fixture:future',node('future evidence'),['fixture:rows'],{},new Date().toISOString());
 const future=await make(ids).retrieval(JSON.stringify({...wire,request_id:'fixture:future-append'}));assert.equal(future.semantic_snapshot_ref,result.semantic_snapshot_ref,'Unrelated future append cannot change the earlier semantic projection');
 const reopened=await make(ids).retrieval(JSON.stringify(wire));assert.equal(reopened.attempt_id,result.attempt_id);assert.notEqual(reopened.current_access_attestation_ref,result.current_access_attestation_ref);assert.equal(calls,2,'Restart reuses the same qualified index/result without ranking');
 const current=await reader.retrieval(JSON.stringify({...wire,request_id:'fixture:current-retained',temporal_scope:{mode:'current-retained',system_cutoff:cutoff}}));assert.equal(current.operation_status,'partial');
 const currentCandidates=(await reader.retrievalArtifact(current.candidate_manifest_ref)).value.generation_candidates.map(r=>r.id);assert.ok(currentCandidates.includes('fixture:past'));assert.ok(currentCandidates.includes('fixture:blocked'));
 const legacy=await reader.retrieval(JSON.stringify({...wire,request_id:'fixture:legacy-profile',contract_profile_ref:'wls:retrieval-cpu.v1'}));assert.equal(legacy.outputs.length,0);assert.equal(calls,3);
 assert.equal((await ledger.list()).length,before+1,'Read-side eligibility does not execute or admit');
 await doc('fixture:revoked','wls:rights-revocation',{qualificationRef:'fixture:rights',reason:'Technical revocation'});
 await assert.rejects(reader.authorizeDelivery(result),/Current access/);await assert.rejects(reader.retrievalArtifact(result.candidate_manifest_ref),/Current access/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
