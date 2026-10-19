/** CPU qualification fixture only. Never starts an operational source pipeline. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';import {randomUUID} from 'node:crypto';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {pipelineCall,retainDocument,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
import {retainVerification,recordClosure} from '../services/pipeline/lineage.mjs';
import {retainRecordedPacket,reopenRecordedPacket} from '../services/pipeline/packets.mjs';
import {attachRecordedPackets} from '../services/query-api/recorded-packets.mjs';import {createServer} from '../services/query-api/server.mjs';
const run=randomUUID(),root=resolve('local-results/recorded-ui-'+run);await mkdir(root,{recursive:true});const ledger=await openLedger(root),at='2026-10-19T01:08:00Z',authority='fixture:recorded-ui-reviewer',conditions=['CPU technical UI fixture and fixture scope only. Genuine ECCC bytes do not establish operational rights, physical truth or a complete genuine product.'];
const doc=(id,kind,body,metadata={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body)),metadata,publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
let server;try{
 const raw=await readFile('fixtures/recorded-source/eccc-water.json'),capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:'2026-10-19T01:07:33.676Z',artifactDigest:sha(raw)};
 await doc('fixture:ui-source','wls:collector-document',raw,{capture});await doc('fixture:ui-terms','wls:source-terms',{terms:'Author-owned qualification fixture; no publisher permission is asserted.'});
 const gate={state:'allowed',reviewedTermsRef:'fixture:ui-terms',reviewer:authority,rightsVersion:'fixture:ui:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2027-01-01T00:00:00Z'},gates=Object.fromEntries(['retention','transformation','internal-display','redistribution'].map(k=>[k,gate]));
 await doc('fixture:ui-rights','wls:rights-qualification',{sourceId:'eccc-water',allowedProducts:['corridor'],gates});
 const rows=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});await doc('fixture:ui-rows','wls:normalized-source-rows',rows,{sourceId:'eccc-water',rawRecordRef:'fixture:ui-source',qualificationRecordRef:'fixture:ui-rights'});
 const ncp=await analyzeRetained(ledger,{inputRefs:['fixture:ui-rows'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:at},cutoff:at,authority,conditions}),projectionRef='fixture:ui-projection:'+run;
 await retainProjection(ledger,{id:projectionRef,occurrenceRef:ncp.id,inputRefs:['fixture:ui-rows'],product:'corridor',inputCutoff:at,authority,conditions});
 const v=await retainVerification(ledger,{targetRefs:[projectionRef],cutoff:new Date().toISOString(),product:'corridor',authority,conditions,assessments:[{dimension:'semantics',outcome:'fail',reason:'Deliberate fixture failure: treating a water-level observation as a truck restriction is unsupported.',verifierId:authority,evidenceRefs:['fixture:ui-rows']}]});
 const cutoff=new Date().toISOString(),closure=await recordClosure(ledger,[projectionRef,v.id],cutoff),ids=[...closure.records.keys(),'fixture:ui-packet-rights'];
 await doc('fixture:ui-packet-rights','wls:rights-qualification',{sourceId:'wls:authored-documents',recordRefs:ids,referenceRefs:ids,allowedProducts:['corridor'],gates});
 const p=await retainRecordedPacket(ledger,{targetRefs:[projectionRef],verificationRefs:[v.id],authoredQualificationRef:'fixture:ui-packet-rights',product:'corridor',inputCutoff:at,viewCutoff:cutoff,authority,conditions});
 const packet=(await reopenRecordedPacket(ledger,p.id)).packet;await writeFile('docs/qualification/current/recorded-ui-packet.json',JSON.stringify(packet)+'\n');
 const viewCutoff=new Date(Math.ceil(Date.now()/1000)*1000).toISOString().replace('.000Z','Z');await writeFile('local-results/recorded-ui-context.json',JSON.stringify({schema:'wls.recorded-ui-smoke.v1',root,projectionRef,packetRef:p.id,verificationRef:v.id,executionId:ncp.occurrence.execution.execution_id,nativeResultId:ncp.occurrence.result.result_id,viewCutoff,scope:conditions[0]})+'\n');
 const reader=attachRecordedPackets(recordedReader(ledger,{projectionRefs:{corridor:projectionRef}}),ledger,{packetRefs:{corridor:p.id}});server=createServer(reader);await new Promise((r,j)=>{server.once('error',j);server.listen(8173,'127.0.0.1',r);});console.log('RECORDED_UI_FIXTURE_READY '+projectionRef);
}catch(e){await ledger.close();throw e;}
let closing=false;async function stop(){if(closing)return;closing=true;await new Promise(r=>server.close(r));await ledger.close();}process.once('SIGTERM',()=>void stop());process.once('SIGINT',()=>void stop());
