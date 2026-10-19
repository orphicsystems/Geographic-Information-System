/** Pinned packet reads only; no admission, replay, URL or arbitrary record read. */
import {reopenRecordedPacket} from '../pipeline/packets.mjs';
import {parseStrict} from '../../contracts/codec.ts';
import {QueryError} from './query.mjs';
export function attachRecordedPackets(reader,ledger,{packetRefs}){
 if(!packetRefs||typeof packetRefs!=='object'||Array.isArray(packetRefs)||Object.entries(packetRefs).some(([p,id])=>!['corridor','materials','procurement'].includes(p)||typeof id!=='string'||!id||id.length>256))throw Error('PINNED_PACKET_REFS_REQUIRED');
 const pinned=structuredClone(packetRefs),guards=new WeakMap(),baseAuthorize=reader.authorizeDelivery?.bind(reader);
 async function load(product){
  if(!Object.hasOwn(pinned,product))throw new QueryError('unavailable','No pinned retained packet for this product');
  try{const r=await reopenRecordedPacket(ledger,pinned[product]);if(r.packet.product!==product)throw Error('PACKET_PRODUCT_BINDING');return r;}
  catch(error){if(/CURRENT_ACCESS|REDISTRIBUTION|AUTHORED_SCOPE/.test(error.message))throw new QueryError('rights-blocked','Current packet permission is unavailable or changed');throw new QueryError('unavailable','Pinned retained packet is unavailable');}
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
  async authorizeDelivery(value){if(guards.has(value)){try{return await guards.get(value)();}catch{throw new QueryError('rights-blocked','Current packet permission is unavailable or changed');}}if(baseAuthorize)return baseAuthorize(value);throw new QueryError('rights-blocked','Unbound packet delivery');}
 };
 return Object.assign(reader,service);
}
