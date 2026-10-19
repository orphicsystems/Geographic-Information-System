/** Read-only inspector projection keyed by the exact product/cutoff/selection. */
import {legacyContext} from '../../contracts/measurement.ts';
import {QueryError} from './query.mjs';
import {digest} from '../../contracts/codec.ts';
export function measurementReader(reader,retained){
 const copy=structuredClone(retained),{contentDigest,...body}=copy;
 if(copy.schema!=='wls.scientific-inspector.v1'||digest(body)!==contentDigest)throw Error('scientific-inspector-integrity');
 return {measurement(args){
  if(args.walkthrough){
   if(Object.keys(args).join(',')!=='walkthrough')throw new QueryError('malformed','Walkthrough read has no mutable parameters');
   const row=copy.walkthroughs.find(r=>r.label===args.walkthrough);
   if(!row)throw new QueryError('not-found','Unknown bounded walkthrough');
   return structuredClone(row);
  }
  if(Object.keys(args).sort().join(',')!=='cutoff,id,product')throw new QueryError('malformed','Exact product/cutoff/selection required');
  const p=reader.query(new URLSearchParams({product:args.product,cutoff:args.cutoff})),row=p.rows.find(r=>r.id===args.id);
  if(!row)throw new QueryError('not-found','Selection unavailable at this cutoff');
  return legacyContext(p.id,p.cutoff,row);
 }};
}
