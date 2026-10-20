/** Inert exact graph selection, with no source bytes, permission or execution. */
import {jsonWire} from '../json-wire.ts';
import {retainedInstant,type ScientificScope} from './scientific.ts';
import {domainGraph,graphRecord,verifyGraphContent} from './domain-graph.ts';
import {browserDigest} from '../browser-digest.ts';
export type SavedGraph={schema:'wls.saved-graph-selection.v1';scope:ScientificScope;purpose:string;graphDigest:string;recordRef:string;recordDigest:string};
const fail=():never=>{throw Error('saved_graph_selection');};
function exact(v:any,keys:string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))
  ||Reflect.ownKeys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!keys.includes(k)||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();return v;
}
function text(v:any){if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')||new TextEncoder().encode(v).length>256)fail();return v as string;}
function sha(v:any){if(typeof v!=='string'||!/^sha256:[a-f0-9]{64}$/.test(v))fail();return v as string;}
export function savedGraph(value:unknown,product:string,cutoff:string):SavedGraph{
 if(new TextEncoder().encode(jsonWire(value)).length>2048)fail();
 const v=exact(value,['schema','scope','purpose','graphDigest','recordRef','recordDigest']);
 const s=exact(v.scope,['product','projectionRef','cutoff','inputCutoff']);
 if(v.schema!=='wls.saved-graph-selection.v1'||!['corridor','materials','procurement'].includes(product)
  ||s.product!==product||s.cutoff!==cutoff||retainedInstant(s.inputCutoff)>retainedInstant(s.cutoff))fail();
 text(s.projectionRef);text(v.purpose);text(v.recordRef);sha(v.graphDigest);sha(v.recordDigest);
 return {schema:v.schema,scope:{...s},purpose:v.purpose,graphDigest:v.graphDigest,recordRef:v.recordRef,recordDigest:v.recordDigest};
}
export async function pinGraph(graph:unknown,detail:unknown,scope:ScientificScope):Promise<SavedGraph>{
 // Validate before cloning so hostile JS accessors cannot become wire values.
 const validated=domainGraph(graph,scope),record=graphRecord(detail,scope,validated,(detail as any)?.record?.id);
 const g=structuredClone(validated),d=structuredClone(record),s={...scope};
 await verifyGraphContent(d);
 return savedGraph({schema:'wls.saved-graph-selection.v1',scope:s,purpose:g.purpose,
  graphDigest:await browserDigest(g),recordRef:d.record.id,recordDigest:d.record.digest},s.product,s.cutoff);
}
export async function verifySavedGraph(saved:SavedGraph,graph:unknown,detail:unknown,scope:ScientificScope){
 const original=savedGraph(saved,scope.product,scope.cutoff),current=await pinGraph(graph,detail,scope);
 if(['schema','purpose','graphDigest','recordRef','recordDigest'].some(k=>original[k as keyof SavedGraph]!==current[k as keyof SavedGraph])
  ||Object.keys(current.scope).some(k=>original.scope[k as keyof ScientificScope]!==current.scope[k as keyof ScientificScope]))fail();
 return current;
}
