import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall,retainDocument,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {retainFrameProjection} from '../services/pipeline/framemapper.mjs';
import {retainVerification,recordClosure} from '../services/pipeline/lineage.mjs';
import {retainRecordedPacket} from '../services/pipeline/packets.mjs';
import {retainIndustrialRelease,reopenIndustrialRelease,prepareIndustrialExport} from '../services/pipeline/data-release.mjs';
const at='2026-10-19T00:00:00Z',purpose='fixture:industrial-data-product',authority='fixture:release-reviewer';
const conditions=['Authored synthetic engineering fixture only; no publisher permission or genuine data qualification.'];
const now=()=>new Date().toISOString();
async function fixture(ledger,{commercial=true}={}){
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value)),metadata,
  publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 await doc('fixture:release:terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:'fixture:release:terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 const actions=['access','retention','transformation','internal-display','redistribution',...(commercial?['commercial-use']:[])];
 const procurement=Buffer.from((await promisify(execFile)('.venv/bin/python',['-c',"import sys;sys.path[:0]=['tests','python'];from test_source_normalizers import notice_fixture;sys.stdout.buffer.write(notice_fixture(None))"],{encoding:'buffer'})).stdout);
 const raw={materials:Buffer.from(JSON.stringify({data:[{flowCode:'M',reporterCode:124,cmdCode:'390110',classificationCode:'H6',period:'2024',freqCode:'A',partnerCode:0,primaryValue:100,netWgt:null,isAggregate:true,isReported:true}]})),
  corridor:Buffer.from(['Ambassador Bridge','Windsor-Detroit Tunnel'].map((name,i)=>'<tr><th><b>'+name+'</b></th><td>Not Available</td><td>'+i+' minutes</td><td><time datetime="2026-10-18T23:00:00Z">reported</time></td></tr>').join('')),procurement};
 const sourceIds={materials:'comtrade-polyethylene',corridor:'cbsa-waits',procurement:'ted-notice'},rows={};
 for(const product of Object.keys(raw)){
  const id='fixture:release:'+product,sourceId=sourceIds[product];
  await doc(id+':rights','wls:rights-qualification',{sourceId,allowedProducts:[product],allowedPurposes:[purpose],gates:Object.fromEntries(actions.map(k=>[k,gate]))});
  const capture={sourceId,url:'https://example.invalid/authored-release-fixture',receivedAt:at,artifactDigest:sha(raw[product])};
  const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw[product].toString('hex')});rows[product]=normalized.rows;
  await doc(id+':raw','wls:collector-document',raw[product],{capture});
  await doc(id+':rows','wls:normalized-source-rows',normalized,{rawRecordRef:id+':raw',qualificationRecordRef:id+':rights',sourceId,purpose});
 }
 const decision=async(index,canonicalId,authoredAt,inputCutoff,supersedesRefs=[])=>{
  const key=rows.corridor[index].identity;
  return retainDecision(ledger,{schema:'wls.review-decision.v1',kind:'entity-identity',scopeKey:'fixture:release:identity:'+index,
   status:'accepted',reason:'Synthetic reviewer-directed reconciliation; not a claim these real crossing names identify one physical site.',
   evidenceRefs:['fixture:release:corridor:rows'],inputCutoff,effectiveFrom:authoredAt,effectiveTo:null,supersedesRefs,
   value:{namespace:'fixture:industrial-site',canonicalId,providerKeys:[{namespace:key.namespace,key:key.providerKey}]}},
   {authority,conditions,rightsDecision:'PERMITTED',at:authoredAt});
 };
 const packet=async(product,revision,inputCutoff)=>{
  const inputRefs=['fixture:release:'+product+':rows'];
  const parameters=product==='materials'?{material:rows.materials[0].material,classification:'H6:390110',period:'2024',unit:'USD'}:
   product==='corridor'?{route_nodes:['windsor-border'],direction:'inbound-canada',mode:'truck',dispatch_at:inputCutoff}:{capabilities:[]};
  const operation={materials:'wls.material-exposure.v1',corridor:'wls.corridor-evidence.v1',procurement:'wls.procurement-revisions.v1'}[product];
  const occurrence=await analyzeRetained(ledger,{inputRefs,product,operation,parameters,cutoff:inputCutoff,purpose,authority,conditions});
  assert.equal(occurrence.status,'completed');
  const reviewScopes=product==='corridor'?[0,1].map(i=>({kind:'entity-identity',scopeKey:'fixture:release:identity:'+i})):[];
  const frame=await retainFrameProjection(ledger,{inputRefs,product,inputCutoff,effectiveAt:inputCutoff,reviewScopes,
   sourceFailures:product==='corridor'?[{sourceId:'ontario-511',reason:'Not supplied in this synthetic fixture'}]:[],occurrenceRef:occurrence.id,purpose,authority,conditions});
  const verification=await retainVerification(ledger,{targetRefs:[frame.id],cutoff:now(),product,authority,conditions});
  const closure=await recordClosure(ledger,[frame.id,verification.id],now());
  const q='fixture:release:packet-rights:'+product+':'+revision,all=[...closure.records.keys(),q];
  await doc(q,'wls:rights-qualification',{sourceId:'wls:authored-documents',recordRefs:all,referenceRefs:all,allowedProducts:[product],allowedPurposes:[purpose],gates:Object.fromEntries(actions.map(k=>[k,gate]))},{},now());
  return (await retainRecordedPacket(ledger,{targetRefs:[frame.id],verificationRefs:[verification.id],correctionRefs:[],
   authoredQualificationRef:q,product,purpose,inputCutoff,viewCutoff:now(),authority,conditions})).id;
 };
 return {doc,decision,packet,rows};
}
const input=(revision,packetRefs)=>({datasetId:'fixture:three-function-industrial-data',revision,purpose,materialProfileId:'tradewind-polyethylene',cutoff:now(),packetRefs});

