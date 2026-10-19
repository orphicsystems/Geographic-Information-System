/** Trusted CPU process adapter. No request can choose code, paths or limits. */
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
const root=resolve(import.meta.dirname,'../..'),binary=resolve(root,'target/debug/wls-retrieval-engine');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function kernelBinding(){
 const receipt=parseStrict(readFileSync(resolve(root,'docs/qualification/current/retrieval-kernel-build.json'),'utf8'));
 function verify(){if(receipt.schema!=='wls.retrieval-kernel-build.v1'||sha(readFileSync(binary))!==receipt.binarySha256)throw Error('RETRIEVAL_BINARY_PIN');for(const p of receipt.files){if(!p.path.startsWith('services/retrieval-engine/src/')&&!p.path.startsWith('apps/bevy-dashboard/src/')&&!p.path.startsWith('contracts/retrieval/')&&p.path!=='Cargo.lock')throw Error('RETRIEVAL_SOURCE_PIN_PATH');if(sha(readFileSync(resolve(root,p.path)))!==p.sha256)throw Error('RETRIEVAL_SOURCE_PIN');}}
 verify();
 return {codeDigest:digest(receipt),semanticAdapterVersion:digest(receipt.files),async execute(input,{signal,timeoutMs=10000}={}){
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error('RETRIEVAL_DEADLINE');verify();const bytes=Buffer.from(jsonWire(input));if(bytes.length>1048576)throw Error('RETRIEVAL_INPUT_BUDGET');
  if(signal?.aborted)throw Error('RETRIEVAL_CANCELLED');
  return new Promise((ok,no)=>{
   const child=spawn('/usr/bin/prlimit',['--as=536870912','--cpu=10','--fsize=1048576','--',binary],{cwd:root,detached:true,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
   let chunks=[],size=0,diagnostic=0,error=null;
   const stop=code=>{error??=code;try{process.kill(-child.pid,'SIGKILL');}catch{}};
   const abort=()=>stop('RETRIEVAL_CANCELLED');const timer=setTimeout(()=>stop('RETRIEVAL_DEADLINE'),timeoutMs);signal?.addEventListener('abort',abort,{once:true});
   child.stdout.on('data',b=>{size+=b.length;if(size>1048576)stop('RETRIEVAL_OUTPUT_BUDGET');else chunks.push(b);});child.stderr.on('data',b=>{diagnostic+=b.length;if(diagnostic>4096)stop('RETRIEVAL_DIAGNOSTIC_BUDGET');});child.stdin.on('error',()=>{});
   child.once('error',()=>{error='RETRIEVAL_START_FAILED';});child.once('close',code=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error||code!==0)return no(Error(error??'RETRIEVAL_KERNEL_REFUSED'));try{ok(parseStrict(Buffer.concat(chunks).toString('utf8')));}catch{no(Error('RETRIEVAL_OUTPUT_CONTRACT'));}});
   child.stdin.end(bytes);
  });
 }};
}
