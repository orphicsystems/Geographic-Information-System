/** Rebuildable exact-scan generations. Ledger remains the sole record authority.
 * Immutable corpus bytes are synced and read back before the publication pointer
 * is atomically created. An orphan build is never an exact published generation.
 * This profile uses exact scans; it makes no inverted/ANN index performance claim.
 */
import {constants} from 'node:fs';
import {open,mkdir,readdir,lstat,link,unlink} from 'node:fs/promises';
import {syncDirectory} from '../durable-directory.mjs';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
const MAX_BYTES=1048576,MAX_FILES=128,MAX_TOTAL=67108864;
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const text=v=>typeof v==='string'&&v.length>0&&Buffer.byteLength(v)<=256&&!v.includes('\0');
const reference=r=>fields(r,['id','revision'])&&text(r.id)&&text(r.revision);
const order=(a,b)=>Buffer.compare(Buffer.from(a.id),Buffer.from(b.id))||Buffer.compare(Buffer.from(a.revision),Buffer.from(b.revision));
function normalize(context,corpus){
 if(!fields(context,['principalRef','product','purpose','policyEpoch','snapshotRef','recipeDigest'])||!Object.values(context).every(text))throw Error('index-context');
 if(!fields(corpus,['documents','relations','domainNodes'])||!Array.isArray(corpus.documents)||!Array.isArray(corpus.relations)||!Array.isArray(corpus.domainNodes)||corpus.documents.length>25000||corpus.relations.length>25000)throw Error('index-budget');
 const records=new Map();
 for(const d of corpus.documents){
  if(!fields(d,['record','text','embedding'])||!reference(d.record)||typeof d.text!=='string'||Buffer.byteLength(d.text)>262144||d.embedding!==null||records.has(d.record.id))throw Error('index-record');
  records.set(d.record.id,d.record.revision);
 }
 const edges=new Set();
 for(const e of corpus.relations){
  if(!fields(e,['record','source','target','relation_type'])||![e.record,e.source,e.target].every(reference)||!text(e.relation_type)||edges.has(e.record.id))throw Error('index-relation');
  if([e.source,e.target].some(r=>records.get(r.id)!==r.revision))throw Error('index-endpoint');edges.add(e.record.id);
 }
 const nodes=new Set();
 for(const n of corpus.domainNodes){if(!fields(n,['record','nodeType'])||!reference(n.record)||!text(n.nodeType)||records.get(n.record.id)!==n.record.revision||nodes.has(n.record.id))throw Error('index-domain-node');nodes.add(n.record.id);}
 return {documents:[...corpus.documents].sort((a,b)=>order(a.record,b.record)),relations:[...corpus.relations].sort((a,b)=>order(a.record,b.record)),domainNodes:[...corpus.domainNodes].sort((a,b)=>order(a.record,b.record))};
}
export function retrievalIndex(root){
 root=resolve(root);let tail=Promise.resolve();
 const serial=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
 const path=(id,suffix)=>{if(!/^[a-f0-9]{64}$/.test(id))throw Error('index-generation-ref');return resolve(root,id+suffix);};
 async function read(file){
  let link;try{link=await lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}
  if(link.isSymbolicLink()||!link.isFile())throw Error('index-file');
  let f;try{f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);}catch(e){if(e.code==='ELOOP'||e.code==='EPERM')throw Error('index-file');throw e;}
  try{const stat=await f.stat();if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('index-budget');
   const b=Buffer.alloc(MAX_BYTES+1),{bytesRead:n}=await f.read(b,0,b.length,0);if(n>MAX_BYTES)throw Error('index-budget');
   const envelope=parseStrict(b.subarray(0,n).toString('utf8'));
   if(!fields(envelope,['schema','digest','content'])||envelope.schema!=='wls.index-file.v1'||digest(envelope.content)!==envelope.digest)throw Error('index-integrity');return envelope.content;
  }finally{await f.close();}
 }
 async function capacity(extra){
  const names=await readdir(root);if(names.length>=MAX_FILES)throw Error('index-capacity');let bytes=extra;
  for(const name of names){
   if(name==='.writer-lock')continue;
   if(/^[a-f0-9-]+\.tmp$/.test(name))continue;
   if(!/^[a-f0-9]{64}\.(generation|publication)$/.test(name))throw Error('index-unrecognized-file');
   const s=await lstat(resolve(root,name));if(!s.isFile()||s.isSymbolicLink()||s.size>MAX_BYTES)throw Error('index-file');bytes+=s.size;
  }
  if(bytes>MAX_TOTAL)throw Error('index-capacity');
 }
 async function create(file,value){
  const bytes=Buffer.from(jsonWire({schema:'wls.index-file.v1',digest:digest(value),content:value}));if(bytes.length>MAX_BYTES)throw Error('index-budget');
  await capacity(bytes.length);const temp=resolve(root,randomUUID()+'.tmp');let f;
  try{f=await open(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);await f.writeFile(bytes);await f.sync();await f.close();f=null;
   try{await link(temp,file);}catch(e){if(e.code!=='EEXIST')throw e;const old=await read(file);if(digest(old)!==digest(value))throw Error('index-publication-conflict');}
   await syncDirectory(root);
  }finally{if(f)await f.close();await unlink(temp).catch(()=>{});}
 }
 return {resolve(context,corpus,{exact}={}){return serial(async()=>{
  try{const s=await lstat(root);if(!s.isDirectory()||s.isSymbolicLink())throw Error('index-root');}catch(e){if(e.code!=='ENOENT')throw e;}
  const canonical=normalize(context,corpus),scopeDigest=digest(context);
  const manifest={schema:'wls.exact-scan-generation.v1',profile:'wls.exact-scan-index.v1',scope:context,scope_digest:scopeDigest,corpus_digest:digest(canonical),record_count:canonical.documents.length,relation_count:canonical.relations.length,corpus:canonical};
  const identity=digest(manifest),generationRef='index-generation:'+identity,key=identity.slice(7);
  if(exact!==undefined&&exact!==generationRef)throw Error('index-generation-unavailable');
  const publication=await read(path(key,'.publication'));
  if(publication){
   if(!fields(publication,['schema','generationRef','scopeDigest','manifestDigest'])||publication.schema!=='wls.index-publication.v1'||publication.generationRef!==generationRef||publication.scopeDigest!==scopeDigest||publication.manifestDigest!==identity)throw Error('index-integrity');
   const retained=await read(path(key,'.generation'));
   if(!retained||digest(retained)!==identity||digest(retained)!==digest(manifest))throw Error('index-integrity');return {generationRef,manifest:retained};
  }
  if(exact!==undefined)throw Error('index-generation-unpublished');
  await mkdir(root,{recursive:true,mode:0o700});const s=await lstat(root);if(!s.isDirectory()||s.isSymbolicLink())throw Error('index-root');
  // Reject oversized builds before creating even an orphan file.
  if(Buffer.byteLength(jsonWire({schema:'wls.index-file.v1',digest:identity,content:manifest}))>MAX_BYTES)throw Error('index-budget');
  let lock;try{lock=await open(resolve(root,'.writer-lock'),constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);}catch(e){if(e.code==='EEXIST')throw Error('index-writer-unavailable');throw e;}
  try{
   await create(path(key,'.generation'),manifest);
   if(digest(await read(path(key,'.generation')))!==identity)throw Error('index-readback');
   await create(path(key,'.publication'),{schema:'wls.index-publication.v1',generationRef,scopeDigest,manifestDigest:identity});
  }finally{await lock.close();await unlink(resolve(root,'.writer-lock'));}
  return {generationRef,manifest};
 });}};
}
