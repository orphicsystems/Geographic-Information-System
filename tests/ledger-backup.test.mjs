import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {openLedger,sha} from '../adapters/persistent-ledger.mjs';
import {productChartFixture} from '../tools/product_chart_fixture.mjs';
const root=resolve(import.meta.dirname,'..');
const command=async(...args)=>JSON.parse((await promisify(execFile)(root+'/.venv/bin/python',
 [root+'/tools/ledger_snapshot.py',...args],{cwd:root,timeout:60000,maxBuffer:1048576})).stdout);
const absent=async path=>assert.rejects(stat(path),{code:'ENOENT'});

test('cold restore preserves native evidence, current revocation and private access without replacing a destination',{timeout:120000},async()=>{
 const temp=await mkdtemp('/tmp/wls-cold-backup-'),source=temp+'/source',archive=temp+'/archive',destination=temp+'/restored';
 let ledger=await openLedger(source),restored;
 try{
  const f=await productChartFixture(ledger);
  await assert.rejects(command('backup',source,archive),/snapshot-live-owner/);await absent(archive);
  const {inputCutoff,...scope}=f.scope('procurement');
  const before=await f.reader.analysisContext(scope);
  await f.revoke('materials');const originalRows=await ledger.list();
  await mkdir(source+'/ui-state',{mode:0o700});
  await writeFile(source+'/ui-state/native-capability.json','synthetic-session-secret');
  await ledger.close();ledger=null;
  await symlink('/etc/passwd',source+'/untrusted-link');
  await assert.rejects(command('backup',source,archive),/snapshot-special-file/);await absent(archive);
  await rm(source+'/untrusted-link');
  const receipt=await command('backup',source,archive);
  assert.match(receipt.manifestDigest,/^sha256:[a-f0-9]{64}$/);
  const manifestRaw=await readFile(archive+'/manifest.json'),manifest=JSON.parse(manifestRaw);
  assert(!manifest.files.some(f=>f.path==='ui-state/native-capability.json'));
  await assert.rejects(command('restore',archive,destination,'--manifest-digest','sha256:'+'0'.repeat(64)),/manifest-digest/);await absent(destination);
  const artifact=manifest.files.find(f=>f.path.startsWith('artifacts/'));
  const path=archive+'/data/'+artifact.path,original=await readFile(path);
  await writeFile(path,'corruption');
  await assert.rejects(command('restore',archive,destination,'--manifest-digest',receipt.manifestDigest),/inventory-mismatch/);await absent(destination);
  // Even a rehashed damaged backup must pass native canonical readback.
  artifact.size=10;artifact.digest=sha(Buffer.from('corruption'));
  const forged=Buffer.from(JSON.stringify(manifest));await writeFile(archive+'/manifest.json',forged);
  await assert.rejects(command('restore',archive,destination,'--manifest-digest',sha(forged)),/CalledProcessError/);await absent(destination);
  await writeFile(path,original);await writeFile(archive+'/manifest.json',manifestRaw);
  const result=await command('restore',archive,destination,'--manifest-digest',receipt.manifestDigest);
  assert.equal(result.verification.recordCount,originalRows.length);
  console.log(JSON.stringify({scope:'synthetic local cold recovery only',backupSeconds:receipt.elapsedSeconds,restoreSeconds:result.elapsedSeconds,files:receipt.files,bytes:receipt.bytes,verifiedRecords:result.verification.recordCount}));
  assert.equal(result.verification.canonicalAdmissionsCreated,0);
  assert.equal((await stat(destination)).mode&0o777,0o700);
  await absent(destination+'/ui-state/native-capability.json');
  restored=await openLedger(destination);assert.deepEqual(await restored.list(),originalRows);
  const reader=f.makeReader(restored);
  assert.deepEqual(await reader.analysisContext(scope),before);
  const {inputCutoff:_,...denied}=f.scope('materials');
  await assert.rejects(reader.analysisContext(denied),/access|revok|rights|policy/i);
  await assert.rejects(command('restore',archive,destination,'--manifest-digest',receipt.manifestDigest),/new-destination/);
  assert.deepEqual(await restored.list(),originalRows);
 }finally{await ledger?.close();await restored?.close();await rm(temp,{recursive:true,force:true});}
});
