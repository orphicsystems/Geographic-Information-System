/** Actual HTTP result display through the native production widget, software rendering only. */
import {readFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import childProcess from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import net from 'node:net';
import {resolve} from 'node:path';
import {createServer} from '../services/query-api/server.mjs';
import {receiptResultsFixture} from './receipt_results_fixture.mjs';
const xvfb=process.env.WLS_XVFB_EXECUTABLE,icd=process.env.WLS_SOFTWARE_ICD,libraries=process.env.WLS_SOFTWARE_LIBRARY_PATH;
if(!xvfb||!icd||!libraries)throw Error('EXPLICIT_SOFTWARE_RENDERER_PATHS_REQUIRED');
const out=resolve(process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/receipt-results/native');
await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-native-receipt-results-');
const receipt={schema:'wls.receipt-results-native-check.v1',status:'running',
 scope:'Production native HTTP bridge and virtualized widget over three authored 100-row fixture pages, original clock anomalies and declared fixture permissions, with Xvfb/lavapipe software rendering. No real Ledger/NCP admission, physical GPU, production, genuine sources or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision};
const spawn=childProcess.spawn;
let server,display,native,log,displayLog,timer,killTimer,revokePromise,revoked=false;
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
try{
 if(await probe(6095))throw Error('NATIVE_QUALIFICATION_DISPLAY_OCCUPIED');
 const {reader,cutoff,deny}=await receiptResultsFixture();
 const scope={cutoff},revoke=async()=>{deny();await writeFile(root+'/revoked','yes');};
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
  WLS_RESULTS_SCREENSHOT_DIRECTORY:out,WLS_RESULTS_REVOKED_MARKER:root+'/revoked'};
 displayLog=createWriteStream(out+'/receipt-results-display.log');
 display=spawn(xvfb,[':95','-screen','0','1440x1000x24','-nolisten','unix','-nolisten','local','-listen','tcp','-auth',authority],{env,stdio:['ignore','pipe','pipe']});
 display.once('error',e=>{receipt.displayError=e.message;});
 display.stdout.pipe(displayLog,{end:false});display.stderr.pipe(displayLog,{end:false});
 let ready=false;
 for(let i=0;i<50;i++){
  if(await probe(6095)){ready=true;break;}
  if(display.exitCode!==null)break;
  await new Promise(r=>setTimeout(r,100));
 }if(!ready)throw Error('SOFTWARE_DISPLAY_START_FAILED');
 const binary=resolve('target/debug/examples/receipt_results');
 receipt.binarySha256=createHash('sha256').update(await readFile(binary)).digest('hex');
 receipt.xvfbSha256=createHash('sha256').update(await readFile(xvfb)).digest('hex');
 receipt.softwareIcdSha256=createHash('sha256').update(await readFile(icd)).digest('hex');
 log=createWriteStream(out+'/receipt-results-native.log');let stdout='',stderr='';
 native=spawn(binary,[],{env,stdio:['ignore','pipe','pipe']});
 native.stdout.on('data',b=>{
  stdout+=b;log.write(b);
  if(stdout.includes('RECEIPT_RESULTS_NATIVE_READY_FOR_REVOCATION')&&!revoked){
   revoked=true;revokePromise=revoke();
  }
 });native.stderr.on('data',b=>{stderr+=b;log.write(b);});
 timer=setTimeout(()=>{native.kill('SIGTERM');killTimer=setTimeout(()=>native.kill('SIGKILL'),2000);},110000);
 const code=await new Promise((r,j)=>{native.once('error',j);native.once('exit',r);});
 clearTimeout(timer);clearTimeout(killTimer);await revokePromise;
 if(code!==0||!stdout.includes('RECEIPT_RESULTS_NATIVE_PASSED:'))throw Error('NATIVE_RECEIPT_RESULTS_WALKTHROUGH_FAILED');
 if(stdout.split('RECEIPT_RESULTS_NATIVE_INSPECTED:').length-1!==3)throw Error('NATIVE_RECEIPT_RESULTS_OUTCOME_COVERAGE');
 if(!stderr.includes('llvmpipe')&&!stdout.includes('llvmpipe'))throw Error('SOFTWARE_RENDERER_NOT_OBSERVED');
 receipt.screenshots=[];
 for(const product of ['corridor','materials','procurement']){
  const path=out+'/native-'+product+'.png';
  receipt.screenshots.push({path,sha256:createHash('sha256').update(await readFile(path)).digest('hex')});
 }
 receipt.checks={threeOriginalPages:'pass',exactReceivedClockCounts:'pass',unknownClocksLast:'pass',
  filteringPreservesExactIdentityAndSupport:'pass',deniedRefreshClearsProjectionAndSelection:'pass',softwareRendererObserved:'pass'};
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;}
finally{
 clearTimeout(timer);clearTimeout(killTimer);
 await Promise.all([stop(native),stop(display)]);
 log?.end();displayLog?.end();
 if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await rm(root,{recursive:true,force:true});
 await writeFile(out+'/receipt-results-native.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
