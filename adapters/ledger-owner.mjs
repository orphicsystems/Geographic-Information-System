/** Single-owner process guard. No canonical evidence is written here.
 * Linux exclusion is flock. Windows exclusion is msvcrt.locking in a holder
 * that exits when stdin closes. Neither path is a release qualification.
 * owner.json is diagnostic/recovery metadata.
 */
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,rm,rename} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
const holderCode="process.stdout.write('locked\\n');process.stdin.resume();";
const winLock="import msvcrt,sys\nf=open(sys.argv[1],'a+b')\ntry:\n msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)\nexcept OSError:\n sys.exit(73)\nsys.stdout.buffer.write(b'locked\\n');sys.stdout.flush();sys.stdin.buffer.read()";
const alive=pid=>{if(!Number.isSafeInteger(pid)||pid<1)throw Error('LEDGER_LOCK_INVALID_PID');try{process.kill(pid,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}};
export async function acquireOwner(root,{recovery=null}={}){
 if(process.platform!=='linux'&&process.platform!=='win32')throw Error('LEDGER_OWNER_PLATFORM_UNQUALIFIED');
 const lockPath=join(root,'ownership.flock');
 const holder=process.platform==='linux'
  ?spawn('/usr/bin/flock',['--exclusive','--nonblock','--no-fork','--conflict-exit-code','73',lockPath,process.execPath,'-e',holderCode],{stdio:['pipe','pipe','ignore']})
  :spawn(resolve(import.meta.dirname,'../.venv/bin/python'),['-c',winLock,lockPath],{stdio:['pipe','pipe','ignore']});
 let ready=false;
 try{
  await new Promise((ok,no)=>{
   const timer=setTimeout(()=>{holder.kill('SIGKILL');no(Error('LEDGER_OWNER_START_TIMEOUT'));},3000);
   holder.once('error',()=>{clearTimeout(timer);no(Error('LEDGER_OS_LOCK_UNAVAILABLE'));});
   holder.once('exit',code=>{clearTimeout(timer);if(!ready)no(Error(code===73?'LEDGER_ALREADY_OPEN':'LEDGER_OS_LOCK_FAILED'));});
   holder.stdout.once('data',bytes=>{clearTimeout(timer);if(bytes.toString()!=='locked\n'){no(Error('LEDGER_OS_LOCK_PROTOCOL'));return;}ready=true;ok();});
  });
  const path=join(root,'owner.lock');let previous=null;
  try{previous=await readFile(join(path,'owner.json'));if(previous.length>4096)throw Error('LEDGER_LOCK_INVALID');}
  catch(e){if(e.code!=='ENOENT')throw e;
   // An incomplete legacy lock cannot be proven safe by the new protocol.
   try{await readFile(path);throw Error('LEDGER_LOCK_INVALID');}catch(check){if(check.code!=='ENOENT')throw Error('LEDGER_LOCK_INCOMPLETE_REQUIRES_RECOVERY');}
  }
  if(previous){
   let owner;try{owner=JSON.parse(previous);}catch{throw Error('LEDGER_LOCK_INVALID');}
   if(alive(owner.pid))throw Error('LEDGER_ALREADY_OPEN');
   if(!recovery)throw Error('LEDGER_OWNER_DIED_OFFLINE_RECOVERY_REQUIRED');
   if(Object.keys(recovery).sort().join(',')!=='actor,reason'||!['actor','reason'].every(k=>typeof recovery[k]==='string'&&recovery[k].trim()&&recovery[k].length<=512))throw Error('LEDGER_EXPLICIT_RECOVERY_REQUIRED');
  }else if(recovery)throw Error('LEDGER_NO_RECOVERY_REQUIRED');
  const instance=randomUUID();let installed=false,released=false;
  const release=async()=>{
   if(released)return;released=true;
   if(installed){const current=JSON.parse(await readFile(join(path,'owner.json'),'utf8'));if(current.instance!==instance)throw Error('LEDGER_OWNER_CHANGED');await rm(path,{recursive:true});}
   const ended=new Promise(r=>holder.once('exit',r));holder.stdin.end();if(holder.exitCode===null)await ended;
  };
  return {previous,assertHeld(){if(holder.exitCode!==null||holder.killed)throw Error('LEDGER_OWNER_LOST');},async commitRecovery(verifiedRecordCount){
   if(installed)throw Error('LEDGER_OWNER_ALREADY_INSTALLED');
   if(previous){
    const audit=join(root,'recovery-audit');await mkdir(audit,{recursive:true,mode:0o700});
    await writeFile(join(audit,instance+'.json'),JSON.stringify({schema:'wls.ledger-recovery.v1',instance,actor:recovery.actor,reason:recovery.reason,verifiedRecordCount,previousOwnerDigest:'sha256:'+createHash('sha256').update(previous).digest('hex'),recoveredAt:new Date().toISOString(),scope:'process ownership and native readback; no source truth or canonical rewrite'}),{flag:'wx',mode:0o600});
   }
   await mkdir(path,{recursive:true,mode:0o700});
   const temp=join(path,instance+'.tmp');await writeFile(temp,JSON.stringify({schema:'wls.ledger-owner.v2',pid:process.pid,instance}),{flag:'wx',mode:0o600});await rename(temp,join(path,'owner.json'));installed=true;
  },release};
 }catch(error){holder.stdin.end();if(holder.exitCode===null)await new Promise(r=>holder.once('exit',r));throw error;}
}
