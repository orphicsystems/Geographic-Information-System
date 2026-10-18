/** Retained offline dossier reads. No worker invocation or canonical-admission promotion. */
import {digest}from'../../contracts/codec.ts';import{createHash}from'node:crypto';
import{QueryError}from'./query.mjs';
export function retainedDossiers(packets){
 const copies={};
 for(const [product,input]of Object.entries(packets)){
  if(!['materials','corridor','procurement'].includes(product))throw Error('unknown-dossier-product');
  const p=structuredClone(input),{packetDigest,...body}=p;
  if(p.schema!=='wls.evidence-packet.v1'||digest(body)!==packetDigest)throw Error('dossier-integrity');
  const inv=p.investigation;
  if(inv.product!==product||inv.dataMode!=='synthetic-main'||inv.canonicalAdmission!==false)throw Error('only-unadmitted-offline-dossiers-qualified');
  if(!Array.isArray(p.manifest)||p.manifest.length>1000)throw Error('dossier-manifest-limit');
  const ids=new Set();
  for(const e of p.manifest){
   if(ids.has(e.id)||typeof e.included!=='boolean')throw Error('dossier-manifest-membership');ids.add(e.id);
   if(e.included){const raw=Buffer.from(p.artifactsHex[e.id]??'','hex');if(raw.length!==e.sizeBytes||'sha256:'+createHash('sha256').update(raw).digest('hex')!==e.digest)throw Error('dossier-artifact-integrity');}
   else if(Object.hasOwn(p.artifactsHex,e.id))throw Error('excluded-artifact-present');
  }
  const included=p.manifest.filter(e=>e.included).map(e=>e.id).sort();
  if(JSON.stringify(Object.keys(p.artifactsHex).sort())!==JSON.stringify(included))throw Error('dossier-artifact-membership');
  copies[product]=p;
 }
 const get=product=>{if(!Object.hasOwn(copies,product))throw new QueryError('not-found','Retained product dossier unavailable');return structuredClone(copies[product]);};
 const envelope=(p,payload)=>({schema:'wls.retained-offline-read.v1',product:p.investigation.product,dataMode:'synthetic-main',canonicalAdmission:false,
  packetDigest:p.packetDigest,cutoff:p.investigation.inputs.cutoff,queryMode:'system-available-as-of',
  resultRef:p.investigation.result.result_id,executionRef:p.investigation.execution.execution_id,
  limitations:p.investigation.limitations,payload});
 return {dossier:product=>get(product),analysis:product=>{const p=get(product);return envelope(p,p.investigation.result.data.nativeOutput);},
  findings:product=>{const p=get(product);return envelope(p,p.investigation.findings);}};
}
