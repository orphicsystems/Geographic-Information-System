/** Authored clock anomalies and 100-row pages; no genuine source or freshness qualification. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fixtureReader} from '../services/query-api/query.mjs';
export async function receiptResultsFixture(){
 const bundle=JSON.parse(await readFile(new URL('../fixtures/synthetic/investigations.json',import.meta.url),'utf8'));
 const template=bundle.projection.rows[0],cutoff='2026-10-20T12:00:00.125Z',available='2026-10-18T13:00:00Z';
 const clocks=[null,'2026-10-20T12:00:00+00:00','2026-10-20T12:00:00.126Z',
  cutoff,'2026-10-20T11:00:00.126Z','2026-10-20T11:00:00.125Z','2026-10-19T12:00:00.125Z','2026-10-13T12:00:00.125Z'];
 bundle.projection.rows=[];bundle.projection.cutoff=cutoff;bundle.artifacts={};
 for(const product of ['corridor','materials','procurement'])for(let i=0;i<100;i++){
  const suffix=String(i).padStart(3,'0'),row=structuredClone(template),text=`SYNTHETIC ${product} record ${suffix}; authored clock display only.`;
  const id=`fixture:receipt:${product}:${suffix}`,artifactRef=id+':source',digest='sha256:'+createHash('sha256').update(text).digest('hex');
  Object.assign(row,{id,product,title:`Authored ${product} result ${suffix}`,summary:text,status:i%3===0?'unknown':i%3===1?'observed':'partial',availableAt:available});
  Object.assign(row.assertion,{id:id+':assertion',entityId:id+':entity',kind:product,value:text,availableAt:available,
   support:[{artifactRef,digest,locator:'UTF-8 entire authored fixture text',exactText:text}]});
  for(const [key,value]of [['received',clocks[i%8]],['usable',available]]){
   row.assertion.clocks[key]={value,original:value,precision:value===null?'unknown':'millisecond',uncertaintySeconds:null,basis:'Authored software test clock; no physical validity claim.'};
  }
  bundle.projection.rows.push(row);bundle.artifacts[artifactRef]={id:artifactRef,text,digest,dataMode:'synthetic-main',rightsRef:'fixture-rights:internal-v1',internalDisplay:true};
 }
 const base=fixtureReader(JSON.stringify(bundle));let denied=false;
 const reader={...base,async authorizeDelivery(){if(denied)throw Object.assign(Error('revoked'),{code:'rights-blocked'});return {validUntil:Date.now()+60000};}};
 return {reader,cutoff,deny(){denied=true;},original:bundle};
}