test('versioned industrial data releases preserve conflicts, reversible identity history, rights and exact recomposition',{timeout:120000},async()=>{
 const root=await mkdtemp('/tmp/wls-data-release-');let ledger=await openLedger(root);
 try{
  const f=await fixture(ledger);
  await f.decision(0,'site-A','2026-10-19T00:10:00Z',at);
  const mergedB=await f.decision(1,'site-A','2026-10-19T00:10:00Z',at);
  const pins={};for(const p of ['materials','corridor','procurement'])pins[p]=await f.packet(p,'1','2026-10-19T00:20:00Z');
  const first=await retainIndustrialRelease(ledger,{input:input('1',pins),authority,conditions});
  assert.equal(first.release.snapshot.quality.productCoverage.present,3);
  assert(first.release.snapshot.quality.exactByteCitationCoverage.value>0);
  assert.equal(first.release.snapshot.quality.falseEntityLinkRate,null);
  assert.equal(first.release.snapshot.verification.sourceTruth,'not-established');
  const frame=r=>r.snapshot.reviewedProjections.find(f=>f.product==='corridor');
  assert.equal(frame(first.release).entities.length,1);
  assert.equal(frame(first.release).entities[0].alternatives.length,2);
  assert.equal(frame(first.release).entities[0].status,'conflict');
  assert.equal(frame(first.release).entities[0].canonicalValue,null);
  const exported=await prepareIndustrialExport(ledger,first.id,{recipient:'fixture:local-review-only',actor:authority,purpose});
  assert.equal(exported.preview.transmitted,false);assert.equal(exported.preview.enabled,false);
  assert.equal(exported.preview.contentDigest,sha(exported.bytes));
  exported.bytes[0]=0;
  await assert.rejects(exported.authorizeDelivery(),/EXPORT_BYTES_CHANGED/);
  for(const changed of [{purpose:'fixture:other-purpose'},{materialProfileId:'polypropylene-historical'}]){
   await assert.rejects(retainIndustrialRelease(ledger,{input:{...input('incompatible-successor',{materials:null,corridor:null,procurement:null}),...changed},previousReleaseRef:first.id,authority,conditions}),/DATA_RELEASE_VERSION/);
  }
  await assert.rejects(prepareIndustrialExport(ledger,first.id,{recipient:'fixture',actor:authority,purpose:'wrong'}),/EXPORT_PURPOSE/);
  const splitB=await f.decision(1,'site-B','2026-10-19T00:30:00Z','2026-10-19T00:20:00Z',[mergedB.id]);
  pins.corridor=await f.packet('corridor','2','2026-10-19T00:40:00Z');
  const second=await retainIndustrialRelease(ledger,{input:input('2',pins),previousReleaseRef:first.id,authority,conditions});
  assert.equal(frame(second.release).entities.length,2);
  assert(second.release.changeFeed.reviewTransitions.some(d=>d.decisionRef===splitB.id&&d.supersedesRefs.includes(mergedB.id)));
  const reversed=await f.decision(1,'site-A','2026-10-19T00:50:00Z','2026-10-19T00:40:00Z',[splitB.id]);
  pins.corridor=await f.packet('corridor','3','2026-10-19T01:00:00Z');
  const third=await retainIndustrialRelease(ledger,{input:input('3',pins),previousReleaseRef:second.id,authority,conditions});
  assert.equal(frame(third.release).entities.length,1);
  assert.equal(frame(third.release).entities[0].entityId,frame(first.release).entities[0].entityId);
  assert(third.release.snapshot.reviewHistory.some(d=>d.recordRef===mergedB.id));
  await f.decision(1,'rival-site','2026-10-19T01:10:00Z','2026-10-19T01:00:00Z');
  pins.corridor=await f.packet('corridor','4','2026-10-19T01:20:00Z');
  const fourth=await retainIndustrialRelease(ledger,{input:input('4',pins),previousReleaseRef:third.id,authority,conditions});
  assert.equal(fourth.release.snapshot.quality.identityReviewConflictCount,1);
  assert(frame(fourth.release).resolutions.some(r=>r.status==='conflict'&&r.resolution===null));
  assert(fourth.release.snapshot.reviewHistory.some(d=>d.recordRef===reversed.id));
  await assert.rejects(retainIndustrialRelease(ledger,{input:{...input('wrong-profile',pins),materialProfileId:'polypropylene-historical'},authority,conditions}),/MATERIAL_PROFILE/);
  const partial=await retainIndustrialRelease(ledger,{input:input('partial',{...pins,procurement:null}),authority,conditions});
  assert.equal(partial.release.snapshot.slots.procurement.status,'missing');
  await assert.rejects(prepareIndustrialExport(ledger,partial.id,{recipient:'fixture',actor:authority,purpose}),/MISSING_PRODUCT/);
  const count=(await ledger.list()).length;
  await ledger.close();ledger=await openLedger(root);
  const reopened=await reopenIndustrialRelease(ledger,first.id);
  assert.equal(JSON.stringify(reopened.release),JSON.stringify(first.release));
  assert.equal((await ledger.list()).length,count,'Recomposition creates no source admission or NCP execution');
  reopened.release.snapshot.physicalTruthAttested=true;
  await assert.rejects(reopened.authorizeDelivery(),/RESPONSE_CHANGED/);
  if(process.env.WLS_CAPTURE_DATA_RELEASE)await writeFile(process.env.WLS_CAPTURE_DATA_RELEASE,JSON.stringify({scope:conditions[0],first:first.release,split:second.release,reversed:third.release,conflict:fourth.release},null,2)+'\n');
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});

test('commercial export refuses unqualified use while source-backed local release remains readable',{timeout:90000},async()=>{
 const root=await mkdtemp('/tmp/wls-release-rights-'),ledger=await openLedger(root);
 try{
  const f=await fixture(ledger,{commercial:false}),pins={};
  for(const p of ['materials','corridor','procurement'])pins[p]=await f.packet(p,'restricted','2026-10-19T00:20:00Z');
  const release=await retainIndustrialRelease(ledger,{input:input('restricted',pins),authority,conditions});
  await reopenIndustrialRelease(ledger,release.id);
  await assert.rejects(prepareIndustrialExport(ledger,release.id,{recipient:'fixture',actor:authority,purpose}),/EXPORT_RIGHTS/);
  const pending=await reopenIndustrialRelease(ledger,release.id);
  await f.doc('fixture:release:revoke','wls:rights-revocation',{qualificationRef:'fixture:release:corridor:rights'},{},now());
  await assert.rejects(pending.authorizeDelivery(),/CURRENT_ACCESS/);
  await assert.rejects(reopenIndustrialRelease(ledger,release.id),/CURRENT_ACCESS/);
 }finally{await ledger.close();await rm(root,{recursive:true,force:true});}
});
