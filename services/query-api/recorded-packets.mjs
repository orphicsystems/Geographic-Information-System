/** Pinned packet reads only; no admission, replay, URL or arbitrary record read. */
import {reopenRecordedPacket,recordedPacketContext} from '../pipeline/packets.mjs';
import {parseStrict} from '../../contracts/codec.ts';
import {parseTime,QueryError} from './query.mjs';
export function attachRecordedPackets(reader,ledger,{packetRefs}){
 if(!packetRefs||typeof packetRefs!=='object'||Array.isArray(packetRefs)||Object.entries(packetRefs).some(([p,id])=>!['corridor','materials','procurement'].includes(p)||typeof id!=='string'||!id||id.length>256))throw Error('PINNED_PACKET_REFS_REQUIRED');
 const pinned=structuredClone(packetRefs),guards=new WeakMap(),baseAuthorize=reader.authorizeDelivery?.bind(reader);
 async function load(product){
  if(!Object.hasOwn(pinned,product))throw new QueryError('unavailable','No pinned retained packet for this product');
  try{const r=await reopenRecordedPacket(ledger,pinned[product]);if(r.packet.product!==product)throw Error('PACKET_PRODUCT_BINDING');return r;}
  catch(error){if(error.code==='rights-blocked'||/CURRENT_ACCESS|REDISTRIBUTION|AUTHORED_SCOPE/.test(error.message))throw new QueryError('rights-blocked','Current packet permission is unavailable or changed');throw new QueryError('unavailable','Pinned retained packet is unavailable');}
 }
 const service={
  async dossier(product){const r=await load(product);guards.set(r.packet,r.authorizeDelivery);return r.packet;},
  async findings(product){
   const r=await load(product),p=r.packet;
   const value={schema:'wls.recorded-findings-read.v1',product,dataMode:'recorded',packetRef:pinned[product],packetDigest:p.packetDigest,canonicalAdmission:true,
    findings:p.verificationRefs.map(id=>{const e=p.manifest.find(e=>e.id===id);return {verificationRef:id,disposition:e.disposition,document:e.included?parseStrict(Buffer.from(p.artifactsHex[id],'hex').toString('utf8')):null};}),
    limitations:['Canonical admission records the documented findings; it does not promote their unknown checks or establish source truth.']};
   await r.authorizeDelivery();guards.set(value,r.authorizeDelivery);return value;
  },
  async findingsContext({product,projectionRef,cutoff}){
   if(!['corridor','materials','procurement'].includes(product)||typeof projectionRef!=='string'||!projectionRef||projectionRef.length>256)throw new QueryError('malformed','Explicit findings scope required');
   const boundary=parseTime(cutoff);if(!pinned[product])throw new QueryError('unavailable','No pinned findings for this product');
   let c;
   try{c=await recordedPacketContext(ledger,pinned[product]);}catch(error){if(error.code==='rights-blocked'||/CURRENT_ACCESS|AUTHORED_SCOPE/.test(error.message))throw new QueryError('rights-blocked','Current findings permission is unavailable or changed');throw new QueryError('unavailable','Pinned findings unavailable');}
   const {packet:p,closure,auth}=c;
   if(p.product!==product||!closure.records.has(projectionRef)||closure.records.get(projectionRef).row.predicate!=='wls:recorded-projection'||Math.max(parseTime(c.packetRecord.row.data.candidate.knownAt),parseTime(c.packetRecord.row.data.ruling.ruledAt))>boundary)throw new QueryError('unavailable','Findings are not bound to this available projection');
   const reports=[];
   for(const id of p.verificationRefs){
    const r=closure.records.get(id);if(Math.max(parseTime(r.row.data.candidate.knownAt),parseTime(r.row.data.ruling.ruledAt))>boundary)throw new QueryError('unavailable','Finding was unavailable at requested cutoff');
    if(!auth.q.recordRefs.includes(id)){reports.push({verificationRef:id,disposition:'reference-only:authored-byte-scope-unqualified',document:null});continue;}
    const d=parseStrict(r.bytes.toString('utf8'));
    if(d.schema!=='wls.retained-verification.v1'||d.product!==product||d.physicalTruthAttested!==false||!d.lineage.records.some(r=>r.id===projectionRef))throw new QueryError('unavailable','Finding target lineage does not include this projection');
    reports.push({verificationRef:id,disposition:'internal-display-only',document:d});
   }
   const value={schema:'wls.findings-context.v1',product,projectionRef,cutoff,packetRef:pinned[product],reports,physicalTruthAttested:false,
    limitations:['Checks apply only to their named target references and stated scope. Integrity is not truth; availability is not trusted time. Internal display does not grant redistribution.']};
   const check=async()=>{try{return await c.authorizeContext();}catch{throw new QueryError('rights-blocked','Current findings permission is unavailable or changed');}};
   await check();guards.set(value,check);return value;
  },
  async authorizeDelivery(value,options){if(guards.has(value)){try{return await guards.get(value)();}catch{throw new QueryError('rights-blocked','Current packet permission is unavailable or changed');}}if(baseAuthorize)return baseAuthorize(value,options);throw new QueryError('rights-blocked','Unbound packet delivery');}
 };
 return Object.assign(reader,service);
}
