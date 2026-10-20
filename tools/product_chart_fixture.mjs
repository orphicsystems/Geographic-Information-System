/** Authored source structures and rights declarations, not genuine source qualification. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {sha} from '../adapters/persistent-ledger.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../services/pipeline/runtime.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {retainProjection,recordedReader} from '../services/query-api/recorded.mjs';

export async function productChartFixture(ledger){
 const root=resolve(import.meta.dirname,'..'),at='2026-10-19T00:00:00Z',reviewAt='2026-10-19T00:10:00Z';
 const inputCutoff='2026-10-19T00:20:00Z',purpose='fixture:product-charts',authority='fixture:chart-author';
 const conditions=['Authored structural source examples and fixture rights only. No genuine publisher, physical, procurement or production qualification.'];
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,
  bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,
  publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 await doc('fixture:chart:terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:'fixture:chart:terms',reviewer:authority,rightsVersion:'fixture:1',
  reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 const projectionRefs={},runs={},rows={};
 for(const [product,sourceId]of [['materials','comtrade-preview'],['procurement','ted-notice']]){
  await doc('fixture:chart:'+product+':rights','wls:rights-qualification',{sourceId,
   allowedProducts:[product],allowedPurposes:[purpose],
   gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(k=>[k,gate]))});
  const inputs=[],allRows=[];
  const raws=product==='materials'?[Buffer.from(jsonWire({data:[['1',60],['2',30],['3',null]].map(([code,value])=>({
   flowCode:'M',reporterCode:124,cmdCode:'390210',classificationCode:'H6',period:'2025',freqCode:'A',
   partnerCode:Number(code),primaryValue:value,netWgt:null,isAggregate:false,isReported:true,
  }))}))]:await Promise.all(['None',"'cancel'"].map(async arg=>Buffer.from((await promisify(execFile)(
   root+'/.venv/bin/python',['-c',"import sys;sys.path[:0]=['tests','python'];from test_source_normalizers import notice_fixture;sys.stdout.buffer.write(notice_fixture("+arg+"))"],
   {cwd:root,timeout:10000,maxBuffer:131072,encoding:'buffer'})).stdout)));
  for(const [index,raw]of raws.entries()){
   const prefix='fixture:chart:'+product+':'+index,capture={sourceId,url:'https://example.invalid/authored-chart-fixture',
    receivedAt:at,artifactDigest:sha(raw)};
   const normalized=await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')});
   await doc(prefix+':raw','wls:collector-document',raw,{capture});
   await doc(prefix+':rows','wls:normalized-source-rows',normalized,{rawRecordRef:prefix+':raw',
    qualificationRecordRef:'fixture:chart:'+product+':rights',sourceId,purpose});
   inputs.push(prefix+':rows');allRows.push(...normalized.rows);
  }
  let reviewScopes=[];
  if(product==='procurement'){
   const decision={schema:'wls.review-decision.v1',kind:'procurement-revision',scopeKey:'fixture:chart:lot-revision',
    status:'accepted',reason:'Explicit fixture author review of this authored revision chain.',
    evidenceRefs:inputs,inputCutoff:at,effectiveFrom:at,effectiveTo:null,supersedesRefs:[],
    value:{providerId:'ted',procedureId:'fixture-procedure',lotId:'LOT-0001',
     previousRowId:allRows[0].id,nextRowId:allRows[1].id}};
   await retainDecision(ledger,decision,{authority,conditions,rightsDecision:'PERMITTED',at:reviewAt});
   reviewScopes=[decision.scopeKey];
  }
  const parameters=product==='materials'?{material:'polypropylene-base-polymer',classification:'H6:390210',
   period:'2025',unit:'USD'}:{capabilities:[]};
  const run=await analyzeRetained(ledger,{inputRefs:inputs,product,
   operation:product==='materials'?'wls.material-exposure.v1':'wls.procurement-revisions.v1',
   parameters,cutoff:inputCutoff,purpose,authority,conditions,...(reviewScopes.length?{reviewScopes}:{})});
  if(run.status!=='completed')throw Error('PRODUCT_CHART_FIXTURE_FAILED');
  const projectionRef='fixture:chart:'+product+':projection';
  await retainProjection(ledger,{id:projectionRef,occurrenceRef:run.id,inputRefs:inputs,product,inputCutoff,authority,conditions});
  projectionRefs[product]=projectionRef;runs[product]=run;rows[product]=allRows;
 }
 const cutoff=new Date().toISOString(),makeReader=(readLedger=ledger)=>recordedReader(readLedger,{projectionRefs,purpose});
 return {reader:makeReader(),makeReader,projectionRefs,runs,rows,inputCutoff,cutoff,
  scope:product=>({product,projectionRef:projectionRefs[product],cutoff,inputCutoff}),
  revoke:product=>doc('fixture:chart:'+product+':revocation','wls:rights-revocation',
   {qualificationRef:'fixture:chart:'+product+':rights'},{},new Date().toISOString())};
}
