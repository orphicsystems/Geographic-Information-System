import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {openLedger,documentRequest,sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall,retainDocument,resolveSourceRows,analyzeRetained,reopenRetained} from '../services/pipeline/runtime.mjs';
import {attachRetrieval} from '../services/query-api/retrieval.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {kernelBinding} from '../services/query-api/retrieval-kernel.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
const at='2026-10-19T01:08:00.000Z',authority='fixture:technical-reviewer';
const conditions=['Fixture reviewer and test database only. Genuine ECCC response bytes do not make this a production admission or a physical-truth claim.'];
test('persistent native Ledger -> retained genuine source bytes -> NCP -> recorded readback survives restart',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-pipeline-test-');let ledger=await openLedger(root);
 const doc=async(id,kind,bytes,metadata={},rightsDecision='PERMITTED')=>retainDocument(ledger,{id,kind,bytes,metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision});
 try{
  await assert.rejects(openLedger(root),/LEDGER_ALREADY_OPEN/);
  const raw=await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url));
  const capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:'2026-10-19T01:07:33.676Z',artifactDigest:sha(raw)};
  await doc('fixture:source','wls:collector-document',raw,{capture,externalPublisherPublishedAt:null,basis:'Collector-authored retained-document declaration; external publication time remains unknown.'});
  await doc('fixture:terms','wls:source-terms',await readFile(new URL('../fixtures/recorded-source/eccc-terms.html',import.meta.url)));
  const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:scope',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  const profile={sourceId:'eccc-water',allowedProducts:['corridor'],gates:Object.fromEntries(['retention','transformation','internal-display'].map(k=>[k,gate]))};
  await doc('fixture:rights','wls:rights-qualification',Buffer.from(JSON.stringify(profile)));
  const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
  assert.equal(normalized.rows.length,3);assert.equal(normalized.rows[0].publisherPublishedAt,null);
  assert.equal(normalized.rows[0].verticalDatum,null);
  await doc('fixture:rows','wls:normalized-source-rows',Buffer.from(JSON.stringify(normalized)),{rawRecordRef:'fixture:source',qualificationRecordRef:'fixture:rights',sourceId:'eccc-water'});
  await assert.rejects(resolveSourceRows(ledger,['fixture:rows'],{cutoff:'2026-10-19T01:07:00Z',product:'corridor'}),/NOT_AVAILABLE/);
  await assert.rejects(resolveSourceRows(ledger,['fixture:rows'],{cutoff:at,product:'corridor',qualificationAt:'2027-01-02T00:00:00Z'}),/RIGHTS_BLOCKED/);
  const request={inputRefs:['fixture:rows'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['windsor-border','401'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,authority,conditions};
  const first=await analyzeRetained(ledger,request);assert.equal(first.status,'completed');
  assert.deepEqual(first.occurrence.result.data.nativeOutput.applicableRefs,[],'Water context must not turn into truck restrictions');
  const second=await analyzeRetained(ledger,request);assert.notEqual(first.occurrence.execution.execution_id,second.occurrence.execution.execution_id);
  await retainProjection(ledger,{id:'fixture:projection',occurrenceRef:first.id,inputRefs:['fixture:rows'],product:'corridor',inputCutoff:at,authority,conditions});
  await doc('fixture:ontology','wls:retrieval-ontology',Buffer.from(JSON.stringify({schema:'wls.document-retrieval-ontology.v1',revision:'fixture:1',relation_types:[]})));
  await doc('fixture:roles','wls:dependency-role-registry',Buffer.from(JSON.stringify({schema:'wls.dependency-role-registry.v1',revision:'fixture:1',roles:Object.fromEntries(['derived-from','extracted-from','execution-input','model-input'].map(k=>[k,{world_valid_required:false}]))})));
  let kernelCalls=0;const actualKernel=kernelBinding();
  const retrievalReader=attachRetrieval(recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'}}),{kernel:{...actualKernel,execute:async(...args)=>{kernelCalls++;return actualKernel.execute(...args);}},principalRef:'fixture:read-role',ontologyRef:'fixture:ontology',roleRegistryRef:'fixture:roles'});
  const retrievalRequest={schema:'wls.retrieval-request.v1',contract_profile_ref:'wls:retrieval-cpu.v1',request_id:'request:integration',intent:{type:'text',text:'water level'},entity_refs:['fixture:rows'],relation_type_refs:[],temporal_scope:{mode:'system-available-as-of',system_cutoff:new Date(Date.now()+1000).toISOString().replace(/\.\d{3}Z$/,'Z')},requested_scope:{product:'corridor',purpose:'fixture-investigation',action:'internal-display'},snapshot_requirement:{type:'resolve'},data_mode:'admitted',output_kind:'structured_result',budget_profile_ref:'wls:interactive.v1',analytical_operation_refs:[],branch_policy_ref:'wls:baseline.v1'};
  const retrieved=await retrievalReader.retrieval(JSON.stringify(retrievalRequest));assert.equal(retrieved.operation_status,'partial',JSON.stringify(retrieved));
  const candidates=await retrievalReader.retrievalArtifact(retrieved.candidate_manifest_ref);assert.equal(candidates.value.generation_candidates[0].id,'fixture:rows');
  const repeated=await retrievalReader.retrieval(JSON.stringify(retrievalRequest));assert.equal(repeated.attempt_id,retrieved.attempt_id);assert.notEqual(repeated.current_access_attestation_ref,retrieved.current_access_attestation_ref);
  await assert.rejects(retrievalReader.retrieval(JSON.stringify({...retrievalRequest,intent:{type:'text',text:'different'}})),/conflicts/);
  assert.equal(kernelCalls,1,'Transport retry must not rerun the kernel');
  const http=createServer(retrievalReader);await new Promise(r=>http.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+http.address().port;
  try{
   const options={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(retrievalRequest)};
   const response=await fetch(origin+'/v1/retrieval',options);assert.equal(response.status,200);assert.equal((await response.json()).attempt_id,retrieved.attempt_id);
   assert.equal((await fetch(origin+'/v1/retrieval',{...options,headers:{...options.headers,origin:'https://attacker.invalid'}})).status,403);
   assert.equal((await fetch(origin+'/v1/projection',options)).status,403);
   assert.equal((await fetch(origin+'/v1/retrieval-artifact?'+new URLSearchParams({id:retrieved.candidate_manifest_ref}))).status,200);
   assert.equal(kernelCalls,1);
  }finally{await new Promise(r=>http.close(r));}

  const before=(await ledger.list()).length;
  const sealed=await reopenRetained(ledger,first.id);assert.equal(sealed.result.record_digest,first.occurrence.result.record_digest);
  assert.equal((await ledger.list()).length,before,'Reopen must not rerun or append an occurrence');
  const reader=recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'}});
  await assert.rejects(reader.query(new URLSearchParams({product:'corridor',cutoff:at})),/unavailable/i);
  const query=new URLSearchParams({product:'corridor',cutoff:new Date().toISOString(),limit:'1'});
  const page=await reader.query(query);assert.equal(page.dataMode,'recorded');assert.equal(page.rows.length,1);assert.equal(page.coverage.state,'partial');
  assert.equal(page.rows[0].assertion.support[0].artifactDigest,sha(raw));
  query.set('snapshot',page.id);query.set('cursor',page.nextCursor);const next=await reader.query(query);assert.notEqual(next.rows[0].id,page.rows[0].id);
  query.set('cutoff','2026-10-19T01:09:00Z');await assert.rejects(reader.query(query));
  await ledger.close();ledger=await openLedger(root);
  assert.equal((await reopenRetained(ledger,first.id)).result.record_digest,sealed.result.record_digest);
  assert.equal((await ledger.read('fixture:source')).bytes.toString('hex'),raw.toString('hex'));
  await assert.rejects(doc('fixture:denied','wls:test',Buffer.from('no rights'),{},'UNDECIDED'),/NATIVE_ADMISSION_REFUSED/);
  await assert.rejects(ledger.read('fixture:denied'),/record-unavailable/);
  const changed=documentRequest({id:'fixture:source',kind:'wls:collector-document',bytes:Buffer.from('replacement'),metadata:{},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
  await assert.rejects(ledger.admit(changed),/CONFLICT/);
  const currentReader=recordedReader(ledger,{projectionRefs:{corridor:'fixture:projection'}});
  const cached=await currentReader.query(new URLSearchParams({product:'corridor',cutoff:new Date().toISOString()}));
  let revokeDuringRead=true;
  const racingReader=recordedReader({...ledger,read:async id=>{
   if(id===first.id&&revokeDuringRead){revokeDuringRead=false;await doc('fixture:revoked','wls:rights-revocation',Buffer.from(JSON.stringify({qualificationRef:'fixture:rights',reason:'Fixture revocation during delivery'})));}
   return ledger.read(id);
  }},{projectionRefs:{corridor:'fixture:projection'}});
  await assert.rejects(racingReader.query(new URLSearchParams({product:'corridor',cutoff:new Date().toISOString()})),/Current access/);
  await assert.rejects(currentReader.authorizeDelivery(cached),/Current access/,'Cached result must recheck the current policy epoch before every delivery');
  await assert.rejects(resolveSourceRows(ledger,['fixture:rows'],{cutoff:at,product:'corridor'}),/RIGHTS_REVOKED/);
  await writeFile(root+'/artifacts/'+sha(raw).slice(7),'tampered');
  await assert.rejects(ledger.read('fixture:source'),/tampered|digest|integrity/i);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
