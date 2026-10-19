/** CPU qualification binding of actual native Ledger modules to an isolated PGlite database.
 * Admissions concern author-owned fixture declaration bytes, never physical observations.
 */
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {ledgerAdapter} from '../adapters/ledger.mjs';
import {observationCapture} from '../adapters/observations.mjs';
import {admitRecords,schema,readImmutableFile,publishImmutableFile} from '../local-results/ledger-native.mjs';
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const ddl=`CREATE TABLE corpora(corpus_id text PRIMARY KEY,domain text NOT NULL,title text NOT NULL,description text NOT NULL,data jsonb NOT NULL);
CREATE TABLE releases(release_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),status text NOT NULL,known_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE records(record_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),subject_id text NOT NULL,predicate text NOT NULL,valid_from timestamptz NOT NULL,valid_to timestamptz,known_at timestamptz NOT NULL,source_time timestamptz NOT NULL,acquisition_time timestamptz NOT NULL,provenance text NOT NULL,subject_canonical_id text,conditions jsonb NOT NULL DEFAULT '[]',data jsonb NOT NULL);
CREATE TABLE admission_ruling(ruling_id text PRIMARY KEY,candidate_id text NOT NULL,record_id text NOT NULL,outcome text NOT NULL,authority text NOT NULL,ruled_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE record_ancestry(record_id text PRIMARY KEY,release_id text NOT NULL,candidate_id text NOT NULL,build_id text,ruled_at timestamptz NOT NULL,authority text NOT NULL);`;
export async function withFixtureLedger(fn){
 const root=mkdtempSync(join(tmpdir(),'wls-followup-ledger-'));const client=new PGlite();await client.waitReady;
 const db=drizzle(client,{schema});globalThis.__wlsQualificationLedgerDb=db;
 try{
  await client.exec(ddl);
  await db.insert(schema.corpora).values({corpusId:'fixture:followup',domain:'qualification',title:'Authored fixture declarations',description:'No real observations or external source qualification',data:{}});
  await db.insert(schema.releases).values({releaseId:'fixture:followup-release',corpusId:'fixture:followup',status:'CURRENT',knownAt:new Date().toISOString(),data:{certification:{status:'CANDIDATE'}}});
  const adapter=ledgerAdapter({admitRecords,readRow:async id=>(await db.select().from(schema.records).where(eq(schema.records.recordId,id)))[0],
   retainBytes:async(d,b)=>publishImmutableFile(root,[d.slice(7)],b,1048576),readBytes:async d=>readImmutableFile(root,[d.slice(7)],1048576)});
  const request=(id,value,availableAt='2026-10-18T09:10:00Z',originalBytes)=>{
   const bytes=originalBytes??Buffer.from(JSON.stringify(value));
   const candidate={candidateId:id+':candidate',buildId:'fixture:followup-build',recordId:id,subjectCanonicalId:'notation://wls/qualification/'+encodeURIComponent(id),
    assertion:{subjectId:id,predicate:'authored-fixture-declaration',value:'Authored declaration bytes '+sha(bytes),availableAt,transformLineage:[]},origin:'DOCUMENTED',
    evidenceClass:{claimStrength:'reported',productionClass:'test-fixture',interest:'internal'},provenance:{artifactDigest:sha(bytes),capturedAt:availableAt},
    provenanceClass:'BACKFILLED',sourceTime:availableAt,validFrom:availableAt,knownAt:availableAt,
    conditions:['Synthetic declaration and simulated times only; no physical observation, source authenticity, laboratory or supplier claim.'],rightsDecision:'PERMITTED'};
   return {bytes,candidate,corpusId:'fixture:followup',releaseId:'fixture:followup-release',authority:'fixture:qualification-reviewer',ruledAt:availableAt};
  };
  return await fn({adapter,request,capture:observationCapture(adapter),db,client});
 }finally{delete globalThis.__wlsQualificationLedgerDb;await client.close();rmSync(root,{recursive:true,force:true});}
}
export async function snapshot(declarations){
 return withFixtureLedger(async({adapter,request,capture})=>{
  const entries={},admissions=[];
  for(const [id,value] of Object.entries(declarations.artifacts)){
   const original=declarations.artifactBytesHex?.[id];
   if(!original)throw Error('Native artifact bytes required; JSON reserialization changes native digests');
   const receipt=await adapter.retainAndAdmit(request(id,value,declarations.availableAt,Buffer.from(original,'hex')));
   if(!receipt.nativeResult.inserted.includes(id))throw Error('Fixture declaration admission refused: '+id);
   const retained=await adapter.read(id);entries[id]={row:retained.row,bytesHex:retained.bytes.toString('hex')};
   admissions.push({id,artifactDigest:receipt.artifactDigest,nativeResult:receipt.nativeResult});
  }
  const id='fixture:followup:observation-conflict-check',r=request(id,{raw:1,quality:{acquisition:'received'}});
  const first=await capture.capture(r,{transmissionId:'delivery-1',receivedAt:declarations.availableAt});
  const retry=await capture.capture(r,{transmissionId:'delivery-2',receivedAt:'2026-10-18T10:00:00Z'});
  const conflict=await capture.capture(request(id,{raw:2,quality:{acquisition:'received'}}),{transmissionId:'delivery-3',receivedAt:'2026-10-18T10:00:00Z'});
  const original=await adapter.read(id),conflictRead=await adapter.read(conflict.conflictId);
  return {schema:'wls.ledger-fixture-snapshot.v1',mode:'isolated-test-database',canonicalProductionAdmission:false,
   scope:'Actual native Ledger admission/immutable retention/readback of authored fixture documents; no independent WORM, source authentication or physical truth',
   entries,admissions,observationConflict:{first,retry,conflict,originalBytesHex:original.bytes.toString('hex'),conflictBytesHex:conflictRead.bytes.toString('hex')}};
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const p=spawnSync('.venv/bin/python',['tools/followup_fixtures.py'],{encoding:'utf8',maxBuffer:4*1024*1024});
 if(p.status!==0)throw Error(p.stderr);
 const declarations=JSON.parse(p.stdout),retained=await snapshot(declarations);
 mkdirSync('fixtures/followup',{recursive:true});
 writeFileSync('fixtures/followup/declarations.json',JSON.stringify(declarations,null,2)+'\n');
 writeFileSync('fixtures/followup/ledger-snapshot.json',JSON.stringify(retained,null,2)+'\n');
 console.log('Retained actual Ledger qualification snapshot: '+retained.admissions.length+' fixture documents; conflict retained separately.');
}
