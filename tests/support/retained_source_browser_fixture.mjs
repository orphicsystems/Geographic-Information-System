/** Authored source and permission fixtures using actual Ledger/NCP retention. */
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {openLedger,sha} from '../../adapters/persistent-ledger.mjs';
import {jsonWire} from '../../contracts/json-wire.ts';
import {retainDocument,pipelineCall,analyzeRetained} from '../../services/pipeline/runtime.mjs';
import {prepareRetainedSpatialSource} from '../../services/pipeline/spatial-source.mjs';
import {retainProjection,recordedReader} from '../../services/query-api/recorded.mjs';
import {makeRetainedGray8Tiff} from './retained_spatial_fixture.mjs';

export async function retainedSourceBrowserFixture(){
 const directory=await mkdtemp('/tmp/wls-source-browser-');let ledger;
 const at='2026-10-19T00:00:00Z',inputCutoff='2026-10-19T04:00:00Z',purpose='fixture:source-browser';
 const projectionRef='fixture:source-browser-projection',authority='fixture:source-browser-reviewer';
 const conditions=['Authored browser fixture only; no genuine rights, source truth or production qualification.'];
 const clocks={publishedAt:'2026-10-19T01:00:00Z',capturedAt:'2026-10-19T02:00:00Z',availableAt:'2026-10-19T03:00:00Z',admittedAt:'2026-10-19T03:30:00Z'};
 try{
  ledger=await openLedger(directory+'/ledger');
  const doc=(id,kind,value,metadata={},time={})=>retainDocument(ledger,{id,kind,bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,publishedAt:time.publishedAt??at,capturedAt:time.capturedAt??at,availableAt:time.availableAt??at,ruledAt:time.admittedAt??at,authority,conditions,rightsDecision:'PERMITTED'});
  await doc('fixture:source-browser-terms','wls:source-terms',{scope:'Authored declarations for CPU browser checks only.'});
  const gate={state:'allowed',reviewedTermsRef:'fixture:source-browser-terms',reviewer:authority,rightsVersion:'fixture:1',reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
  const qualification=(id,sourceId,recordRef)=>doc(id,'wls:rights-qualification',{sourceId,recordRefs:[recordRef],allowedProducts:['corridor'],allowedPurposes:[purpose],gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,gate]))});
  const raw=await readFile(new URL('../../fixtures/recorded-source/eccc-water.json',import.meta.url)),capture={sourceId:'eccc-water',url:'https://api.weather.gc.ca/collections/hydrometric-realtime/items',receivedAt:at,artifactDigest:sha(raw)};
  await doc('fixture:source-browser-product-raw','wls:collector-document',raw,{capture});
  await qualification('fixture:source-browser-product-rights','eccc-water','fixture:source-browser-product-raw');
  await doc('fixture:source-browser-product-rows','wls:normalized-source-rows',await pipelineCall({action:'normalize',capture,rawBytesHex:raw.toString('hex')}),{rawRecordRef:'fixture:source-browser-product-raw',qualificationRecordRef:'fixture:source-browser-product-rights',sourceId:'eccc-water'});
  const product=await analyzeRetained(ledger,{inputRefs:['fixture:source-browser-product-rows'],product:'corridor',operation:'wls.corridor-evidence.v1',parameters:{route_nodes:['401'],direction:'inbound-canada',mode:'truck',dispatch_at:inputCutoff},cutoff:inputCutoff,purpose,authority,conditions});
  if(product.status!=='completed')throw Error('BROWSER_PRODUCT_FIXTURE_FAILED');
  await retainProjection(ledger,{id:projectionRef,occurrenceRef:product.id,inputRefs:['fixture:source-browser-product-rows'],product:'corridor',inputCutoff,authority,conditions});
  const sources=[];
  for(const name of ['first','second','raster']){
   const raster=name==='raster',prefix='fixture:browser-source:'+name,sourceRef=prefix+':source',requestRef=prefix+':request',sourceQ=prefix+':rights',requestQ=prefix+':request-rights';
   const data=raster?makeRetainedGray8Tiff({padTo:32768}):Buffer.from(jsonWire({type:'FeatureCollection',features:Array.from({length:name==='first'?16:1},(_,index)=>({type:'Feature',id:name+'-'+index,geometry:{type:'Point',coordinates:[170,-0]},properties:{label:'Original '+name+' '+index,payload:name==='first'?'<script>window.assetInjected=true</script>':'Second original value',signed:-0}}))}));
   await qualification(sourceQ,prefix+':author',sourceRef);await qualification(requestQ,prefix+':request-author',requestRef);
   await doc(sourceRef,'wls:scientific-artifact',data,{purpose,mediaType:raster?'image/tiff':'application/geo+json',inputRefs:[],accessBinding:{qualificationRef:sourceQ,sourceId:prefix+':author'}},clocks);
   const request={schema:'wls.retained-spatial-request.v1',operation:raster?'wls.geo.read-raster-window.v1':'wls.geo.read-features.v1',purpose,cutoff:inputCutoff,sourceRef,sourceDigest:sha(data),crs:'EPSG:4326',verticalDatum:null,parameters:raster?{level:0,window:[15,15,2,2]}:{bbox:[169,-1,171,1],fields:['label','signed']}};
   await doc(requestRef,'wls:scientific-input',request,{purpose,inputRefs:[sourceRef],accessBinding:{qualificationRef:requestQ,sourceId:prefix+':request-author'}},{publishedAt:inputCutoff,capturedAt:inputCutoff,availableAt:inputCutoff,admittedAt:inputCutoff});
   const run=await prepareRetainedSpatialSource(ledger,{inputRef:requestRef,product:'corridor',cutoff:inputCutoff,authority,conditions});
   if(run.status!=='completed')throw Error('BROWSER_SOURCE_FIXTURE_FAILED');
   sources.push({name,data,sourceRef,requestRef,sourceQ,run});
  }
  const cutoff=new Date(Date.now()+1000).toISOString(),before=(await ledger.list()).length;
  const pins=[{projectionRef,product:'corridor',purpose,occurrenceRefs:sources.map(s=>s.run.id)}];
  const readOnly=Object.freeze({read:id=>ledger.read(id),list:()=>ledger.list(),admit:async()=>{throw Error('BROWSER_READ_ATTEMPTED_ADMISSION');}});
  return {directory,ledger,sources,clocks,purpose,projectionRef,inputCutoff,cutoff,before,
   reader:()=>recordedReader(readOnly,{projectionRefs:{corridor:projectionRef},purpose,spatialAssetPins:pins}),
   async revokeSource(source){const time=new Date().toISOString();await doc('fixture:browser-source-revocation:'+source.name,'wls:rights-revocation',{qualificationRef:source.sourceQ,reason:'Authored browser revocation test'},{},{publishedAt:time,capturedAt:time,availableAt:time,admittedAt:time});},
   async close(){await ledger.close();await rm(directory,{recursive:true,force:true});},
  };
 }catch(error){await ledger?.close();await rm(directory,{recursive:true,force:true});throw error;}
}
