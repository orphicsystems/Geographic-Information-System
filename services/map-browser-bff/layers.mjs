/** Host-derived local layer registry; presentation does not grant source rights. */
import {defaultLayerPresentation,layerPresentation,presentationOf} from '../../contracts/map-workbench/layer-presentation.ts';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
export function layerRegistry(current,comparison,requested=null){
 const presentation=requested===null?defaultLayerPresentation():layerPresentation(requested);
 return presentation.map(intent=>{
  const projection=intent.id==='records'?current:comparison;
  const sourceRefs=[...new Set((projection?.rows??[]).flatMap(row=>(row.assertion?.support??[])
   .map(s=>s.artifactDigest??s.digest).filter(ref=>ref!==undefined)))].sort();
  if(sourceRefs.length>256||sourceRefs.some(ref=>typeof ref!=='string'||!ref.trim()||ref.length>256))throw Error('layer-source-reference-budget');
  return {...intent,revision:projection?.id??'unavailable',sourceMode:projection?.dataMode??'not-activated',
   rightsRef:null,sourceRefs};
 });
}
export function projectionBinding(projection,product){
 if(!projection)return null;
 return {product,cutoff:projection.cutoff,projectionId:projection.id,
  projectionRef:projection.admissionRef??null,dataMode:projection.dataMode};
}
export function currentPresentation(layers){return layers.length?presentationOf(layers):defaultLayerPresentation();}
export async function authorizePair(reader,current,comparison,options){
 // A comparison discloses two independently retained scopes. A single current
 // policy epoch must cover both; a reader lacking that fence cannot serve a
 // recorded comparison. Synthetic observations do not imply production rights.
 const views=[current,comparison].filter(Boolean),permits=[];
 const requiresFence=views.some(p=>p.dataMode!=='synthetic-main');
 if(requiresFence&&typeof reader.currentPolicyEpoch!=='function')throw Error('comparison-policy-fence-unavailable');
 if(requiresFence&&typeof reader.authorizeDelivery!=='function')
  throw Object.assign(Error('Recorded delivery authorization is unavailable'),{code:'rights-blocked'});
 const epoch=requiresFence?await reader.currentPolicyEpoch(options):null;
 async function authorize(value){
  if(!value)return;
  const permit=await reader.authorizeDelivery?.(value,options);
  // The sole legacy exemption is an explicitly synthetic-main projection.
  // Undefined recorded permissions never acquire an artificial long lifetime.
  if(permit===undefined&&value.dataMode==='synthetic-main')return;
  permits.push(deliveryPermit(permit));
 }
 await authorize(current);await authorize(comparison);
 if(comparison)await authorize(current);
 if(requiresFence&&await reader.currentPolicyEpoch(options)!==epoch)throw Object.assign(Error('Comparison policy changed'),{code:'rights-blocked'});
 return deliveryPermit(...permits);
}
