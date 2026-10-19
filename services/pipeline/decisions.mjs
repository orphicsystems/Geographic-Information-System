/** Versioned, explicitly authored review documents under native Ledger authority.
 * A decision is testimony by its named reviewer; no provider-order/name heuristic
 * or numerical output can silently become an identity or relationship ruling.
 */
import {parseStrict,digest} from '../../contracts/codec.ts';
import {parseTime} from '../query-api/query.mjs';
import {retainDocument} from './runtime.mjs';
const kinds=['entity-identity','classification','relationship','procurement-revision'];
const bounded=(v,n=256)=>typeof v==='string'&&v.trim()&&v.length<=n;
export async function retainDecision(ledger,decision,{authority,conditions,rightsDecision,at=new Date().toISOString()}){
 if(decision.schema!=='wls.review-decision.v1'||!kinds.includes(decision.kind)||!bounded(decision.scopeKey)||!['accepted','rejected'].includes(decision.status)||!bounded(decision.reason,4096))throw Error('REVIEW_DECISION_CONTRACT');
 if(!Array.isArray(decision.evidenceRefs)||decision.evidenceRefs.length<1||decision.evidenceRefs.length>32||new Set(decision.evidenceRefs).size!==decision.evidenceRefs.length)throw Error('DECISION_EVIDENCE_REFS');
 const cutoff=parseTime(decision.inputCutoff),start=parseTime(decision.effectiveFrom),end=decision.effectiveTo===null?null:parseTime(decision.effectiveTo);
 if(end!==null&&end<=start||cutoff>parseTime(at))throw Error('DECISION_CLOCK_POLICY');
 for(const id of decision.evidenceRefs){if(!bounded(id))throw Error('DECISION_EVIDENCE_ID');const e=await ledger.read(id);if(Math.max(parseTime(e.row.data.candidate.knownAt),parseTime(e.row.data.ruling.ruledAt))>cutoff)throw Error('DECISION_EVIDENCE_AFTER_CUTOFF');}
 const v=decision.value;
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('DECISION_VALUE_REQUIRED');
 if(decision.kind==='entity-identity'&&(!bounded(v.namespace)||!bounded(v.canonicalId)||!Array.isArray(v.providerKeys)||!v.providerKeys.length||v.providerKeys.length>32||v.providerKeys.some(p=>!bounded(p.namespace)||!bounded(p.key))))throw Error('NAMESPACED_ENTITY_KEYS_REQUIRED');
 if(decision.kind==='classification'&&(!bounded(v.sourceEdition)||!bounded(v.sourceCode)||!bounded(v.targetEdition)||!bounded(v.targetMaterial)||!['base-polymer','compound','additive','grade','part','unmapped'].includes(v.quantityBasis)))throw Error('CLASSIFICATION_EDITION_AND_BASIS_REQUIRED');
 if(decision.kind==='relationship'&&(!bounded(v.subjectId)||!bounded(v.objectId)||!['owner','operator','location','capability-candidate'].includes(v.relationship)))throw Error('SCOPED_RELATIONSHIP_REQUIRED');
 if(decision.kind==='procurement-revision'&&(!bounded(v.providerId)||!bounded(v.procedureId)||!bounded(v.lotId)||!bounded(v.previousRowId)||!bounded(v.nextRowId)||v.previousRowId===v.nextRowId))throw Error('PROCEDURE_LOT_REVISION_IDENTITY_REQUIRED');
 if(!Array.isArray(decision.supersedesRefs)||decision.supersedesRefs.length>32||new Set(decision.supersedesRefs).size!==decision.supersedesRefs.length)throw Error('DECISION_PREDECESSOR_REFS');
 for(const ref of decision.supersedesRefs){
  const previous=await ledger.read(ref);if(previous.row.predicate!=='wls:review-decision')throw Error('DECISION_PREDECESSOR_TYPE');
  const p=parseStrict(previous.bytes.toString());
  if(p.kind!==decision.kind||p.scopeKey!==decision.scopeKey||parseTime(previous.row.data.ruling.ruledAt)>parseTime(at))throw Error('DECISION_PREDECESSOR_SCOPE');
 }
 const document={...structuredClone(decision),authority,authoredAt:at,physicalTruthAttested:false};
 const id='wls:decision:'+digest(document).slice(7);
 return retainDocument(ledger,{id,kind:'wls:review-decision',bytes:Buffer.from(JSON.stringify(document)),metadata:{inputRefs:decision.evidenceRefs,decisionKind:decision.kind,scopeKey:decision.scopeKey},publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,authority,conditions,rightsDecision});
}
export async function decisionsAsOf(ledger,{kind,scopeKey,cutoff,effectiveAt}){
 if(!kinds.includes(kind)||!bounded(scopeKey))throw Error('DECISION_QUERY_SCOPE');
 const boundary=parseTime(cutoff),effective=parseTime(effectiveAt),versions=[];
 for(const ref of (await ledger.list()).filter(r=>r.kind==='wls:review-decision'&&Math.max(parseTime(r.availableAt),parseTime(r.admittedAt))<=boundary)){
  const retained=await ledger.read(ref.id),d=parseStrict(retained.bytes.toString());
  if(d.kind!==kind||d.scopeKey!==scopeKey)continue;
  versions.push({id:ref.id,...d,availableAt:ref.availableAt,admittedAt:ref.admittedAt});
 }
 const eligible=versions.filter(d=>parseTime(d.effectiveFrom)<=effective&&(d.effectiveTo===null||effective<parseTime(d.effectiveTo)));
 const superseded=new Set(eligible.flatMap(d=>d.supersedesRefs));
 const heads=eligible.filter(d=>!superseded.has(d.id));
 return {schema:'wls.review-resolution.v1',kind,scopeKey,cutoff,effectiveAt,versions,
  status:heads.length>1?'conflict':heads.length===0?'unresolved':heads[0].status,
  resolution:heads.length===1&&heads[0].status==='accepted'?heads[0].value:null,
  decisionRefs:heads.map(d=>d.id),physicalTruthAttested:false};
}
