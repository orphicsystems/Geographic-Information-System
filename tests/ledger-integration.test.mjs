import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import {ledgerAdapter} from '../adapters/ledger.mjs';
import {admitRecords,schema,readImmutableFile,publishImmutableFile} from '../local-results/ledger-native.mjs';
const T='2026-10-18T10:00:00Z';
const ddl=`CREATE TABLE corpora(corpus_id text PRIMARY KEY,domain text NOT NULL,title text NOT NULL,description text NOT NULL,data jsonb NOT NULL);
CREATE TABLE releases(release_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),status text NOT NULL,known_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE records(record_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),subject_id text NOT NULL,predicate text NOT NULL,valid_from timestamptz NOT NULL,valid_to timestamptz,known_at timestamptz NOT NULL,source_time timestamptz NOT NULL,acquisition_time timestamptz NOT NULL,provenance text NOT NULL,subject_canonical_id text,conditions jsonb NOT NULL DEFAULT '[]',data jsonb NOT NULL);
CREATE TABLE admission_ruling(ruling_id text PRIMARY KEY,candidate_id text NOT NULL,record_id text NOT NULL,outcome text NOT NULL,authority text NOT NULL,ruled_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE record_ancestry(record_id text PRIMARY KEY,release_id text NOT NULL,candidate_id text NOT NULL,build_id text,ruled_at timestamptz NOT NULL,authority text NOT NULL);`;

test('actual Ledger transaction, immutable retention, duplicate retry, conflict rollback and readback corruption',async()=>{
 const root=mkdtempSync(join(tmpdir(),'wls-ledger-'));const client=new PGlite();await client.waitReady;
 const db=drizzle(client,{schema});globalThis.__wlsQualificationLedgerDb=db;
 try{
  await client.exec(ddl);
  await db.insert(schema.corpora).values({corpusId:'fixture:corpus',domain:'logistics',title:'Synthetic integration',description:'Author-owned test data',data:{}});
  await db.insert(schema.releases).values({releaseId:'fixture:release',corpusId:'fixture:corpus',status:'CURRENT',knownAt:T,data:{certification:{status:'CANDIDATE'}}});
  const bytes=Buffer.from('Author-owned synthetic source evidence');const digest='sha256:'+createHash('sha256').update(bytes).digest('hex');
  const candidate={candidateId:'fixture:candidate',buildId:'fixture:build',recordId:'fixture:record',subjectCanonicalId:'notation://fixture/subject',
   assertion:{subjectId:'fixture:subject',predicate:'reported-text',value:bytes.toString()},origin:'MEASURED',
   evidenceClass:{claimStrength:'reported',productionClass:'test-fixture',interest:'internal'},
   provenance:{artifactDigest:digest,capturedAt:T},provenanceClass:'BACKFILLED',sourceTime:T,validFrom:T,knownAt:T,conditions:['Synthetic test only.'],rightsDecision:'PERMITTED'};
  const readRow=async id=>(await db.select().from(schema.records).where(eq(schema.records.recordId,id)))[0];
  const adapter=ledgerAdapter({admitRecords,readRow,
   retainBytes:async(d,b)=>publishImmutableFile(root,[d.slice(7)],b,1048576),
   readBytes:async d=>readImmutableFile(root,[d.slice(7)],1048576)});
  const req={bytes,candidate,corpusId:'fixture:corpus',releaseId:'fixture:release',authority:'fixture:human-reviewer',ruledAt:T};
  const first=await adapter.retainAndAdmit(req);assert.deepEqual(first.nativeResult.inserted,['fixture:record']);
  const second=await adapter.retainAndAdmit(req);assert.deepEqual(second.nativeResult.existing,['fixture:record']);
  assert.equal((await adapter.read('fixture:record')).bytes.toString(),bytes.toString());
  await assert.rejects(adapter.retainAndAdmit({...req,candidate:{...candidate,assertion:{...candidate.assertion,value:'changed'}}}),/CONFLICT/);
  assert.equal((await readRow('fixture:record')).data.candidate.assertion.value,bytes.toString());
  const rejected=await adapter.retainAndAdmit({...req,candidate:{...candidate,recordId:'fixture:refused',candidateId:'fixture:refused-candidate',rightsDecision:'UNDECIDED'}});
  assert.equal(rejected.nativeResult.refused.length,1);assert.equal(await readRow('fixture:refused'),undefined);
  writeFileSync(join(root,digest.slice(7)),'tampered');
  await assert.rejects(adapter.read('fixture:record'),/tampered/);
 }finally{delete globalThis.__wlsQualificationLedgerDb;await client.close();rmSync(root,{recursive:true,force:true});}
});
