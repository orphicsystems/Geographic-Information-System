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
const out=resolve(process.env.WLS_OBSERVATION_DIRECTORY??'docs/qualification/domain-graphs/native');
await mkdir(out,{recursive:true});
const root=await mkdtemp('/tmp/wls-native-domain-graphs-');
const receipt={schema:'wls.domain-graph-native-check.v1',status:'running',
 scope:'Actual normalization/Ledger/typed-graph/review/NCP and native HTTP inspection with authored structural sources and permission declarations and Xvfb/lavapipe software rendering. No physical GPU, production, genuine source rights or named AT qualification.',
 sourceRevision:process.env.WLS_DEVELOPMENT_CHECK?'unfrozen-development':JSON.parse(await readFile('docs/qualification/source-manifest.json','utf8')).revision};
const ledger=await openLedger(root+'/ledger'),spawn=childProcess.spawn,calls=[];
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
childProcess.spawn=function(...args){
 const child=Reflect.apply(spawn,this,args);
 if(args[1]?.includes('wls.pipeline_worker')){
  const end=child.stdin.end;child.stdin.end=function(raw,...rest){calls.push(JSON.parse(Buffer.from(raw).toString()).action);return Reflect.apply(end,this,[raw,...rest]);};
 }return child;
};syncBuiltinESMExports();
try{
 if(await probe(6095))throw Error('NATIVE_QUALIFICATION_DISPLAY_OCCUPIED');
 const {reader,cutoff,revokeGraph}=await domainGraphFixture(ledger);
 const scope={product:'materials',cutoff},revoke=revokeGraph;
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
  WLS_DOMAIN_GRAPH_SCREENSHOT_DIRECTORY:out};
 displayLog=createWriteStream(out+'/domain-graphs-display.log');
 display=spawn(xvfb,[':95','-screen','0','1440x1000x24','-nolisten','unix','-nolisten','local','-listen','tcp','-auth',authority],{env,stdio:['ignore','pipe','pipe']});
 display.once('error',e=>{receipt.displayError=e.message;});
 display.stdout.pipe(displayLog,{end:false});display.stderr.pipe(displayLog,{end:false});
 let ready=false;
 for(let i=0;i<50;i++){
  if(await probe(6095)){ready=true;break;}
  if(display.exitCode!==null)break;
  await new Promise(r=>setTimeout(r,100));
 }if(!ready)throw Error('SOFTWARE_DISPLAY_START_FAILED');
 const binary=resolve('target/debug/examples/retained_graph');
 receipt.binarySha256=createHash('sha256').update(await readFile(binary)).digest('hex');
 receipt.xvfbSha256=createHash('sha256').update(await readFile(xvfb)).digest('hex');
 receipt.softwareIcdSha256=createHash('sha256').update(await readFile(icd)).digest('hex');
 log=createWriteStream(out+'/domain-graphs-native.log');let stdout='',stderr='';
 native=spawn(binary,[],{env,stdio:['ignore','pipe','pipe']});
 native.stdout.on('data',b=>{
  stdout+=b;log.write(b);
  if(stdout.includes('DOMAIN_GRAPH_NATIVE_READY_FOR_REVOCATION')&&!revoked){
   revoked=true;revokePromise=revoke();
  }
 });native.stderr.on('data',b=>{stderr+=b;log.write(b);});
 timer=setTimeout(()=>{native.kill('SIGTERM');killTimer=setTimeout(()=>native.kill('SIGKILL'),2000);},110000);
 const code=await new Promise((r,j)=>{native.once('error',j);native.once('exit',r);});
 clearTimeout(timer);clearTimeout(killTimer);await revokePromise;
 if(code!==0||!stdout.includes('DOMAIN_GRAPH_NATIVE_PASSED:'))throw Error('NATIVE_DOMAIN_GRAPH_WALKTHROUGH_FAILED');
 if(stdout.split('DOMAIN_GRAPH_NATIVE_INSPECTED:').length-1!==2)throw Error('NATIVE_DOMAIN_GRAPH_OUTCOME_COVERAGE');
 if(!stderr.includes('llvmpipe')&&!stdout.includes('llvmpipe'))throw Error('SOFTWARE_RENDERER_NOT_OBSERVED');
 if(calls.filter(c=>c==='analyze').length!==analyses||(await ledger.list()).length!==before+1)throw Error('INSPECTION_EXECUTED_OR_ADMITTED');
 await reader.query(new URLSearchParams({product:scope.product,cutoff:scope.cutoff,limit:'100'}));
 receipt.screenshots=[];
 for(const product of ['materials','procurement']){
  const path=out+'/native-'+product+'.png';
  receipt.screenshots.push({path,sha256:createHash('sha256').update(await readFile(path)).digest('hex')});
 }
 receipt.checks={twoNativeProducts:'pass',originalNodesRelationshipsReviews:'pass',exactSourceRecordSelection:'pass',
  noAnalysisOrAdmissionDuringReads:'pass',independentGraphRevocationClears:'pass',
  underlyingProjectionRemainsReadable:'pass',softwareRendererObserved:'pass'};
 receipt.status='pass';
}catch(error){receipt.status='fail';receipt.failure=error.stack;process.exitCode=1;}
finally{
 clearTimeout(timer);clearTimeout(killTimer);
 await Promise.all([stop(native),stop(display)]);
 log?.end();displayLog?.end();
 if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await ledger.close();await rm(root,{recursive:true,force:true});
 childProcess.spawn=spawn;syncBuiltinESMExports();
 await writeFile(out+'/domain-graphs-native.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}
