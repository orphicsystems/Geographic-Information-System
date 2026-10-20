/** Versioned private presentation state, never a source or execution journal. */
import {constants} from 'node:fs';
import {mkdir,open,rename,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {savedInvestigation,narrative} from './saved-investigation.mjs';
import {annotationRevision} from '../../contracts/map-workbench/state.ts';
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const ref=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
const fields=['id','parentRevision','author','reason','geometry','frame','evidenceRefs','status'];
const limit=131072;
function step(value){
 if(!exact(value,['id','view','annotations'])||typeof value.id!=='string'||!/^step:[a-f0-9-]{36}$/.test(value.id)||!Array.isArray(value.annotations)||value.annotations.length>32)throw Error('narrative-step');
 savedInvestigation(value.view);
 for(const a of value.annotations){
  if(!Number.isSafeInteger(a.revision)||a.revision<0)throw Error('narrative-annotation');
  const draft=Object.fromEntries(fields.map(k=>[k,a[k]]));
  const checked=annotationRevision(a.revision===0?null:{id:a.id,revision:a.revision-1},draft);
  if(jsonWire(checked)!==jsonWire(a))throw Error('narrative-annotation-binding');
 }
 if(new Set(value.annotations.map(a=>a.id)).size!==value.annotations.length)throw Error('narrative-annotation-conflict');
 return structuredClone(value);
}
export function validateNarrative(value){
 if(!exact(value,['schema','id','revision','parentRef','title','steps','readOnly'])||value.schema!=='wls.private-narrative.v1'||value.readOnly!==true||!/^narrative:[a-f0-9-]{36}$/.test(value.id)||!Number.isSafeInteger(value.revision)||value.revision<0||value.revision>=64||!Array.isArray(value.steps)||!value.steps.length||value.steps.length>8||new Set(value.steps.map(s=>s.id)).size!==value.steps.length)throw Error('narrative-contract');
 if(value.revision===0?value.parentRef!==null:!ref(value.parentRef))throw Error('narrative-parent');
 narrative({title:value.title,note:''});value.steps.forEach(step);
 if(Buffer.byteLength(jsonWire(value))>limit)throw Error('narrative-byte-budget');
 return structuredClone(value);
}
async function read(path,max=limit){
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const stat=await f.stat();if(!stat.isFile()||stat.size>max)throw Error('narrative-file-budget');const raw=Buffer.alloc(max+1);const {bytesRead}=await f.read(raw,0,raw.length,0);if(bytesRead>max)throw Error('narrative-file-budget');return parseStrict(raw.subarray(0,bytesRead).toString('utf8'));}finally{await f.close();}
}
async function head(root){
 try{const value=await read(resolve(root,'narratives','head.json'),256);if(!exact(value,['ref'])||!ref(value.ref))throw Error('narrative-head');return value.ref;}
 catch(e){if(e.code==='ENOENT')return null;throw e;}
}
export async function readNarrative(root,requested=null){
 if(requested!==null&&!ref(requested))throw Error('narrative-reference');
 const selected=requested??await head(root);if(!selected)return null;
 let current=selected,first=null,previous=null;
 for(let count=0;current!==null;count++){
  if(count>=64)throw Error('narrative-history-budget');
  const value=validateNarrative(await read(resolve(root,'narratives',current.slice(7)+'.json')));
  if(digest(value)!==current)throw Error('narrative-integrity');
  if(previous&&(value.id!==previous.id||value.revision!==previous.revision-1))throw Error('narrative-history');
  first??=value;previous=value;current=value.parentRef;
 }
 return {ref:selected,value:first};
}
export async function reviseNarrative(root,expectedRef,mutation){
 if(expectedRef!==null&&!ref(expectedRef))throw Error('narrative-parent');
 const dir=resolve(root,'narratives');await mkdir(dir,{recursive:true,mode:0o700});
 // A crash leaves the exclusive lock for explicit operator recovery. Never
 // steal a potentially live writer's lock or replace a concurrent revision.
 const lock=await open(resolve(dir,'write.lock'),'wx',0o600);let temporary=null;
 try{
  const previous=await readNarrative(root);
  if((previous?.ref??null)!==expectedRef)throw Error('narrative-revision-conflict');
  let value=previous?structuredClone(previous.value):{schema:'wls.private-narrative.v1',id:'narrative:'+randomUUID(),revision:-1,parentRef:null,title:'Private investigation',steps:[],readOnly:true};
  if(mutation.action==='append'){
   if(!exact(mutation,['action','view','annotations','title']))throw Error('narrative-mutation');
   value.title=mutation.title;value.steps.push(step({id:'step:'+randomUUID(),view:mutation.view,annotations:mutation.annotations}));
  }else{
   if(!previous||!exact(mutation,['action','index',...(mutation.action==='move'?['direction']:mutation.action==='replace'?['view','annotations']:[])]))throw Error('narrative-mutation');
   const i=mutation.index;if(!Number.isSafeInteger(i)||i<0||i>=value.steps.length)throw Error('narrative-step-index');
   if(mutation.action==='remove')value.steps.splice(i,1);
   else if(mutation.action==='replace')value.steps[i]=step({...value.steps[i],view:mutation.view,annotations:mutation.annotations});
   else if(mutation.action==='move'){
    if(![-1,1].includes(mutation.direction)||i+mutation.direction<0||i+mutation.direction>=value.steps.length)throw Error('narrative-step-index');
    [value.steps[i],value.steps[i+mutation.direction]]=[value.steps[i+mutation.direction],value.steps[i]];
   }else throw Error('narrative-mutation');
  }
  value.revision++;value.parentRef=expectedRef;value=validateNarrative(value);const newRef=digest(value);
  const f=await open(resolve(dir,newRef.slice(7)+'.json'),'wx',0o600);try{await f.writeFile(jsonWire(value));await f.sync();}finally{await f.close();}
  temporary=resolve(dir,'head-'+randomUUID()+'.tmp');const pointer=await open(temporary,'wx',0o600);
  try{await pointer.writeFile(jsonWire({ref:newRef}));await pointer.sync();}finally{await pointer.close();}
  await rename(temporary,resolve(dir,'head.json'));temporary=null;
  const directory=await open(dir,'r');try{await directory.sync();}finally{await directory.close();}
  return {ref:newRef,value};
 }finally{if(temporary)await unlink(temporary).catch(()=>{});await lock.close();await unlink(resolve(dir,'write.lock'));}
}
