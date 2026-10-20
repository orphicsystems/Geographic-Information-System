/** Controlled process events qualify transport ownership; no native outcome is fabricated here. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {nativeAttemptProcess} from '../services/pipeline/native-attempt-process.mjs';
const request=()=>({schema:'wls.native-attempt-request.v1',action:'execute',attempt:'fixture',authorizationValidUntil:Date.now()+60000,configuration:{scope:{},payload:{},artifactRefs:[],sourceBytesBase64:'eA=='}});
function fixture(t,{pid=987654}={}){
 const child=new EventEmitter();Object.assign(child,{pid,exitCode:null,signalCode:null,stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()});
 const stops=[],groups=[];child.kill=signal=>{stops.push(signal);return true;};
 t.mock.method(process,'kill',(target,signal)=>{groups.push([target,signal]);return true;});
 const original=childProcess.spawn;childProcess.spawn=()=>child;syncBuiltinESMExports();
 t.after(()=>{childProcess.spawn=original;syncBuiltinESMExports();});
 let started;const arrived=new Promise(resolve=>started=resolve);child.stdin.on('finish',started);
 const options={nativeOutputRoot:'/tmp/wls-controlled-native-process',mode:'initialize'};
 return {child,stops,groups,arrived,options,
  ready(){child.stderr.emit('data',Buffer.from('WLS_NATIVE_ATTEMPT_READY\n'));},
  output(raw=Buffer.from('{"original":true}')){child.stdout.emit('data',raw);},
  exit(code=0,signal=null){child.exitCode=code;child.signalCode=signal;child.emit('exit',code,signal);},
  close(code=0){child.stdout.end();child.stderr.end();child.emit('close',code);},
 };
}

test('abort before readiness waits for the installed handler and preserves actual native reply',async t=>{
 const f=fixture(t),controller=new AbortController();
 const work=nativeAttemptProcess(request(),{...f.options,signal:controller.signal});await f.arrived;
 controller.abort();assert.deepEqual(f.stops,[]);f.ready();assert.deepEqual(f.stops,['SIGTERM']);
 f.output();f.exit();f.close();assert.equal((await work).toString(),'{"original":true}');assert.deepEqual(f.groups,[]);
});

test('actual exit wins a late abort; success still waits for pipe close',async t=>{
 const f=fixture(t),controller=new AbortController();let settled=false;
 const work=nativeAttemptProcess(request(),{...f.options,signal:controller.signal});work.then(()=>settled=true);await f.arrived;
 f.ready();f.output();f.exit();controller.abort();await Promise.resolve();assert.equal(settled,false);
 assert.deepEqual(f.stops,[]);assert.deepEqual(f.groups,[]);f.close();await work;
});

test('hard deadline termination keeps ownership until actual child settlement',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const f=fixture(t);let settled=false;
 const work=nativeAttemptProcess(request(),{...f.options,timeoutMs:10});const rejected=assert.rejects(work,/TIME_LIMIT_UNSEALED/);work.catch(()=>settled=true);await f.arrived;
 f.ready();t.mock.timers.tick(10);assert.deepEqual(f.stops,['SIGTERM']);t.mock.timers.tick(3000);
 assert.deepEqual(f.groups,[[-f.child.pid,'SIGKILL']]);await Promise.resolve();assert.equal(settled,false);
 f.exit(null,'SIGKILL');f.close(null);await rejected;
});

test('output and diagnostic limits kill only the owned live group and withhold bytes',async t=>{
 for(const [stream,size,code] of [['stdout',1048577,'OUTPUT_LIMIT'],['stderr',65537,'DIAGNOSTIC_LIMIT']]){
  await t.test(stream,async t=>{
   const f=fixture(t),work=nativeAttemptProcess(request(),f.options),rejected=assert.rejects(work,new RegExp(code));await f.arrived;
   if(stream==='stdout')f.ready();f.child[stream].emit('data',Buffer.alloc(size));
   assert.deepEqual(f.groups,[[-f.child.pid,'SIGKILL']]);f.exit(null,'SIGKILL');f.close(null);await rejected;
  });
 }
});

test('malformed first readiness bytes cannot authorize cooperative stop',async t=>{
 const f=fixture(t),work=nativeAttemptProcess(request(),f.options),rejected=assert.rejects(work,/READY_PROTOCOL/);await f.arrived;
 f.child.stderr.emit('data',Buffer.from('not a readiness marker'));
 assert.deepEqual(f.groups,[[-f.child.pid,'SIGKILL']]);assert.deepEqual(f.stops,[]);f.exit(null,'SIGKILL');f.close(null);await rejected;
});

test('bounded drain failure never signals a reaped process group',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const f=fixture(t),work=nativeAttemptProcess(request(),f.options),rejected=assert.rejects(work,/DRAIN_LIMIT/);await f.arrived;
 f.ready();f.output();f.exit();t.mock.timers.tick(1000);await rejected;assert.deepEqual(f.groups,[]);f.close();
});

test('an error from a live owned child waits for actual exit; failed spawn needs no PID',async t=>{
 await t.test('live child',async t=>{
  const f=fixture(t);let settled=false;const work=nativeAttemptProcess(request(),f.options),rejected=assert.rejects(work,/START_FAILED/);work.catch(()=>settled=true);await f.arrived;
  f.child.emit('error',Error('fixture live-child error'));await Promise.resolve();assert.equal(settled,false);assert.deepEqual(f.groups,[[-f.child.pid,'SIGKILL']]);
  f.exit(null,'SIGKILL');f.close(null);await rejected;
 });
 await t.test('failed spawn',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const f=fixture(t,{pid:undefined});f.child.pid=undefined;
  const work=nativeAttemptProcess(request(),f.options),rejected=assert.rejects(work,/START_FAILED/);await f.arrived;
  f.child.emit('error',Error('fixture spawn failure'));await rejected;f.exit(null);f.close(null);t.mock.timers.tick(60000);assert.deepEqual(f.groups,[]);
 });
});
