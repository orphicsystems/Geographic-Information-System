/** Inert saved selection, never a permission, scientific assertion or execution request. */
import {jsonWire} from '../json-wire.ts';
import {scientificHistory,scientificDetail,scientificSummary,retainedInstant,
 type ScientificScope,type ScientificSummary} from './scientific.ts';
export type SavedScientific={
 schema:'wls.saved-scientific-selection.v1';scope:ScientificScope;purpose:string;entry:ScientificSummary;
};
const fail=():never=>{throw Error('saved_scientific_selection');};
function exact(v:any,keys:string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Reflect.ownKeys(v).length!==keys.length
  ||keys.some(k=>!Object.hasOwn(v,k))||Reflect.ownKeys(v).some(k=>typeof k!=='string'
   ||!keys.includes(k)||!('value'in Object.getOwnPropertyDescriptor(v,k)!)))fail();
 return v;
}
function text(v:any){
 if(typeof v!=='string'||!v.trim()||v.includes('\0')||!v.isWellFormed()
  ||new TextEncoder().encode(v).length>256)fail();return v as string;
}
export function savedScientific(value:unknown,product:string,cutoff:string):SavedScientific{
 const wire=jsonWire(value);if(new TextEncoder().encode(wire).length>8192)fail();
 const v=exact(value,['schema','scope','purpose','entry']);
 const scope=exact(v.scope,['product','projectionRef','cutoff','inputCutoff']);
 if(v.schema!=='wls.saved-scientific-selection.v1'||!['materials','corridor','procurement'].includes(product)
  ||scope.product!==product||scope.cutoff!==cutoff
  ||retainedInstant(scope.inputCutoff)>retainedInstant(scope.cutoff))fail();
 text(scope.projectionRef);text(v.purpose);const entry=scientificSummary(v.entry,cutoff);
 return {schema:v.schema,scope:{...scope},purpose:v.purpose,entry};
}
export function pinScientific(history:unknown,detail:unknown,scope:ScientificScope):SavedScientific{
 jsonWire(detail);const h=scientificHistory(history,scope);
 const selected=h.entries.find(e=>e.occurrenceRef===(detail as any)?.entry?.occurrenceRef);if(!selected)fail();
 scientificDetail(detail,scope,h.purpose,selected!);
 return savedScientific({schema:'wls.saved-scientific-selection.v1',scope,purpose:h.purpose,entry:selected},
  scope.product,scope.cutoff);
}
export function verifySavedScientific(saved:SavedScientific,history:unknown,detail:unknown,scope:ScientificScope){
 const original=savedScientific(saved,scope.product,scope.cutoff);
 const current=pinScientific(history,detail,scope);
 if(original.purpose!==current.purpose
  ||Object.keys(current.scope).some(k=>original.scope[k as keyof ScientificScope]!==current.scope[k as keyof ScientificScope])
  ||Object.keys(current.entry).some(k=>original.entry[k as keyof ScientificSummary]!==current.entry[k as keyof ScientificSummary]))fail();
 return current;
}
