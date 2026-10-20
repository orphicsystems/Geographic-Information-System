/** Fixed real native byte fixture behind explicitly authored transport doubles. */
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {jsonWire} from '../../contracts/json-wire.ts';
import {parseStrict} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {authoredFrames} from './native_attempt_controller_fixture.mjs';
const ROOT=resolve(import.meta.dirname,'../..');
export async function createDiagnosticFixture(path,configuration){
 await new Promise((yes,no)=>{
  const child=childProcess.spawn(ROOT+'/.venv/bin/python',[ROOT+'/tests/support/native_diagnostic_fixture.py',path,'maximum'],{cwd:ROOT,stdio:['pipe','ignore','pipe']});
  let errors='';child.stderr.on('data',b=>errors+=b);child.on('error',no);child.on('close',c=>c===0?yes():no(Error(errors)));child.stdin.end(jsonWire({attempt:'one',configuration}));
 });
 const wire=await readFile(join(path,'reply.json')),value=parseStrict(wire.toString());
 const files=new Map();
 for(const b of [value.diagnostics.receipt,...Object.values(value.diagnostics.streams).flatMap(s=>s.parts)])files.set(b.artifact_id,await readFile(join(path,b.artifact_id+'.json')));
 return {wire,value,files};
}
export function diagnosticTransport(t,fixture,{automatic=false}={}){
 const original=childProcess.spawn,calls=[];let pid=900000;
 t.mock.method(process,'kill',()=>true);
 childProcess.spawn=(exe,args,options)=>{
  const diagnostic=args?.includes('wls.native_diagnostic_attempt_worker'),legacy=args?.includes('wls.native_async_attempt_worker');
  if(!diagnostic&&!legacy)return Reflect.apply(original,childProcess,[exe,args,options]);
  const child=new EventEmitter();Object.assign(child,{pid:pid++,exitCode:null,signalCode:null,stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()});
  const chunks=[];let entry;child.stdin.on('data',b=>chunks.push(Buffer.from(b)));
  const finish=code=>{child.exitCode=code;child.stdout.end();child.stderr.end();child.emit('exit',code,null);child.emit('close',code,null);};
  child.kill=s=>{entry.signals.push(s);return true;};
  child.stdin.on('finish',()=>{
   const request=parseStrict(Buffer.concat(chunks).toString());
   entry={request,args,signals:[],child,complete(){
    if(child.exitCode!==null)return;
    if(diagnostic){
     const bytes=request.action==='read-artifact'?fixture.files.get(request.artifactId):fixture.wire;
     if(!bytes){finish(1);return;}
     if(request.action==='read-artifact')child.stdout.emit('data',Buffer.concat([bytes,Buffer.from('\n')]));
     else child.stdout.emit('data',Buffer.from(jsonWire({schema:'wls.native-attempt-terminal.v1',reply:{sha256:sha(bytes),sizeBytes:bytes.length,bytesBase64:bytes.toString('base64')}})+'\n'));
    }else{
     const frames=authoredFrames(request);
     for(const v of [frames.accepted,frames.dispatch,frames.terminal])child.stdout.emit('data',Buffer.from(jsonWire(v)+'\n'));
    }
    finish(0);
   },fail(){if(child.exitCode===null)finish(1);}};
   calls.push(entry);child.stderr.emit('data',Buffer.from(diagnostic?'WLS_NATIVE_DIAGNOSTIC_ATTEMPT_READY\n':'WLS_NATIVE_ASYNC_ATTEMPT_READY\n'));
   if(automatic)setImmediate(()=>entry.complete());
  });return child;
 };
 syncBuiltinESMExports();t.after(()=>{childProcess.spawn=original;syncBuiltinESMExports();});
 return calls;
}
