/** Portable implementation of the existing wls-canonical-v1 commitment.
 * This is display identity, never a new native hash, journal or permission.
 */
import {jsonWire} from './json-wire.ts';
const encoder=new TextEncoder(),MAX_CANONICAL_BYTES=16_777_216;
export function canonicalBytes(value:unknown){
 // Preserve the existing one-MiB strict transport and binary64 input policy.
 jsonWire(value);
 const parts:Uint8Array[]=[];let length=0;
 const emit=(bytes:Uint8Array)=>{length+=bytes.length;if(length>MAX_CANONICAL_BYTES)throw Error('canonical_size_limit');parts.push(bytes);};
 const tag=(value:string)=>emit(encoder.encode(value));
 const scalar=(value:string)=>{const bytes=encoder.encode(value);tag('s'+bytes.length+':');emit(bytes);};
 const visit=(v:unknown,depth:number)=>{
  if(depth>32)throw Error('depth_limit');
  if(v===null){tag('n');return;}
  if(typeof v==='boolean'){tag(v?'t':'f');return;}
  if(typeof v==='number'){
   const raw=new Uint8Array(8);new DataView(raw.buffer).setFloat64(0,v,false);
   tag('d'+Array.from(raw,b=>b.toString(16).padStart(2,'0')).join(''));return;
  }
  if(typeof v==='string'){scalar(v);return;}
  if(Array.isArray(v)){tag('a'+v.length+':');for(let i=0;i<v.length;i++)visit(v[i],depth+1);return;}
  if(!v||typeof v!=='object')throw Error('invalid_object');
  const entries=Object.keys(v).map(key=>({key,bytes:encoder.encode(key)}));
  entries.sort((a,b)=>{for(let i=0;i<Math.min(a.bytes.length,b.bytes.length);i++)if(a.bytes[i]!==b.bytes[i])return a.bytes[i]-b.bytes[i];return a.bytes.length-b.bytes.length;});
  tag('o'+entries.length+':');
  for(const {key}of entries){visit(key,depth+1);visit((v as Record<string,unknown>)[key],depth+1);}
 };
 visit(value,0);const out=new Uint8Array(length);let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}return out;
}
export async function browserDigest(value:unknown):Promise<string>{
 const prefix=encoder.encode('wls-canonical-v1\0'),canonical=canonicalBytes(value),bytes=new Uint8Array(prefix.length+canonical.length);
 bytes.set(prefix);bytes.set(canonical,prefix.length);
 return 'sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
