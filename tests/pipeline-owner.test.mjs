/** Transport lifecycle only: no worker is spawned and no OS signal is sent. */
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {EventEmitter,getEventListeners} from 'node:events';
import {syncBuiltinESMExports} from 'node:module';
import {PassThrough} from 'node:stream';
import {pipelineCall} from '../services/pipeline/runtime.mjs';

function fixture(t){
 t.mock.timers.enable({apis:['setTimeout']});
 const signals=[],spawns=[],child=new EventEmitter();
 child.pid=999999937;
 child.exitCode=null;
 child.signalCode=null;
 child.stdin=new PassThrough();
 child.stdout=new PassThrough();
 child.stderr=new PassThrough();
 child.kill=signal=>{signals.push({target:'child',signal});return true;};
 // Install the signal stub before exposing the fake child to pipelineCall.
 // Even a regression in its group guard must never signal a real process.
 const kill=t.mock.method(process,'kill',(pid,signal)=>{
  signals.push({target:'group',pid,signal});return true;
 });
 const spawn=t.mock.method(childProcess,'spawn',(...args)=>{spawns.push(args);return child;});
 syncBuiltinESMExports();
 t.after(()=>{
  t.mock.timers.reset();
  child.removeAllListeners();
  for(const stream of [child.stdin,child.stdout,child.stderr]){
   stream.removeAllListeners();stream.destroy();
  }
  spawn.mock.restore();
  kill.mock.restore();
  syncBuiltinESMExports();
 });
 return {
  child,signals,spawns,
  start(request={action:'normalize'},options={}){
   const pending=pipelineCall(request,{timeoutMs:100,...options});
   // Observe rejection immediately so synthetic close events cannot produce an
   // unhandled rejection before the test checks the final transport outcome.
   return pending.then(value=>({value}),error=>({error}));
  },
  data(channel,bytes){child[channel].emit('data',Buffer.from(bytes));},
  exit(code=0,signal=null){
   child.exitCode=code;child.signalCode=signal;child.emit('exit',code,signal);
  },
  close(code=child.exitCode,signal=child.signalCode){child.emit('close',code,signal);}
 };
}

test('pipeline exit ends timeout and abort ownership before buffered output closes',async t=>{
 const f=fixture(t),controller=new AbortController();
 const pending=f.start({action:'normalize'},{signal:controller.signal});
 assert.equal(f.spawns.length,1);
 assert.deepEqual(f.spawns[0][1],['-m','wls.pipeline_worker','--owner-pid',String(process.pid)]);
 assert.equal(getEventListeners(controller.signal,'abort').length,1);
 f.exit();
 assert.equal(getEventListeners(controller.signal,'abort').length,0,'Exit releases the abort listener before stdio closes');
 controller.abort();
 t.mock.timers.tick(60000);
 f.data('stdout','{"fixture":"completed-before-close"}');
 f.close();
 const outcome=await pending;
 assert.equal(outcome.error,undefined);
 assert.equal(outcome.value.fixture,'completed-before-close');
 assert.deepEqual(f.signals,[],'Late abort/timeout must not signal a reaped numeric process group');
});

test('cooperative cancellation grace ends at exit while its sealed response drains',async t=>{
 const f=fixture(t),controller=new AbortController();
 const pending=f.start({action:'analyze'},{signal:controller.signal});
 f.data('stderr','WLS_PIPELINE_READY\n');
 controller.abort();
 assert.deepEqual(f.signals,[{target:'child',signal:'SIGTERM'}]);
 f.exit();
 t.mock.timers.tick(60000);
 f.data('stdout','{"execution":{"status":"refused"},"result":null}');
 f.close();
 const outcome=await pending;
 assert.equal(outcome.error,undefined);
 assert.equal(outcome.value.execution.status,'refused');
 assert.deepEqual(f.signals,[{target:'child',signal:'SIGTERM'}],'The three-second grace must not kill a group after exit');
});

test('a buffered readiness handshake cannot deliver a queued stop after exit',async t=>{
 const f=fixture(t),controller=new AbortController();
 const pending=f.start({action:'analyze'},{signal:controller.signal});
 controller.abort();
 assert.deepEqual(f.signals,[],'Cooperative stop awaits readiness while the process is live');
 f.exit();
 f.data('stderr','WLS_PIPELINE_READY\n');
 t.mock.timers.tick(60000);
 f.data('stdout','{"execution":{"status":"refused"},"result":null}');
 f.close();
 const outcome=await pending;
 assert.equal(outcome.error,undefined);
 assert.equal(outcome.value.execution.status,'refused');
 assert.deepEqual(f.signals,[],'Neither the late handshake nor the expired grace owns an exited child');
});

for(const [channel,size,reason] of [
 ['stdout',1048577,'PIPELINE_OUTPUT_LIMIT'],
 ['stderr',65537,'PIPELINE_DIAGNOSTIC_LIMIT']
]){
 test('late oversized '+channel+' still refuses delivery without signaling after exit',async t=>{
  const f=fixture(t),pending=f.start();
  f.exit();
  f.data(channel,Buffer.alloc(size,120));
  f.close();
  const outcome=await pending;
  assert.equal(outcome.error?.message,reason,'Buffered size violations remain failures even after process exit');
  assert.deepEqual(f.signals,[]);
 });
}

for(const [field,value,code] of [['exitCode',0,0],['signalCode','SIGKILL',null]]){
 test('known '+field+' prevents group signaling before the exit event is dispatched',async t=>{
  const f=fixture(t),pending=f.start();
  // Node may already expose the terminal status while JS event delivery is
  // pending. Checking only a local exit-event flag is insufficient.
  f.child[field]=value;
  f.data('stdout',Buffer.alloc(1048577,120));
  f.close(code,field==='signalCode'?value:null);
  const outcome=await pending;
  assert.equal(outcome.error?.message,'PIPELINE_OUTPUT_LIMIT');
  assert.deepEqual(f.signals,[]);
 });
}
