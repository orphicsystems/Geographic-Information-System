/** Disposable retrieval publication, never canonical evidence or NCP execution.
 * A claim is retained before ranking: loss of its result is unavailable, not a rerun.
 * Current permissions are deliberately absent and must be resolved by the reader.
 */
import {constants} from 'node:fs';
import {open,mkdir,readdir,rename,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
const hash=b=>createHash('sha256').update(b).digest('hex');
const MAX_BYTES=1048576,MAX_FILES=96,MAX_TOTAL=67108864;
export function retrievalCache(root){
 root=resolve(root);let tail=Promise.resolve();
 const serial=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
 const path=(key,suffix)=>{if(!/^[a-f0-9]{64}$/.test(key))throw Error('retrieval-cache-key');return resolve(root,key+suffix);};
 async function read(file){
  let f;try{f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);}catch(e){if(e.code==='ENOENT')return null;throw e;}
  try{const stat=await f.stat();if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('retrieval-cache-size');
   const b=Buffer.alloc(MAX_BYTES+1),{bytesRead:n}=await f.read(b,0,b.length,0);if(n>MAX_BYTES)throw Error('retrieval-cache-size');
   const envelope=parseStrict(b.subarray(0,n).toString('utf8'));
   if(Object.keys(envelope).sort().join(',')!=='content,digest,schema'||envelope.schema!=='wls.retrieval-cache-file.v1'||digest(envelope.content)!==envelope.digest)throw Error('retrieval-cache-integrity');return envelope.content;
  }finally{await f.close();}
 }
 async function capacity(bytes){
  const names=await readdir(root);if(names.length>=MAX_FILES)throw Error('retrieval-cache-capacity');let total=bytes;
  for(const name of names){if(!/^[a-f0-9]{64}\.(claim|result)$/.test(name))throw Error('retrieval-cache-unrecognized-file');const f=await open(resolve(root,name),constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await f.stat();if(!s.isFile())throw Error('retrieval-cache-file');total+=s.size;}finally{await f.close();}}
  if(total>MAX_TOTAL)throw Error('retrieval-cache-capacity');
 }
 async function write(file,content,{exclusive=false}={}){
  const bytes=Buffer.from(jsonWire({schema:'wls.retrieval-cache-file.v1',digest:digest(content),content}));if(bytes.length>MAX_BYTES)throw Error('retrieval-cache-size');await capacity(bytes.length);
  // Claims use O_EXCL as the cross-process ownership boundary. Result rename
  // publishes only a complete, synced file; incomplete claims cannot be stolen.
  const tmp=exclusive?file:resolve(root,hash(Buffer.from(file))+'.'+randomUUID()+'.tmp');let f;
  try{f=await open(tmp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);await f.writeFile(bytes);await f.sync();await f.close();f=null;if(!exclusive)await rename(tmp,file);
   const dir=await open(root,constants.O_RDONLY);try{await dir.sync();}finally{await dir.close();}
  }catch(e){if(f)await f.close();if(!exclusive)await unlink(tmp).catch(()=>{});throw e;}
 }
 return {
  key(bindings,requestId){return digest({schema:'wls.retrieval-cache-key.v1',bindings,requestId}).slice(7);},
  async lookup(key){const claim=await read(path(key,'.claim'));if(!claim)return null;if(claim.key!==key||claim.schema!=='wls.retrieval-cache-claim.v1')throw Error('retrieval-cache-binding');const result=await read(path(key,'.result'));if(result&&(result.key!==key||result.requestDigest!==claim.requestDigest))throw Error('retrieval-cache-binding');return {claim,result};},
  claim(key,requestDigest){return serial(async()=>{await mkdir(root,{recursive:true,mode:0o700});const old=await read(path(key,'.claim'));if(old)return false;try{await write(path(key,'.claim'),{schema:'wls.retrieval-cache-claim.v1',key,requestDigest},{exclusive:true});return true;}catch(e){if(e.code==='EEXIST')return false;throw e;}});},
  publish(key,value){return serial(async()=>{const claim=await read(path(key,'.claim'));if(!claim||claim.requestDigest!==value.requestDigest)throw Error('retrieval-cache-binding');if(await read(path(key,'.result')))throw Error('retrieval-cache-already-published');await write(path(key,'.result'),{...value,key});});}
 };
}
