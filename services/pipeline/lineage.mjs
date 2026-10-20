/** Bounded native-record lineage. This is a read projection, never a journal. */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {parseTime} from '../query-api/query.mjs';
import {retainDocument} from './runtime.mjs';
import {decisionsAsOf,readDecision} from './decisions.mjs';
import {policyEpoch,checkServing} from './access.mjs';
export const dimensions=['integrity','attribution','time','semantics','plausibility','corroboration','decision'];
export const refs=(v,max=128)=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.every(x=>typeof x==='string'&&x.length>0&&x.length<=256&&!x.includes('\0'))&&new Set(v).size===v.length;
export function dependencies(item){
 const m=item.row.data.candidate.assertion.metadata??{},out=[...(m.inputRefs??[])];
 if(m.accessBinding)out.push(m.accessBinding.qualificationRef);
 if(item.row.predicate==='wls:normalized-source-rows')out.push(m.rawRecordRef,m.qualificationRecordRef);
 if(item.row.predicate==='wls:rights-qualification'){
  const q=parseStrict(item.bytes.toString('utf8'));for(const g of Object.values(q.gates??{}))if(g.reviewedTermsRef)out.push(g.reviewedTermsRef);
 }
 if(out.length&&!refs([...new Set(out)]))throw Error('LINEAGE_DEPENDENCY_CONTRACT');
 return [...new Set(out)].sort();
}
export async function recordClosure(ledger,targetRefs,cutoff){
 if(!refs(targetRefs))throw Error('LINEAGE_TARGET_REFS');
 const boundary=parseTime(cutoff),records=new Map(),visiting=new Set(),edges=[];
 async function visit(id){
  if(visiting.has(id))throw Error('LINEAGE_DEPENDENCY_CYCLE');if(records.has(id))return;
  if(records.size+visiting.size>=128)throw Error('LINEAGE_RECORD_LIMIT');visiting.add(id);
  const item=await ledger.read(id),c=item.row.data.candidate;
  if(Math.max(parseTime(c.knownAt),parseTime(item.row.data.ruling.ruledAt))>boundary)throw Error('LINEAGE_AFTER_CUTOFF');
  const inputs=dependencies(item);for(const ref of inputs){await visit(ref);edges.push({from:id,to:ref,role:'document-input'});}
  records.set(id,{...item,inputs});visiting.delete(id);
 }
 for(const id of targetRefs)await visit(id);
 return {records,edges:edges.sort((a,b)=>(a.from+'\0'+a.to).localeCompare(b.from+'\0'+b.to))};
}
export async function closureGuard(ledger,closure,product,cutoff){
 const epoch=await policyEpoch(ledger),rows=[];
 for(const r of closure.records.values())if(r.row.predicate==='wls:normalized-source-rows'){
  const m=r.row.data.candidate.assertion.metadata;if(!m?.qualificationRecordRef||!m.sourceId||!closure.records.has(m.rawRecordRef)||!closure.records.has(m.qualificationRecordRef))throw Error('LINEAGE_SOURCE_BINDING');
  const raw=closure.records.get(m.rawRecordRef),capture=raw.row.data.candidate.assertion.metadata?.capture,document=parseStrict(r.bytes.toString('utf8'));
  if(raw.row.predicate!=='wls:collector-document'||capture?.sourceId!==m.sourceId||capture.artifactDigest!==sha(raw.bytes)||document.schema!=='wls.normalized-candidates.v1'||!Array.isArray(document.rows)||document.rows.some(row=>row.product!==product||row.sourceId!==m.sourceId))throw Error('LINEAGE_SOURCE_BINDING');
  rows.push({qualificationRef:m.qualificationRecordRef,sourceId:m.sourceId,...(m.purpose===undefined?{}:{requiredPurposes:[m.purpose]})});
 }
 for(const r of closure.records.values()){const m=r.row.data.candidate.assertion.metadata,b=m?.accessBinding;
  const industrial=['wls:industrial-evidence','wls:industrial-source-profile'].includes(r.row.predicate),scientific=['wls:scientific-input','wls:scientific-artifact','wls:source-attachment'].includes(r.row.predicate),scene=['wls:scene-input','wls:scene-source-profile'].includes(r.row.predicate);
  if((industrial||scientific||scene)&&!b)throw Error('LINEAGE_ACCESS_BINDING');
  if(b){if(Object.keys(b).sort().join(',')!=='qualificationRef,sourceId'||!closure.records.has(b.qualificationRef))throw Error('LINEAGE_ACCESS_BINDING');
  if(industrial||scientific||scene){const q=closure.records.get(b.qualificationRef);if(q.row.predicate!=='wls:rights-qualification'||!Array.isArray(parseStrict(q.bytes.toString('utf8')).recordRefs)||!parseStrict(q.bytes.toString('utf8')).recordRefs.includes(r.row.recordId))throw Error('LINEAGE_QUALIFICATION_SCOPE');}
  if(scientific&&(typeof m.purpose!=='string'||!m.purpose||m.purpose.length>256))throw Error('LINEAGE_SCIENTIFIC_PURPOSE');
  rows.push({qualificationRef:b.qualificationRef,sourceId:b.sourceId,...(industrial||scientific||scene?{requiredActions:['access'],requiredPurposes:industrial?['industrial-representation-inspection']:scene?['scene-metadata-inspection']:[m.purpose]}:{})});}}
 const guard={epoch,rows,product};await checkServing(ledger,epoch,rows,product);return guard;
}
export async function assertGuard(ledger,g){return checkServing(ledger,g.epoch,g.rows,g.product);}
export function describeLineage(closure,targetRefs,cutoff){
 return {schema:'wls.record-lineage.v1',targetRefs,cutoff,records:[...closure.records].map(([id,r])=>({id,kind:r.row.predicate,digest:r.row.data.candidate.provenance.artifactDigest,availableAt:r.row.data.candidate.knownAt,admittedAt:r.row.data.ruling.ruledAt})),edges:closure.edges,
  limitations:['Document dependency is not independent corroboration. Admission and hashes do not establish physical truth.']};
}
export async function retainVerification(ledger,{targetRefs,cutoff,product,assessments=[],groupingDecisionRefs=[],authority,conditions,at=new Date().toISOString()}){
 if(!['materials','corridor','procurement'].includes(product)||parseTime(cutoff)>parseTime(at)||!Array.isArray(assessments)||assessments.length>5||!Array.isArray(groupingDecisionRefs)||groupingDecisionRefs.length>32||new Set(groupingDecisionRefs).size!==groupingDecisionRefs.length)throw Error('VERIFICATION_CONTRACT');
 const closure=await recordClosure(ledger,[...new Set([...targetRefs,...groupingDecisionRefs,...assessments.flatMap(a=>a.evidenceRefs??[])])],cutoff),guard=await closureGuard(ledger,closure,product,cutoff);
 const seen=new Set();
 for(const a of assessments){
  if(!a||Object.keys(a).sort().join(',')!=='dimension,evidenceRefs,outcome,reason,verifierId'||!dimensions.includes(a.dimension)||['integrity','time'].includes(a.dimension)||seen.has(a.dimension)||!['pass','fail','unknown'].includes(a.outcome)||typeof a.reason!=='string'||!a.reason.trim()||a.reason.length>4096||!refs(a.evidenceRefs,32)||typeof a.verifierId!=='string'||!a.verifierId.trim()||a.verifierId.length>256||a.verifierId!==authority)throw Error('SCOPED_ASSESSMENT_CONTRACT');seen.add(a.dimension);
 }
 const sourceIds=[...closure.records].filter(([,r])=>r.row.predicate==='wls:collector-document').map(([id])=>id).sort(),groups=new Map(),membership=new Map();
 for(const id of groupingDecisionRefs){
  const r=closure.records.get(id),d=readDecision(r);
  if(r.row.predicate!=='wls:review-decision'||d.kind!=='source-dependency'||d.status!=='accepted'||parseTime(d.effectiveFrom)>parseTime(at)||(d.effectiveTo!==null&&parseTime(d.effectiveTo)<=parseTime(at)))throw Error('SOURCE_GROUPING_DECISION_REQUIRED');
  const current=await decisionsAsOf(ledger,{kind:'source-dependency',scopeKey:d.scopeKey,cutoff,effectiveAt:at});
  if(current.status!=='accepted'||!current.decisionRefs.includes(id))throw Error('SOURCE_GROUP_NOT_CURRENT_HEAD');
  // Rival declared groups are not silently resolved by insertion order.
  for(const ref of d.value.artifactRefs){
   if(!sourceIds.includes(ref))throw Error('SOURCE_GROUP_OUTSIDE_LINEAGE');
   if(membership.has(ref)&&membership.get(ref)!==d.value.upstreamId)throw Error('SOURCE_GROUP_CONFLICT');membership.set(ref,d.value.upstreamId);
   const entries=groups.get(d.value.upstreamId)??new Set();entries.add(ref);groups.set(d.value.upstreamId,entries);
  }
 }
 const unknownSourceRefs=sourceIds.filter(id=>!membership.has(id));
 const findings=dimensions.map(d=>{
  const a=assessments.find(a=>a.dimension===d);
  return {dimension:d,outcome:['integrity','time'].includes(d)?'pass':a?.outcome??'unknown',verifierId:a?.verifierId??'wls:retained-byte-checker.v1',
   basis:d==='integrity'?'Native readback verifies every retained artifact digest.':d==='time'?'All document availability and admission clocks satisfy this explicit cutoff; no trusted timestamp claim.':a?.reason??'No scoped check has been performed.',evidenceRefs:a?.evidenceRefs??targetRefs};
 });
 const document={schema:'wls.retained-verification.v1',targetRefs,cutoff,product,authoredAt:at,authority,findings,
  sourceIndependence:{groupingDecisionRefs,declaredUnderlyingSourceCount:groups.size,groups:[...groups].map(([upstreamId,s])=>({upstreamId,artifactRefs:[...s].sort()})),unknownSourceRefs,independentCorroboration:'not-established'},
  lineage:describeLineage(closure,targetRefs,cutoff),physicalTruthAttested:false};
 const id='wls:verification:'+digest(document).slice(7);await assertGuard(ledger,guard);
 return retainDocument(ledger,{id,kind:'wls:retained-verification',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:[...new Set([...targetRefs,...groupingDecisionRefs,...assessments.flatMap(a=>a.evidenceRefs)])],product,cutoff},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision:'PERMITTED'});
}
