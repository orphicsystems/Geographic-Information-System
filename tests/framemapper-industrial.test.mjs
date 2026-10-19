import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';
import {inspectIndustrial} from '../adapters/framemapper/industrial.ts';
import {inspectIndustrialRetained} from '../services/pipeline/industrial.mjs';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {recordClosure,closureGuard,assertGuard} from '../services/pipeline/lineage.mjs';
import {retainRecordedPacket,reopenRecordedPacket} from '../services/pipeline/packets.mjs';
import {retainDocument,reopenRetained} from '../services/pipeline/runtime.mjs';
import {industrialQualityCases} from '../local-results/framemapper-industrial-cases.mjs';
for(const c of industrialQualityCases())test('Unchanged upstream industrial rule: '+c.name,c.run);
const at='2026-10-19T01:08:00Z',authority='fixture:industrial-reviewer',conditions=['Technical author-owned synthetic fixture only; no physical truth or production source qualification.'];
const times={eventWindow:null,measurementWindow:{start:'2026-10-18T00:00:00Z',end:'2026-10-19T00:00:00Z'},publishedAt:null,retrievedAt:at};
const gap={kind:'FEED_GAP',feedRef:'fixture:feed',queryRef:'fixture:query',returnedRecords:0};
function pure(){return {schema:'wls.framemapper-industrial-request.v1',inputRef:'fixture:quality',mode:'synthetic',sources:[],evidence:[{evidenceId:'fixture:quality',artifactId:'fixture:raw',sourceId:'fixture:source',sourceVersion:'v1',mode:'synthetic',subjectClass:'industrial',evidenceClass:'feed_query',dependencies:[],subjectRef:'fixture:subject',times,payload:gap}]};}
test('industrial ingress retains upstream missingness and exact source/lineage refusals',()=>{
 const p=pure(),r=inspectIndustrial(p).nativeResult;assert.equal(r.disposition,'REPRESENTED',JSON.stringify(r));assert.equal(r.record.payload.coverage,'unknown');assert.equal(r.record.payload.collectionHealth,'unknown');assert.equal(r.record.confidence,null);assert.equal(r.record.physicalCause,'NOT_ESTABLISHED');
 const reject=(change,code)=>{const p=pure();change(p);assert.deepEqual(inspectIndustrial(p).nativeResult.reasonCodes,[code]);};
 reject(p=>p.evidence[0].payload={...gap,confidence:.91},'NUMERIC_CONFIDENCE_UNSUPPORTED');
 reject(p=>p.evidence[0].subjectClass='natural_person','PERSON_LEVEL_SOURCE_NOT_ADMISSIBLE');
 reject(p=>p.evidence[0].dependencies=['fixture:missing'],'EVIDENCE_NOT_FOUND');
 reject(p=>p.evidence[0].dependencies=[p.inputRef],'LINEAGE_INCOMPLETE_OR_CYCLIC');
 reject(p=>{p.mode='operational';p.evidence[0].mode='operational';},'SOURCE_NOT_REGISTERED');
 assert.throws(()=>inspectIndustrial({...p,url:'https://invalid.example'}),/request-contract/);
 assert.throws(()=>inspectIndustrial({...p,evidence:[p.evidence[0],p.evidence[0]]}),/evidence-contract/);
});
test('Ledger resolves industrial context, NCP retains rejected representations, restart/revocation remain gated',{timeout:60000},async()=>{
 const root=await mkdtemp('/tmp/wls-industrial-');let ledger=await openLedger(root);
 const doc=(id,kind,body,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.from(JSON.stringify(body)),metadata,publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 const accessExpiry=Date.now()+3600000;
 const b={qualificationRef:'fixture:rights',sourceId:'fixture:source'},profileRef='fixture:profile',artifactRef='fixture:raw';
 const ev={schema:'wls.industrial-evidence.v1',sourceProfileRef:profileRef,artifactRef,sourceVersion:'v1',mode:'synthetic',subjectClass:'industrial',evidenceClass:'feed_query',dependencyRefs:[],subjectRef:'fixture:subject',times,payload:gap};
 const metadata={accessBinding:b,inputRefs:[artifactRef,profileRef]};
 const request={inputRef:'fixture:quality',product:'corridor',cutoff:at,authority,conditions};
 try{
  await doc('fixture:terms','wls:source-terms',{terms:'Author-owned fixture.'});const gate={state:'allowed',reviewedTermsRef:'fixture:terms',reviewer:authority,rightsVersion:'fixture:v1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'};
  await doc('fixture:rights','wls:rights-qualification',{sourceId:b.sourceId,recordRefs:['fixture:quality',profileRef,artifactRef,'fixture:person','fixture:launder','fixture:missing','fixture:clock','fixture:late','fixture:future','fixture:unbound','fixture:uncovered'],allowedProducts:['corridor'],allowedPurposes:['industrial-representation-inspection'],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(a=>[a,a==='access'?{...gate,expiresAt:new Date(accessExpiry).toISOString()}:gate]))});
  await doc(artifactRef,'wls:collector-document',{returnedRecords:0},{accessBinding:b});
  await doc(profileRef,'wls:industrial-source-profile',{schema:'wls.industrial-source-profile.v1',sourceId:b.sourceId,accessClass:'open',adapter:'fixture:adapter',yields:['observation'],mode:'synthetic'},{accessBinding:b});
  await doc('fixture:quality','wls:industrial-evidence',ev,metadata);
  const run=await inspectIndustrialRetained(ledger,request);assert.equal(run.status,'completed',JSON.stringify(run.occurrence.execution));
  const r=run.occurrence.result.data.nativeOutput.nativeResult.nativeResult;
  assert.equal(r.disposition,'REPRESENTED',JSON.stringify(r));assert.equal(r.record.payload.coverage,'unknown');assert.deepEqual(r.record.evidenceIds,['fixture:quality']);
  const before=(await ledger.list()).length;assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);assert.equal((await ledger.list()).length,before);
  const viewCutoff=new Date().toISOString(),closure=await recordClosure(ledger,[run.id],viewCutoff),guard=await closureGuard(ledger,closure,'corridor',viewCutoff),realNow=Date.now;
  try{Date.now=()=>accessExpiry+1;await assert.rejects(assertGuard(ledger,guard),/CURRENT_ACCESS/);}finally{Date.now=realNow;}
  await doc('fixture:packet-terms','wls:source-terms',{terms:'Scoped authored references only.'});const packetRefs=[...closure.records.keys(),'fixture:packet-terms','fixture:packet-rights'];
  await doc('fixture:packet-rights','wls:rights-qualification',{sourceId:'wls:authored-documents',recordRefs:packetRefs,referenceRefs:packetRefs,allowedProducts:['corridor'],gates:Object.fromEntries(['retention','transformation','internal-display','redistribution'].map(a=>[a,{state:'allowed',reviewedTermsRef:'fixture:packet-terms',reviewer:authority,rightsVersion:'fixture:v1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'}]))});
  const packet=await retainRecordedPacket(ledger,{targetRefs:[run.id],authoredQualificationRef:'fixture:packet-rights',product:'corridor',inputCutoff:at,viewCutoff:new Date().toISOString(),authority,conditions});
  const packed=await reopenRecordedPacket(ledger,packet.id);for(const id of [run.id,artifactRef]){assert.equal(packed.packet.manifest.find(e=>e.id===id).included,false);assert.equal(Object.hasOwn(packed.packet.artifactsHex,id),false);}
  await doc('fixture:person','wls:industrial-evidence',{...ev,subjectClass:'natural_person'},metadata);
  await doc('fixture:launder','wls:industrial-evidence',{...ev,dependencyRefs:['fixture:person']},{...metadata,inputRefs:[artifactRef,profileRef,'fixture:person']});
  const refused=await inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:launder'});
  assert.equal(refused.status,'completed');assert.deepEqual(refused.occurrence.result.data.nativeOutput.nativeResult.nativeResult.reasonCodes,['PERSON_LEVEL_SOURCE_NOT_ADMISSIBLE']);
  await doc('fixture:clock','wls:industrial-evidence',{...ev,times:{...times,retrievedAt:'2026-10-18T00:00:00Z'}},metadata);
  await assert.rejects(inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:clock'}),/RECEIPT_CLOCK/);
  await doc('fixture:unbound','wls:industrial-evidence',ev,{...metadata,inputRefs:[]});await assert.rejects(inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:unbound'}),/EVIDENCE_BINDING/);
  await doc('fixture:no-scope','wls:industrial-evidence',ev,metadata);await assert.rejects(inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:no-scope'}),/QUALIFICATION_SCOPE/);
  await doc('fixture:no-binding','wls:industrial-evidence',ev,{inputRefs:metadata.inputRefs});await assert.rejects(inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:no-binding'}),/ACCESS_BINDING/);
  await doc('fixture:late','wls:industrial-evidence',ev,metadata,'2026-10-19T02:00:00Z');
  await doc('fixture:future','wls:industrial-evidence',{...ev,dependencyRefs:['fixture:late']},{...metadata,inputRefs:[artifactRef,profileRef,'fixture:late']});await assert.rejects(inspectIndustrialRetained(ledger,{...request,inputRef:'fixture:future'}),/AFTER_CUTOFF/);
  await ledger.close();ledger=await openLedger(root);assert.equal((await reopenRetained(ledger,run.id)).result.result_id,run.occurrence.result.result_id);
  await doc('fixture:revoke','wls:rights-revocation',{qualificationRef:b.qualificationRef});await assert.rejects(inspectIndustrialRetained(ledger,request),/CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
