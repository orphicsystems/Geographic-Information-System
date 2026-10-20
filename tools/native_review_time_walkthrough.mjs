/** Actual HTTP inspection through the native production widget, software rendering only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {randomBytes,createHash} from 'node:crypto';
import net from 'node:net';
import {resolve} from 'node:path';
import {openLedger} from '../adapters/persistent-ledger.mjs';
import {createServer} from '../services/query-api/server.mjs';
import {domainGraphFixture} from './domain_graph_fixture.mjs';
const xvfb=process.env.WLS_XVFB_EXECUTABLE,icd=process.env.WLS_SOFTWARE_ICD,libraries=process.env.WLS_SOFTWARE_LIBRARY_PATH;
if(!xvfb||!icd||!libraries)throw Error('EXPLICIT_SOFTWARE_RENDERER_PATHS_REQUIRED');
const out=resolve(process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/review-time');
await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-native-review-time-');
const receipt={schema:'wls.review-time-native-check.v1',status:'running',
 scope:'Actual Ledger and native HTTP inspection with authored graph source/permission declarations and Xvfb/lavapipe software rendering. No physical GPU, production, genuine source rights or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision};
const ledger=await openLedger(root+'/ledger'),spawn=childProcess.spawn,calls=[];
let server,display,native,log,displayLog,timer,killTimer;
const exited=p=>p?new Promise(r=>{if(p.exitCode!==null||p.signalCode!==null)return r();p.once('exit',r);}):Promise.resolve();
const stop=async p=>{
 if(!p||p.exitCode!==null||p.signalCode!==null)return;
 p.kill('SIGTERM');const kill=setTimeout(()=>p.kill('SIGKILL'),2000);
 try{await exited(p);}finally{clearTimeout(kill);}
};
const probe=port=>new Promise(r=>{
 const socket=net.connect({host:'127.0.0.1',port});socket.setTimeout(200);
 socket.once('connect',()=>{socket.destroy();r(true);});
 socket.once('error',()=>r(false));socket.once('timeout',()=>{socket.destroy();r(false);});
});
childProcess.spawn=function(...args){
 const child=Reflect.apply(spawn,this,args);
 if(args[1]?.includes('wls.pipeline_worker')){
  const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
 }return child;
};syncBuiltinESMExports();
try{
 if(await probe(6095))throw Error('NATIVE_QUALIFICATION_DISPLAY_OCCUPIED');
 const f=await domainGraphFixture(ledger),{reader}=f,scope={product:'materials',cutoff:f.cutoff},revoke=f.revokeGraph;
 const originalSource=(await ledger.read(f.sourceRef)).bytes.toString('utf8');
 const before=(await ledger.list()).length,analyses=calls.filter(c=>c==='analyze').length;
 server=createServer(reader);await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const runtime=root+'/runtime',cache=root+'/mesa-cache',authority=root+'/Xauthority';
 await mkdir(runtime,{mode:0o700});await mkdir(cache,{mode:0o700});
 const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16BE(n);return b;};
 const fields=[Buffer.alloc(0),Buffer.from('95'),Buffer.from('MIT-MAGIC-COOKIE-1'),randomBytes(16)];
 await writeFile(authority,Buffer.concat([u16(65535),...fields.flatMap(b=>[u16(b.length),b])]),{mode:0o600});
 const env={...process.env,DISPLAY:'127.0.0.1:95',XAUTHORITY:authority,
  VK_ICD_FILENAMES:resolve(icd),LD_LIBRARY_PATH:resolve(libraries),XDG_RUNTIME_DIR:runtime,
  MESA_SHADER_CACHE_DIR:cache,WGPU_BACKEND:'vulkan',WLS_VIEW_CUTOFF:scope.cutoff,
  WLS_QUERY_PORT:String(server.address().port),
  WLS_REVIEW_TIME_SOURCE:originalSource,WLS_REVIEW_TIME_AT:'2026-10-19T08:00:00.125-04:00'};
 displayLog=createWriteStream(out+'/graph-display.log');
 display=spawn(xvfb,[':95','-screen','0','1440x1000x24','-nolisten','unix','-nolisten','local','-listen','tcp','-auth',authority],{env,stdio:['ignore','pipe','pipe']});
 display.once('error',e=>{receipt.displayError=e.message;});
 display.stdout.pipe(displayLog,{end:false});display.stderr.pipe(displayLog,{end:false});
 let ready=false;
 for(let i=0;i<50;i++){
  if(await probe(6095)){ready=true;break;}
  if(display.exitCode!==null)break;
  await new Promise(r=>setTimeout(r,100));
 }if(!ready)throw Error('SOFTWARE_DISPLAY_START_FAILED');
 const binary=resolve('target/debug/examples/review_time');
 receipt.binarySha256=createHash('sha256').update(await readFile(binary)).digest('hex');
 receipt.xvfbSha256=createHash('sha256').update(await readFile(xvfb)).digest('hex');
 receipt.softwareIcdSha256=createHash('sha256').update(await readFile(icd)).digest('hex');
 receipt.processes=[];let original;
 for(const mode of ['save','reopen','revoked']){
  if(mode==='revoked')await revoke();
  const screenshot=out+'/native-review-time-'+mode+'.png';
  log=createWriteStream(out+'/native-review-time-'+mode+'.log');let stdout='',stderr='';
  native=spawn(binary,[],{env:{...env,WLS_NATIVE_VIEW_FILE:root+'/saved-view.json',WLS_REVIEW_TIME_MODE:mode,WLS_REVIEW_TIME_SCREENSHOT:screenshot},stdio:['ignore','pipe','pipe']});
  native.stdout.on('data',b=>{stdout+=b;log.write(b);});native.stderr.on('data',b=>{stderr+=b;log.write(b);});
  timer=setTimeout(()=>{native.kill('SIGTERM');killTimer=setTimeout(()=>native.kill('SIGKILL'),2000);},80000);
  const code=await new Promise((r,j)=>{native.once('error',j);native.once('exit',r);});clearTimeout(timer);clearTimeout(killTimer);await new Promise(r=>log.end(r));log=null;
  if(code!==0||!stdout.includes('REVIEW_TIME_NATIVE_PASSED:'))throw Error('NATIVE_REVIEW_TIME_'+mode.toUpperCase()+'_FAILED');
  if(!stderr.includes('llvmpipe')&&!stdout.includes('llvmpipe'))throw Error('SOFTWARE_RENDERER_NOT_OBSERVED');
  const bytes=await readFile(root+'/saved-view.json');original??=bytes;if(!bytes.equals(original))throw Error('REOPEN_MUTATED_SAVED_FILE');
  const result={mode,status:'pass',softwareAdapter:stdout.split('\n').find(s=>s.includes('REVIEW_TIME_NATIVE_ADAPTER:'))};
  if(mode!=='revoked'){result.screenshot=screenshot;result.screenshotSha256=createHash('sha256').update(await readFile(screenshot)).digest('hex');}
  receipt.processes.push(result);
 }
 const saved=JSON.parse(original);if(saved.schema!=='wls.view.v5'||saved.scientific||!saved.graph||saved.graph.schema!=='wls.saved-graph-selection.v2'||saved.graph.review.effectiveAt!==env.WLS_REVIEW_TIME_AT||saved.graph.recordRef!==f.sourceRef||original.includes(Buffer.from(originalSource)))throw Error('SAVED_FILE_CONTRACT');
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('REOPEN_EXECUTED_OR_ADMITTED');
 await reader.query(new URLSearchParams({product:scope.product,cutoff:scope.cutoff,limit:'100'}));
 receipt.savedSelection=saved.graph;receipt.savedFileSha256=createHash('sha256').update(original).digest('hex');
 receipt.checks={selectionMethod:'programmatic end-to-end; actual pointer and input controls tested separately',exactReviewTimeAcrossRestarts:'pass',separateProcessReopen:'pass',sameOriginalGraphAndSource:'pass',privateFileUnchanged:'pass',pendingSaveRefused:'pass',graphSourceRevoked:'pass',noReadTimeAnalysisOrAdmission:'pass'};
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;}
finally{
 clearTimeout(timer);clearTimeout(killTimer);
 await Promise.all([stop(native),stop(display)]);
 log?.end();displayLog?.end();
 if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await ledger.close();await rm(root,{recursive:true,force:true});
 childProcess.spawn=spawn;syncBuiltinESMExports();
 await writeFile(out+'/native-review-time.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
