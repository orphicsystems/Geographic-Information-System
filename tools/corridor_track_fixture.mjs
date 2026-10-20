/** Authored CBSA-shaped reports, not genuine source/right qualification. */
import {sha} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';
export async function corridorTrackFixture(ledger,{extraReports=0}={}){
 if(!Number.isInteger(extraReports)||extraReports<0||extraReports>97)throw Error('CORRIDOR_FIXTURE_REPORT_BOUND');
 const at='2026-10-19T00:00:00Z',inputCutoff='2026-10-19T00:20:00Z',dispatchAt='2026-10-19T00:10:00Z';
 const purpose='fixture:corridor-tracks',authority='fixture:corridor-author',sourceId='cbsa-waits';
 const conditions=['Authored structural border-report examples and fixture rights only. No genuine publisher, physical applicability, route clearance or production qualification.'];
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,
  bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,
  publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 await doc('fixture:tracks:terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:'fixture:tracks:terms',reviewer:authority,rightsVersion:'fixture:1',
  reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 const qualificationRef='fixture:tracks:rights';
 await doc(qualificationRef,'wls:rights-qualification',{sourceId,allowedProducts:['corridor'],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
 const inputs=[],rows=[],raws=[];
 const reports=[
  {received:at,published:'2026-10-18T23:50:00Z',rows:[
   ['Ambassador Bridge','2026-10-18T19:00:00-04:00','No Delay'],
   ['Windsor-Detroit Tunnel','2026-10-18T23:30:00Z','15 minutes'],
  ]},
  {received:'2026-10-19T00:05:00Z',published:'2026-10-18T23:55:00Z',rows:[
   ['Gordie Howe International Bridge','2026-10-18T18:30:00-04:00','Not Available'],
  ]},
 ];
 for(let i=0;i<extraReports;i++)reports[0].rows.push(['Ambassador Bridge',
  `2026-10-18T23:${40+Math.floor(i/60)}:${String(i%60).padStart(2,'0')}Z`,'Authored wait '+i]);
 for(const [i,report]of reports.entries()){
  const raw=Buffer.from('é<meta name="dcterms.modified" content="'+report.published+'">'+report.rows.map(([name,time,wait])=>
   '<tr><th><b>'+name+'</b></th><td>Not Available</td><td>'+wait+'</td><td><time datetime="'+time+'">reported time</time></td></tr>').join(''));
  const prefix='fixture:tracks:'+i,capture={sourceId,url:'https://example.invalid/authored-border-report',
   receivedAt:report.received,artifactDigest:sha(raw)};
  const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
  await doc(prefix+':raw','wls:collector-document',raw,{capture},report.received);
  await doc(prefix+':rows','wls:normalized-source-rows',normalized,{rawRecordRef:prefix+':raw',qualificationRecordRef:qualificationRef,sourceId,purpose},report.received);
  inputs.push(prefix+':rows');rows.push(...normalized.rows);raws.push(raw);
 }
 const run=await analyzeRetained(ledger,{inputRefs:inputs,product:'corridor',operation:'wls.corridor-evidence.v1',
  parameters:{route_nodes:['windsor-border'],direction:'inbound-canada',mode:'truck',dispatch_at:dispatchAt},
  cutoff:inputCutoff,purpose,authority,conditions});
 if(run.status!=='completed')throw Error('CORRIDOR_TRACK_FIXTURE_FAILED');
 const projectionRef='fixture:tracks:projection';
 await retainProjection(ledger,{id:projectionRef,occurrenceRef:run.id,inputRefs:inputs,product:'corridor',inputCutoff,authority,conditions});
 const cutoff=new Date().toISOString(),scope={product:'corridor',projectionRef,cutoff,inputCutoff};
 const makeReader=(readLedger=ledger)=>recordedReader(readLedger,{projectionRefs:{corridor:projectionRef},purpose});
 return {reader:makeReader(),makeReader,scope,cutoff,dispatchAt,rows,raws,run,inputs,
  revoke:()=>doc('fixture:tracks:revoked','wls:rights-revocation',{qualificationRef},{},new Date().toISOString())};
}
