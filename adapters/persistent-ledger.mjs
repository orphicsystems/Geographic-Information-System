/** Single-owner persistent binding of native Ledger retention and admission.
 * Canonical records, rulings and ancestry are ONLY written by admitRecords.
 * No admission authority or source permission is supplied by this module.
 */
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {withLedgerDatabase} from './ledger-context.mjs';
import {ledgerAdapter} from './ledger.mjs';
import {parseTime} from '../services/query-api/query.mjs';
import {admitRecords,schema,readImmutableFile,publishImmutableFile} from '../local-results/ledger-runtime.mjs';
export const sha=bytes=>'sha256:'+createHash('sha256').update(bytes).digest('hex');
const ddl=`CREATE TABLE IF NOT EXISTS corpora(corpus_id text PRIMARY KEY,domain text NOT NULL,title text NOT NULL,description text NOT NULL,data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS releases(release_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),status text NOT NULL,known_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS records(record_id text PRIMARY KEY,corpus_id text NOT NULL REFERENCES corpora(corpus_id),subject_id text NOT NULL,predicate text NOT NULL,valid_from timestamptz NOT NULL,valid_to timestamptz,known_at timestamptz NOT NULL,source_time timestamptz NOT NULL,acquisition_time timestamptz NOT NULL,provenance text NOT NULL,subject_canonical_id text,conditions jsonb NOT NULL DEFAULT '[]',data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS admission_ruling(ruling_id text PRIMARY KEY,candidate_id text NOT NULL,record_id text NOT NULL,outcome text NOT NULL,authority text NOT NULL,ruled_at timestamptz NOT NULL,data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS record_ancestry(record_id text PRIMARY KEY,release_id text NOT NULL,candidate_id text NOT NULL,build_id text,ruled_at timestamptz NOT NULL,authority text NOT NULL);`;
async function lock(root){
 const path=join(root,'owner.lock');
 try{await mkdir(path);}catch(e){
  if(e.code!=='EEXIST')throw e;
  let owner;try{owner=JSON.parse(await readFile(join(path,'owner.json'),'utf8'));}catch{throw Error('LEDGER_LOCK_INCOMPLETE_REQUIRES_RECOVERY');}
  try{process.kill(owner.pid,0);throw Error('LEDGER_ALREADY_OPEN');}catch(e){if(e.code!=='ESRCH')throw e;}
  // Never race another recovering owner by automatically deleting its lock.
  // A dead/incomplete owner requires explicit offline recovery of this root.
  throw Error('LEDGER_OWNER_DIED_OFFLINE_RECOVERY_REQUIRED');
 }
 await writeFile(join(path,'owner.json'),JSON.stringify({pid:process.pid}));
 return ()=>rm(path,{recursive:true});
}
export async function openLedger(directory){
 const root=resolve(directory);await mkdir(root,{recursive:true,mode:0o700});const unlock=await lock(root);
 let client;
 try{
  client=new PGlite(join(root,'postgres'));await client.waitReady;await client.exec(ddl);
  const database=drizzle(client,{schema});
  const readRow=async id=>(await database.select().from(schema.records).where(eq(schema.records.recordId,id)))[0];
  const adapter=ledgerAdapter({admitRecords:input=>withLedgerDatabase(database,()=>admitRecords(input)),readRow,
   retainBytes:(d,b)=>publishImmutableFile(join(root,'artifacts'),[d.slice(7)],b,1048576),
   readBytes:d=>readImmutableFile(join(root,'artifacts'),[d.slice(7)],1048576)});
  let tail=Promise.resolve(),closed=false;
  const serial=fn=>{if(closed)return Promise.reject(Error('LEDGER_CLOSED'));const result=tail.then(fn);tail=result.catch(()=>{});return result;};
  return Object.freeze({
   root,
   read:id=>serial(()=>adapter.read(id)),
   list:()=>serial(async()=>{const rows=await database.select().from(schema.records).orderBy(schema.records.recordId).limit(10001);if(rows.length>10000)throw Error('LEDGER_LIST_LIMIT');return rows.map(r=>({id:r.recordId,kind:r.predicate,availableAt:r.data.candidate.knownAt,admittedAt:r.data.ruling.ruledAt}));}),
   admit:request=>serial(async()=>{
    const {authority,ruledAt,corpusId,releaseId,candidate,bytes}=request;
    if(typeof authority!=='string'||!authority.trim()||authority.startsWith('notationsos.')||authority.startsWith('wls.'))throw Error('EXPLICIT_EXTERNAL_AUTHORITY_REQUIRED');
    parseTime(ruledAt);if(parseTime(ruledAt)>Date.now()+1000)throw Error('FUTURE_ADMISSION_REFUSED');
    // Scope setup is not an assertion write or a release activation/certification.
    await database.insert(schema.corpora).values({corpusId,domain:'wls',title:'World Logistics Systems retained documents',description:'Native conditional admission; source truth is separately qualified.',data:{}}).onConflictDoNothing();
    await database.insert(schema.releases).values({releaseId,corpusId,status:'CURRENT',knownAt:ruledAt,data:{certification:{status:'CANDIDATE'}}}).onConflictDoNothing();
    return adapter.retainAndAdmit({...request,bytes:Buffer.from(bytes),candidate:structuredClone(candidate)});
   }),
   close:async()=>{if(closed)return;closed=true;await tail;await client.close();await unlock();}
  });
 }catch(error){await client?.close();await unlock();throw error;}
}

/** A document can be admitted as a documented publication, never as its physical truth.
 * The caller must name its publication/capture clocks, rights decision and author.
 */
export function documentRequest({id,kind,bytes,publishedAt,capturedAt,availableAt,ruledAt,authority,conditions,metadata,rightsDecision}){
 for(const at of [publishedAt,capturedAt,availableAt,ruledAt])parseTime(at);
 if(!Array.isArray(conditions)||!conditions.length||!metadata)throw Error('DOCUMENT_SCOPE_REQUIRED');
 const corpusId='wls:documents',releaseId='wls:release:'+sha(Buffer.from(ruledAt+authority)).slice(7);
 return {bytes:Buffer.from(bytes),authority,ruledAt,corpusId,releaseId,candidate:{candidateId:id+':candidate',buildId:null,recordId:id,
  subjectCanonicalId:'notation://wls/document/'+encodeURIComponent(id),assertion:{subjectId:id,predicate:kind,value:sha(bytes),basis:'Exact retained document bytes; no physical-truth promotion.',metadata},
  origin:'DOCUMENTED',evidenceClass:{claimStrength:'documented',productionClass:'retained-document',interest:'internal'},
  provenance:{artifactDigest:sha(bytes),capturedAt},provenanceClass:'BACKFILLED',sourceTime:publishedAt,validFrom:publishedAt,knownAt:availableAt,conditions,rightsDecision}};
}
