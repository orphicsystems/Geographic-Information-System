/** Strict WLS call boundary around three unchanged upstream economy rules.
 * Inspection preserves proposed IDs and declarations. It performs no admission,
 * winner selection, quantity-basis conversion or consequential authorization.
 */
import {validateState,measurementClassOf,toKtPerYear,type EconomyState,type Metric} from './upstream/types.ts';
import {digest,type Json} from '../../contracts/codec.ts';
const collections=['entities','observations','flows','capacities','dependencies','events'] as const;
const metrics=['production','refined_production','intermediate_production','smelter_production','inventory','utilization','shipment','consumption','exports','imports','concentrate_exports','refined_exports','concentrate_imports','refined_imports','reserves','price','net_positioning','throughput'];
const object=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
function requireCondition(value:unknown,message:string):asserts value{if(!value)throw Error(message);}
function text(x:unknown):x is string{return typeof x==='string'&&x.length>0&&x.length<=1024;}
export function inspectEconomy(input:unknown){
 requireCondition(object(input)&&Object.keys(input).sort().join(',')==='inputRef,schema,state'&&input.schema==='wls.framemapper-economy-request.v1'&&text(input.inputRef),'economy-request-contract');
 const s=input.state;requireCondition(object(s)&&Object.keys(s).every(k=>['commodity','commodityName',...collections,'sources','unresolved'].includes(k))&&text(s.commodity)&&text(s.commodityName),'economy-state-contract');
 let count=0;const recordIds:string[]=[];
 for(const name of collections){requireCondition(Array.isArray(s[name])&&s[name].length<=256,'economy-collection-limit');count+=s[name].length;for(const r of s[name]){
  requireCondition(object(r)&&text(r.id),'economy-record-contract');recordIds.push(r.id);
  if(name==='entities'){requireCondition((r.lat===undefined||typeof r.lat==='number')&&(r.lng===undefined||typeof r.lng==='number'),'economy-coordinate-type');}
  else if(name==='observations'){requireCondition(text(r.entityId)&&text(r.metric)&&metrics.includes(r.metric)&&typeof r.value==='number'&&text(r.unit),'economy-observation-contract');}
  else if(name==='flows'){requireCondition(text(r.fromEntityId)&&text(r.toEntityId)&&typeof r.quantity==='number'&&text(r.unit),'economy-flow-contract');}
  else if(name==='capacities'){requireCondition(text(r.entityId)&&typeof r.value==='number'&&text(r.unit),'economy-capacity-contract');}
  else if(name==='dependencies'){requireCondition(text(r.fromEntityId)&&text(r.toEntityId),'economy-dependency-contract');}
  if(r.provenance!==undefined)requireCondition(object(r.provenance),'economy-provenance-type');
  if(r.knownAt!==undefined)requireCondition(typeof r.knownAt==='string','economy-known-at-type');
 }}
 requireCondition(count<=512&&Array.isArray(s.sources)&&s.sources.length<=64&&s.sources.every((r:unknown)=>object(r)&&text(r.sourceId)&&text(r.sourceName))&&(!s.unresolved||Array.isArray(s.unresolved)&&s.unresolved.length<=256),'economy-state-limit');
 const state=s as EconomyState,nativeIssues=validateState(state);
 const magnitudes=[...state.observations,...state.flows,...state.capacities].map(r=>{
  const observation='metric'in r,measurementClass=observation?measurementClassOf(r.metric as Metric):'physical_flow',value='quantity'in r?r.quantity:r.value;
  const basis='basis'in r?r.basis??'unspecified':'unspecified';
  const conflict=r.unit==='kt gross/y'&&basis==='metal_content';
  let converted=measurementClass==='physical_flow'&&!conflict?toKtPerYear(value,r.unit):null;
  const numericRange=converted!==null&&(!Number.isFinite(converted)||Number.isInteger(converted)&&!Number.isSafeInteger(converted));if(numericRange)converted=null;
  return {id:r.id,measurementClass,declaredUnit:r.unit,declaredBasis:basis,magnitudeKtPerYear:converted,
   basisDeclared:['metal_content','gross_weight'].includes(basis),
   disposition:numericRange?'unsupported-numeric-range':conflict?'basis-unit-conflict':measurementClass!=='physical_flow'?'context-or-stock-not-throughput':converted===null?'unsupported-rate-unit':'magnitude-only-no-basis-conversion'};
 });
 return {schema:'wls.framemapper-economy-inspection.v1',inputRef:input.inputRef,inputDigest:digest(input as Json),
  recordIds,nativeIssues,magnitudes,sourceDeclarations:structuredClone(state.sources),unresolved:structuredClone(state.unresolved??[]),
  authority:'Ledger',admission:'not-performed',physicalTruthAttested:false,
  limitations:['Upstream schema/referential sanity only; not full domain validation, authenticated provenance or independent verification.','Declared valueKind/confidence are not recomputed or promoted. No provider or entity wins by order.','Rate magnitudes retain their declared mass basis; missing basis is not compatibility. No freight or command route is imported.']};
}
