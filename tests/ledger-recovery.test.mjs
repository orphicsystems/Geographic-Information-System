import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
const adapter=new URL('../adapters/persistent-ledger.mjs',import.meta.url).href;
async function crashedRoot(){
 const root=await mkdtemp('/tmp/wls-ledger-crash-');
 const code=`import {openLedger,documentRequest} from ${JSON.stringify(adapter)};const ledger=await openLedger(process.argv[1]);const at='2026-10-19T01:00:00.000Z';await ledger.admit(documentRequest({id:'fixture:crash',kind:'wls:test',bytes:Buffer.from('retained before crash'),metadata:{},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority:'fixture:recovery-reviewer',rightsDecision:'PERMITTED',conditions:['Isolated crash fixture only.']}));console.log('ready');setInterval(()=>{},1000);`;
 const child=spawn(process.execPath,['--input-type=module','-e',code,root],{stdio:['ignore','pipe','pipe']});
 await new Promise((ok,no)=>{let output='';const timer=setTimeout(()=>{child.kill('SIGKILL');no(Error('fixture startup timeout'));},30000);child.stdout.on('data',b=>{output+=b;if(output.includes('ready')){clearTimeout(timer);ok();}});child.once('exit',code=>{clearTimeout(timer);no(Error('fixture exit '+code));});});
 const exited=new Promise(r=>child.once('exit',r));child.kill('SIGKILL');await exited;
 return root;
}
async function recover(root){
 for(let i=0;i<60;i++){try{return await openLedger(root,{recovery:{actor:'fixture:operator',reason:'Verify unexpected process death recovery'}});}catch(e){if(!/LEDGER_ALREADY_OPEN/.test(e.message)||i===59)throw e;await new Promise(r=>setTimeout(r,30));}}
}
test('actual process death releases OS exclusion; explicit recovery verifies native rows',{timeout:60000},async()=>{
 const root=await crashedRoot();let ledger;
 try{
  await assert.rejects(openLedger(root),/OFFLINE_RECOVERY|ALREADY_OPEN/);
  ledger=await recover(root);assert.equal((await ledger.read('fixture:crash')).bytes.toString(),'retained before crash');
  await assert.rejects(openLedger(root,{recovery:{actor:'fixture:operator',reason:'Cannot bypass a live owner'}}),/ALREADY_OPEN/);
  const files=await readdir(root+'/recovery-audit');assert.equal(files.length,1);
  const audit=JSON.parse(await readFile(root+'/recovery-audit/'+files[0]));assert.equal(audit.verifiedRecordCount,1);
  await ledger.close();ledger=await openLedger(root);assert.equal((await ledger.list()).length,1);
 }finally{await ledger?.close();await rm(root,{recursive:true,force:true});}
});
test('corrupted retained bytes refuse crash recovery and preserve the previous owner',{timeout:60000},async()=>{
 const root=await crashedRoot();
 try{
  const previous=await readFile(root+'/owner.lock/owner.json');
  await writeFile(root+'/artifacts/'+sha(Buffer.from('retained before crash')).slice(7),'corrupted');
  await assert.rejects(recover(root),/tampered|integrity|digest/i);
  assert.deepEqual(await readFile(root+'/owner.lock/owner.json'),previous);
  await assert.rejects(readFile(root+'/recovery-audit'),/ENOENT/);
 }finally{await rm(root,{recursive:true,force:true});}
});
