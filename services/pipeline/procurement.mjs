/** Apply explicit reviewed revision edges without changing normalized originals. */
import {decisionsAsOf,readDecision} from './decisions.mjs';
import {parseTime} from '../query-api/query.mjs';
export async function resolveProcurementRevisions(ledger,rows,{inputRefs,reviewScopes,cutoff}){
 if(!Array.isArray(reviewScopes)||reviewScopes.length>32||new Set(reviewScopes).size!==reviewScopes.length||reviewScopes.some(s=>typeof s!=='string'||!s||s.length>256))throw Error('PROCUREMENT_REVIEW_SCOPES');
 const copies=structuredClone(rows),byId=new Map(copies.map(r=>[r.id,r])),decisionRefs=[],resolutions=[];
 for(const scopeKey of reviewScopes){
  const r=await decisionsAsOf(ledger,{kind:'procurement-revision',scopeKey,cutoff,effectiveAt:cutoff});resolutions.push(r);
  // Rejected, missing and rival reviews never become a predecessor edge.
  if(r.status!=='accepted')throw Error('PROCUREMENT_REVIEW_UNRESOLVED');
  const v=r.resolution,old=byId.get(v.previousRowId),next=byId.get(v.nextRowId);
  if(!old||!next||[old,next].some(row=>row.product!=='procurement'||row.providerId!==v.providerId||row.procedureId!==v.procedureId||row.lotId!==v.lotId)||next.supersedes&&next.supersedes!==old.id)throw Error('PROCUREMENT_REVIEW_ROW_BINDING');
  const checked=new Set();async function checkReview(ref){if(checked.has(ref))return;if(checked.size>=32)throw Error('PROCUREMENT_REVIEW_CLOSURE_BUDGET');checked.add(ref);const retained=await ledger.read(ref),d=readDecision(retained);if(d.evidenceRefs.some(id=>!inputRefs.includes(id)))throw Error('PROCUREMENT_REVIEW_EVIDENCE_SCOPE');for(const previous of d.supersedesRefs)await checkReview(previous);}
  for(const ref of r.decisionRefs){
   await checkReview(ref);const retained=await ledger.read(ref);
   const at=retained.row.data.candidate.knownAt,admittedAt=retained.row.data.ruling.ruledAt;
   next.dependencies.push({id:ref,availableAt:at,admittedAt});decisionRefs.push(ref);
   next.sourceAvailableAt??=next.availableAt;
   if(parseTime(next.availableAt)<Math.max(parseTime(at),parseTime(admittedAt)))next.availableAt=parseTime(at)>parseTime(admittedAt)?at:admittedAt;
  }
  next.supersedes=old.id;next.revisionDecisionRefs=r.decisionRefs;
 }
 return {rows:copies,decisionRefs:[...new Set(decisionRefs)],resolutions};
}
