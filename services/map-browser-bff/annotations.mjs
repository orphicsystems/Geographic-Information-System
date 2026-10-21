/** Private immutable authored revisions; this is not a source/admission journal. */
import {constants} from 'node:fs';
import {open,mkdir,readdir,link,unlink} from 'node:fs/promises';
import {syncDirectory} from '../durable-directory.mjs';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {annotationRevision} from '../../contracts/map-workbench/state.ts';
import {annotationDraft} from '../../contracts/map-workbench/annotation-revision.ts';
const limit=16384;
export function annotationSnapshot(value){
 if(!value||!Number.isSafeInteger(value.revision)||value.revision<0)throw Error('annotation_revision');
 const parent=value.revision===0?null:{id:value.id,revision:value.revision-1,assertionId:value.parentRef};
 const checked=annotationRevision(parent,annotationDraft(value));
 if(digest(checked)!==digest(value))throw Error('annotation_file_binding');return structuredClone(value);
}
async function read(path){const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const stat=await f.stat();if(!stat.isFile()||stat.size>limit)throw Error('annotation_file_budget');const bytes=Buffer.alloc(limit+1),{bytesRead}=await f.read(bytes,0,bytes.length,0);if(bytesRead>limit)throw Error('annotation_file_budget');return parseStrict(bytes.subarray(0,bytesRead).toString('utf8'));}finally{await f.close();}}
export class AnnotationStore{
 constructor(root){this.root=root;this.histories=new Map();this.heads=new Map();}
 async refresh(){
  if(!this.root)return;
  let files;try{files=await readdir(this.root);}catch(e){if(e.code==='ENOENT')return;throw e;}
  files=files.filter(f=>/^[a-f0-9]{64}\.json$/.test(f));if(files.length>2048)throw Error('annotation_file_budget');
  const rows=[];for(const file of files){const row=annotationSnapshot(await read(resolve(this.root,file)));if(row.assertionId!=='sha256:'+file.slice(0,-5))throw Error('annotation_file_binding');rows.push(row);}
  rows.sort((a,b)=>a.revision-b.revision||a.id.localeCompare(b.id));const heads=new Map(),histories=new Map();
  for(const row of rows){const previous=heads.get(row.id)??null;if(row.revision!==(previous?.revision??-1)+1)throw Error('annotation_history_conflict');
   const checked=annotationRevision(previous,annotationDraft(row));if(digest(checked)!==digest(row))throw Error('annotation_history_binding');
   heads.set(row.id,row);const list=histories.get(row.id)??[];list.push(row);histories.set(row.id,list);
  }
  if(heads.size>256)throw Error('annotation_budget');this.heads=heads;this.histories=histories;
 }
 async write(draft,guard){
  let lock=null,temporary=null;
  if(this.root){await mkdir(this.root,{recursive:true,mode:0o700});try{lock=await open(resolve(this.root,'annotation-write.lock'),'wx',0o600);}catch(e){if(e.code==='EEXIST')throw Error('annotation_revision_conflict');throw e;}}
  try{
   await this.refresh();const previous=this.heads.get(draft.id)??null;await guard(previous);
   const result=annotationRevision(previous,draft),raw=jsonWire(result);if(Buffer.byteLength(raw)>limit)throw Error('annotation_byte_budget');
   if(!previous&&this.heads.size>=256)throw Error('annotation_budget');if([...this.histories.values()].reduce((n,h)=>n+h.length,0)>=2048)throw Error('annotation_file_budget');
   if(this.root){temporary=resolve(this.root,'annotation-'+randomUUID()+'.tmp');const f=await open(temporary,'wx',0o600);try{await f.writeFile(raw);await f.sync();}finally{await f.close();}
    await guard(previous);await link(temporary,resolve(this.root,result.assertionId.slice(7)+'.json'));await unlink(temporary);temporary=null;
    await syncDirectory(this.root);
   }else await guard(previous);
   this.heads.set(result.id,result);this.histories.set(result.id,[...(this.histories.get(result.id)??[]),result]);return result;
  }finally{if(temporary)await unlink(temporary).catch(()=>{});if(lock){await lock.close();await unlink(resolve(this.root,'annotation-write.lock'));}}
 }
}
