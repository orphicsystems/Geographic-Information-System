/** Current policy fence, deliberately separate from historical content identity. */
import {digest,parseStrict} from '../../contracts/codec.ts';
import {parseTime} from '../query-api/query.mjs';
const actions=['retention','transformation','internal-display'];
/** A declared purpose needs an explicit grant. Restricted profiles cannot serve
 * unscoped reads; legacy product-only profiles assert no purpose permission. */
export function permitsPurposes(qualification,purposes=[]){
 if(!Array.isArray(purposes)||purposes.some(p=>typeof p!=='string'||!p.trim()||p.length>256||p.includes('\0')))return false;
 const allowed=qualification.allowedPurposes;
 if(allowed===undefined)return purposes.length===0;
 return Array.isArray(allowed)&&allowed.length<=64&&allowed.every(p=>typeof p==='string'&&p.trim()&&p.length<=256&&!p.includes('\0'))&&new Set(allowed).size===allowed.length&&purposes.length>0&&purposes.every(p=>allowed.includes(p));
}
export async function policyEpoch(ledger){
 const policies=(await ledger.list()).filter(r=>['wls:rights-qualification','wls:rights-revocation','wls:source-terms'].includes(r.kind));
 return digest(policies.sort((a,b)=>a.id.localeCompare(b.id)).map(r=>({id:r.id,kind:r.kind,admittedAt:r.admittedAt})));
}
export async function checkServing(ledger,epoch,rows,product){
 if(await policyEpoch(ledger)!==epoch)throw Error('CURRENT_ACCESS_FENCE');
 // An already retained revocation can become effective while later reads are
 // awaited, without changing the inventory epoch. Keep its original horizon.
 const revocations=new Map();
 for(const policy of (await ledger.list()).filter(r=>r.kind==='wls:rights-revocation')){
  const r=parseStrict((await ledger.read(policy.id)).bytes.toString('utf8')),at=parseTime(policy.admittedAt);
  revocations.set(r.qualificationRef,Math.min(revocations.get(r.qualificationRef)??Number.MAX_SAFE_INTEGER,at));
 }
 let validUntil=Number.MAX_SAFE_INTEGER;
 const bindings=new Map();for(const row of rows){
  if(row.requiredActions!==undefined&&(!Array.isArray(row.requiredActions)||row.requiredActions.some(a=>a!=='access')))throw Error('CURRENT_ACCESS_FENCE');
  if(row.requiredPurposes!==undefined&&(!Array.isArray(row.requiredPurposes)||row.requiredPurposes.some(p=>typeof p!=='string'||!p||p.length>256)))throw Error('CURRENT_ACCESS_FENCE');
  const key=row.qualificationRef+'\0'+row.sourceId,previous=bindings.get(key);
  bindings.set(key,{ref:row.qualificationRef,source:row.sourceId,requiredActions:[...new Set([...(previous?.requiredActions??[]),...(row.requiredActions??[])])],requiredPurposes:[...new Set([...(previous?.requiredPurposes??[]),...(row.requiredPurposes??[])])]});
 }
 for(const {ref,source,requiredActions,requiredPurposes} of bindings.values()){
  validUntil=Math.min(validUntil,revocations.get(ref)??Number.MAX_SAFE_INTEGER);
  if(validUntil<=Date.now())throw Error('CURRENT_ACCESS_FENCE');
  const retained=await ledger.read(ref);if(retained.row.predicate!=='wls:rights-qualification')throw Error('CURRENT_ACCESS_FENCE');
  const q=parseStrict(retained.bytes.toString('utf8'));
  if(typeof source!=='string'||!source||q.sourceId!==source||!Array.isArray(q.allowedProducts)||!q.allowedProducts.includes(product)||!permitsPurposes(q,requiredPurposes))throw Error('CURRENT_ACCESS_FENCE');
  const now=Date.now();
  for(const action of [...actions,...requiredActions]){const g=q.gates?.[action];if(g?.state!=='allowed'||!g.reviewedTermsRef||!g.reviewer||!g.rightsVersion||parseTime(g.reviewedAt)>now||parseTime(g.effectiveFrom)>now||parseTime(g.expiresAt)<=now)throw Error('CURRENT_ACCESS_FENCE');validUntil=Math.min(validUntil,parseTime(g.expiresAt));}
 }
 if(await policyEpoch(ledger)!==epoch||validUntil<=Date.now())throw Error('CURRENT_ACCESS_FENCE');
 // Callers with additional awaited fences must intersect these horizons and
 // check the final bound synchronously at delivery. This is not a permission cache.
 return Object.freeze({validUntil});
}
