/** Additive v2 assertions. Legacy clocks and native hashes are never reinterpreted. */
import {digest,type Json} from './codec.ts';
export type UncertaintyKind='standard-deviation'|'standard-error'|'expanded-uncertainty'|'confidence-interval'|'credible-interval'|'deterministic-bound'|'model-score'|'unknown';
export type QuantityBasis={schema:'wls.quantity-basis.v2',kind:'public-statistic'|'supplier-measurement'|'model',dimensions:Record<string,string|null>,transformationEvidence:string[]};
export function compareBasis(a:QuantityBasis,b:QuantityBasis){
 const dimensions=[...new Set([...Object.keys(a.dimensions),...Object.keys(b.dimensions)])].sort();
 const missing=dimensions.filter(k=>a.dimensions[k]==null||b.dimensions[k]==null);
 const different=dimensions.filter(k=>a.dimensions[k]!==b.dimensions[k]);
 return {status:!missing.length&&!different.length&&a.kind===b.kind?'comparable':'non-comparable',missing,different,
  leftBasisDigest:digest(a as unknown as Json),rightBasisDigest:digest(b as unknown as Json)};
}
export function legacyContext(projectionId:string,cutoff:string,row:Record<string,Json>){
 const context:Record<string,Json>={schema:'wls.row-scientific-context.v2',projectionId,cutoff,selectionId:row.id,
  legacyAssertionDigest:digest(row.assertion),reportedValue:row.summary,derivedValue:null,
  clocks:row.assertion && typeof row.assertion==='object'&&!Array.isArray(row.assertion)?row.assertion.clocks:null,
  quantityBasis:{status:'insufficient-legacy-data',dimensions:null},quality:{acquisition:'unknown',timing:'publisher-declared',calibration:'not-applicable',inference:'not-run'},
  uncertainty:{kind:'unknown',value:null,covariance:null,reason:'No sampling or physical uncertainty declaration in legacy dossier'},
  applicability:'public-data evidence view; optional physical kernels not required',availability:row.availableAt,
  verificationScopes:{byteBinding:'checked-by-fixture-reader',sourceAuthentication:'not-performed',numericReplay:'not-requested',physicalPlausibility:'unknown',decisionValidity:'not-qualified'},
  migration:'Separate v2 read assertion; original v1 payload and hashes unchanged'};
 context.assertionId=digest(context);return context;
}
