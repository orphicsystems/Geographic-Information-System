import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall,retainDocument,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {retainFrameProjection} from '../services/pipeline/framemapper.mjs';
import {retainVerification,recordClosure,describeLineage} from '../services/pipeline/lineage.mjs';
import {retainRecordedPacket,reopenRecordedPacket,verifyRecordedPacket} from '../services/pipeline/packets.mjs';
import {attachRecordedPackets} from '../services/query-api/recorded-packets.mjs';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {createMcp} from '../services/query-api/mcp.mjs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {digest,parseStrict} from '../contracts/codec.ts';
const exec=promisify(execFile),at='2026-10-19T01:08:00Z',authority='fixture:packet-reviewer',conditions=['Technical fixture reviewers and permissions only; not production rights or physical truth.'];
async function fixture(ledger,{redistribution=false}={}){
 const doc=(id,kind,body,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 const raw=await readFile(new URL('../fixtures/recorded-source/eccc-water.json',import.meta.url));
 await doc('fixture:terms','wls:source-terms',Buffer.from('Author-owned technical terms fixture, not a publisher license.'));
 const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
 const q={sourceId:'eccc-water',allowedProducts:['corridor'],gates:Object.fromEntries(['retention','transformation','internal-display',...(redistribution?['redistribution']:[])].map(k=>[k,gate]))};
 await doc('fixture:rights','wls:rights-qualification',q);
 const capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:'2026-10-19T01:07:33.676Z',artifactDigest:sha(raw)};
 const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
 for(let i=0;i<3;i++){
  await doc('fixture:source:'+i,'wls:collector-document',raw,{capture});
  await doc('fixture:rows:'+i,'wls:normalized-source-rows',normalized,{rawRecordRef:'fixture:source:'+i,qualificationRecordRef:'fixture:rights',sourceId:'eccc-water'});
 }
 const group=await retainDecision(ledger,{schema:'wls.review-decision.v1',kind:'source-dependency',scopeKey:'fixture:one-underlying-document',status:'accepted',reason:'Three authored fixture mirrors of the same retained response, not independently collected publishers.',evidenceRefs:[0,1,2].map(i=>'fixture:source:'+i),inputCutoff:at,effectiveFrom:at,effectiveTo:null,supersedesRefs:[],value:{upstreamId:'fixture:upstream:one',artifactRefs:[0,1,2].map(i=>'fixture:source:'+i)}},{authority,conditions,rightsDecision:'PERMITTED',at});
 return {doc,gate,group,normalized};
}
async function packetGrant(ledger,doc,roots,cutoff,gate){
 await doc('fixture:authored-terms','wls:source-terms',Buffer.from('Authored packet reference/byte scope; technical fixture only.'));
 const c=await recordClosure(ledger,roots,cutoff),all=[...c.records.keys(),'fixture:packet-rights','fixture:authored-terms'];
 gate={...gate,reviewedTermsRef:'fixture:authored-terms'};
 await doc('fixture:packet-rights','wls:rights-qualification',{sourceId:'wls:authored-documents',recordRefs:all,referenceRefs:all,allowedProducts:['corridor'],gates:Object.fromEntries(['retention','transformation','internal-display','redistribution'].map(k=>[k,gate]))});
}
test('native recorded decisions -> FrameMapper -> scoped findings -> reference-only packet -> restart and current revocation',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-recorded-packet-');let ledger=await openLedger(root);
 try{
  const {doc,gate,group,normalized}=await fixture(ledger);
  const row=normalized.rows[0],identity={schema:'wls.review-decision.v1',kind:'entity-identity',scopeKey:'fixture:row-identity',status:'accepted',reason:'Fixture explicitly reviewed row mapping only, not station physical truth.',evidenceRefs:['fixture:rows:0'],inputCutoff:at,effectiveFrom:at,effectiveTo:null,supersedesRefs:[],value:{namespace:'fixture:station',canonicalId:'one',providerKeys:[{namespace:row.identity.namespace,key:row.identity.providerKey}]}};
  const decision=await retainDecision(ledger,identity,{authority,conditions,rightsDecision:'PERMITTED',at});
  const ncp=await analyzeRetained(ledger,{inputRefs:['fixture:rows:0'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['windsor-border'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,authority,conditions});
  const after=new Date().toISOString();
  const frame=await retainFrameProjection(ledger,{inputRefs:['fixture:rows:0'],product:'corridor',inputCutoff:at,effectiveAt:at,reviewScopes:[{kind:'entity-identity',scopeKey:identity.scopeKey}],sourceFailures:[{sourceId:'fixture:missing',reason:'Not captured'}],occurrenceRef:ncp.id,authority,conditions,at:after});
  const f=parseStrict((await ledger.read(frame.id)).bytes.toString());
  assert.equal(f.execution.executionId,ncp.occurrence.execution.execution_id);assert.equal(f.projection.entities.flatMap(e=>e.alternatives).find(c=>c.id===row.id).identity.status,'adjudicated');
  assert.equal(f.projection.coverageWarnings.length,1);assert.equal(f.physicalTruthAttested,false);
  assert.ok(f.resolutions[0].decisionRefs.includes(decision.id));
  const targets=[frame.id,'fixture:rows:1','fixture:rows:2'];
  const verification=await retainVerification(ledger,{targetRefs:targets,cutoff:after,product:'corridor',groupingDecisionRefs:[group.id],authority,conditions});
  const findings=parseStrict((await ledger.read(verification.id)).bytes.toString());
  assert.equal(findings.sourceIndependence.declaredUnderlyingSourceCount,1);assert.equal(findings.sourceIndependence.groups[0].artifactRefs.length,3);
  assert.equal(findings.findings.find(f=>f.dimension==='integrity').outcome,'pass');assert.equal(findings.findings.find(f=>f.dimension==='corroboration').outcome,'unknown');assert.equal(findings.findings.find(f=>f.dimension==='attribution').outcome,'unknown');
  assert.notEqual(verification.id,ncp.id);assert.notEqual(verification.id,decision.id);
  const unknown=await retainVerification(ledger,{targetRefs:targets,cutoff:after,product:'corridor',authority,conditions});
  assert.equal(parseStrict((await ledger.read(unknown.id)).bytes.toString()).sourceIndependence.unknownSourceRefs.length,3);
  const viewCutoff=new Date().toISOString();await packetGrant(ledger,doc,[...targets,verification.id],viewCutoff,gate);
  const saved=await retainRecordedPacket(ledger,{targetRefs:targets,verificationRefs:[verification.id],correctionRefs:[decision.id],authoredQualificationRef:'fixture:packet-rights',product:'corridor',inputCutoff:at,viewCutoff,authority,conditions});
  const count=(await ledger.list()).length,reopened=await reopenRecordedPacket(ledger,saved.id),p=reopened.packet;
  assert.equal(verifyRecordedPacket(p).execution,'not-performed');assert.equal((await ledger.list()).length,count);
  for(const id of ['fixture:source:0',frame.id,verification.id,ncp.id]){assert.equal(p.manifest.find(e=>e.id===id).included,false,id);assert.equal(Object.hasOwn(p.artifactsHex,id),false);}
  assert.equal(p.executionBindings[0].resultId,ncp.occurrence.result.result_id);
  assert.ok(p.manifest.some(e=>e.included),'Explicitly permitted authored material remains available');
  const file=root+'/packet.json';await writeFile(file,JSON.stringify(p));
  const verified=JSON.parse((await exec('.venv/bin/python',['tools/verify_packet.py',file])).stdout);assert.equal(verified.integrity,'pass');assert.ok(verified.referenceOnlyArtifacts>0);
  const poisoned=structuredClone(p);const included=poisoned.manifest.find(e=>e.included);poisoned.artifactsHex[included.id]='00';const {packetDigest,...body}=poisoned;poisoned.packetDigest=digest(body);
  assert.throws(()=>verifyRecordedPacket(poisoned),/ARTIFACT_INTEGRITY/);await writeFile(file,JSON.stringify(poisoned));await assert.rejects(exec('.venv/bin/python',['tools/verify_packet.py',file]),/artifact-integrity/);
  await ledger.close();ledger=await openLedger(root);
  assert.equal((await reopenRecordedPacket(ledger,saved.id)).packet.packetDigest,p.packetDigest);assert.equal((await ledger.list()).length,count);
  const current=await reopenRecordedPacket(ledger,saved.id);
  await retainDocument(ledger,{id:'fixture:revoke',kind:'wls:rights-revocation',bytes:Buffer.from(JSON.stringify({qualificationRef:'fixture:rights',reason:'Fixture current-policy revocation'})),metadata:{},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
  await assert.rejects(reopenRecordedPacket(ledger,saved.id),/CURRENT_ACCESS/);await assert.rejects(current.authorizeDelivery(),/CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
test('fully permitted packet preserves native result bytes; closure refuses cycles, late dependencies and invalid group reviews',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-packet-all-'),ledger=await openLedger(root);
 try{
  const {doc,gate,group}=await fixture(ledger,{redistribution:true});
  const ncp=await analyzeRetained(ledger,{inputRefs:['fixture:rows:0'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,authority,conditions});
  const cutoff=new Date().toISOString(),targets=[ncp.id,'fixture:rows:1','fixture:rows:2'];await packetGrant(ledger,doc,targets,cutoff,gate);
  const saved=await retainRecordedPacket(ledger,{targetRefs:targets,authoredQualificationRef:'fixture:packet-rights',product:'corridor',inputCutoff:at,viewCutoff:cutoff,authority,conditions});
  const {packet:p}=await reopenRecordedPacket(ledger,saved.id);assert.ok(p.manifest.every(e=>e.included));assert.deepEqual(Buffer.from(p.artifactsHex[ncp.id],'hex'),(await ledger.read(ncp.id)).bytes);
  const reader=attachRecordedPackets(recordedReader(ledger,{projectionRefs:{}}),ledger,{packetRefs:{corridor:saved.id}});
  const http=createServer(reader);await new Promise(r=>http.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+http.address().port;
  const mcp=createMcp(reader),client=new Client({name:'packet-fixture',version:'1'},{capabilities:{}}),[ct,st]=InMemoryTransport.createLinkedPair();
  try{
   await mcp.connect(st);await client.connect(ct);
   const res=await fetch(url+'/v1/dossier?product=corridor');assert.equal(res.status,200);assert.equal((await res.json()).packetDigest,p.packetDigest);
   const read=await client.callTool({name:'wls_dossier',arguments:{product:'corridor'}});assert.equal(read.isError,false);assert.equal(JSON.parse(read.content[0].text).packetDigest,p.packetDigest,'MCP must await and authorize asynchronous retained reads');
   assert.equal((await client.callTool({name:'wls_execute',arguments:{}})).isError,true);
   assert.equal((await fetch(url+'/v1/dossier?product=materials')).status,400);
  }finally{await client.close();await mcp.close();await new Promise(r=>http.close(r));}
  const cached=await reader.dossier('corridor');
  const file=root+'/all.json';await writeFile(file,JSON.stringify(p));assert.equal(JSON.parse((await exec('.venv/bin/python',['tools/verify_packet.py',file])).stdout).referenceOnlyArtifacts,0);
  await doc('fixture:cycle-a','wls:test',{}, {inputRefs:['fixture:cycle-b']});await doc('fixture:cycle-b','wls:test',{}, {inputRefs:['fixture:cycle-a']});
  await assert.rejects(recordClosure(ledger,['fixture:cycle-a'],cutoff),/DEPENDENCY_CYCLE/);
  await assert.rejects(recordClosure(ledger,[ncp.id],at),/AFTER_CUTOFF/);
  const fake={...await ledger.read(group.id)};fake.row.predicate='wls:authored-declaration';
  await assert.rejects(retainVerification({...ledger,read:id=>id===group.id?Promise.resolve(fake):ledger.read(id)},{targetRefs:targets,cutoff,product:'corridor',groupingDecisionRefs:[group.id],authority,conditions}),/GROUPING_DECISION|DECISION_DOCUMENT_TYPE/);
  // A newly admitted revoked qualification must fail on the very first read,
  // even though its revocation is already part of the initial policy epoch.
  await doc('fixture:revoke','wls:rights-revocation',{qualificationRef:'fixture:rights'});
  await assert.rejects(reopenRecordedPacket(ledger,saved.id),/CURRENT_ACCESS/);await assert.rejects(reader.authorizeDelivery(cached),e=>e.code==='rights-blocked');
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
