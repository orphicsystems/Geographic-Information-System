/** Inert exact graph selection, with no source bytes, permission or execution. */
import {jsonWire} from '../json-wire.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';
import {domainGraph,graphRecord,verifyGraphContent} from './domain-graph.ts';
import {browserDigest} from '../browser-digest.ts';
import {reviewAt} from './review-time.ts';
export type GraphReviewSelection={schema:'wls.original-review-time.v1';effectiveAt:string};
type GraphIdentity={scope:ScientificScope;purpose:string;graphDigest:string;recordRef:string;recordDigest:string};
export type SavedGraph=GraphIdentity&(
 {schema:'wls.saved-graph-selection.v1';review?:never}|
 {schema:'wls.saved-graph-selection.v2';review:GraphReviewSelection}
);
const fail=():never=>{throw Error('saved_graph_selection');};
function exact(v:any,keys:string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))
  ||Reflect.ownKeys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();return v;
}
function text(v:any){if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')||new TextEncoder().encode(v).length>256)fail();return v as string;}
function sha(v:any){if(typeof v!=='string'||!/^sha256:[a-f0-9]{64}$/.test(v))fail();return v as string;}
function reviewSelection(value:unknown):GraphReviewSelection{
 const v=exact(value,['schema','effectiveAt']);
 if(v.schema!=='wls.original-review-time.v1')fail();retainedInstant(v.effectiveAt);
 return {schema:v.schema,effectiveAt:v.effectiveAt};
}
export function savedGraph(value:unknown,product:string,cutoff:string):SavedGraph{
 if(new TextEncoder().encode(jsonWire(value)).length>2048)fail();
 const reviewed=(value as any)?.schema==='wls.saved-graph-selection.v2';
 const v=exact(value,['schema','scope','purpose','graphDigest','recordRef','recordDigest',...(reviewed?['review']:[])]);
 const s=exact(v.scope,['product','projectionRef','cutoff','inputCutoff']);
 if(!['wls.saved-graph-selection.v1','wls.saved-graph-selection.v2'].includes(v.schema)||!['corridor','materials','procurement'].includes(product)
  ||s.product!==product||s.cutoff!==cutoff||retainedInstant(s.inputCutoff)>retainedInstant(s.cutoff))fail();
 text(s.projectionRef);text(v.purpose);text(v.recordRef);sha(v.graphDigest);sha(v.recordDigest);
 return {schema:v.schema,scope:{...s},purpose:v.purpose,graphDigest:v.graphDigest,recordRef:v.recordRef,recordDigest:v.recordDigest,
  ...(reviewed?{review:reviewSelection(v.review)}:{})} as SavedGraph;
}
export async function pinGraph(graph:unknown,detail:unknown,scope:ScientificScope,review?:GraphReviewSelection):Promise<SavedGraph>{
 // Validate before cloning so hostile JS accessors cannot become wire values.
 const validated=domainGraph(graph,scope),record=graphRecord(detail,scope,validated,(detail as any)?.record?.id);
 const g=structuredClone(validated),d=structuredClone(record),s={...scope};
 const intent=review===undefined?undefined:reviewSelection(review);
 if(intent)reviewAt(g,s,intent.effectiveAt);
 await verifyGraphContent(d);
 return savedGraph({schema:intent?'wls.saved-graph-selection.v2':'wls.saved-graph-selection.v1',...(intent?{review:intent}:{}),scope:s,purpose:g.purpose,
  graphDigest:await browserDigest(g),recordRef:d.record.id,recordDigest:d.record.digest},s.product,s.cutoff);
}
/** Derive view intent from an already delivered original selection, without new authority. */
export async function withGraphReview(selection:SavedGraph,graph:unknown,effectiveAt:string|null):Promise<SavedGraph>{
 const original=savedGraph(selection,selection.scope.product,selection.scope.cutoff);
 const g=structuredClone(domainGraph(graph,original.scope));
 const review=effectiveAt===null?undefined:reviewSelection({schema:'wls.original-review-time.v1',effectiveAt});
 if(review)reviewAt(g,original.scope,review.effectiveAt);
 if(g.purpose!==original.purpose||await browserDigest(g)!==original.graphDigest
  ||!g.records.some((r:any)=>r.id===original.recordRef&&r.digest===original.recordDigest))fail();
 return savedGraph({schema:review?'wls.saved-graph-selection.v2':'wls.saved-graph-selection.v1',
  scope:original.scope,purpose:original.purpose,graphDigest:original.graphDigest,recordRef:original.recordRef,recordDigest:original.recordDigest,
  ...(review?{review}:{})},original.scope.product,original.scope.cutoff);
}
export async function verifySavedGraph(saved:SavedGraph,graph:unknown,detail:unknown,scope:ScientificScope){
 const original=savedGraph(saved,scope.product,scope.cutoff),current=await pinGraph(graph,detail,scope,original.review);
 if(['schema','purpose','graphDigest','recordRef','recordDigest'].some(k=>original[k as keyof SavedGraph]!==current[k as keyof SavedGraph])
  ||jsonWire(original.review??null)!==jsonWire(current.review??null)
  ||Object.keys(current.scope).some(k=>original.scope[k as keyof ScientificScope]!==current.scope[k as keyof ScientificScope]))fail();
 return current;
}
