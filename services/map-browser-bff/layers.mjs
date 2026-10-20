/** Host-derived local layer registry; presentation does not grant source rights. */
import {defaultLayerPresentation,layerPresentation,presentationOf} from '../../contracts/map-workbench/layer-presentation.ts';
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
 const recorded=!!comparison&&[current,comparison].some(p=>p?.dataMode==='recorded');
 if(recorded&&typeof reader.currentPolicyEpoch!=='function')throw Error('comparison-policy-fence-unavailable');
 const epoch=recorded?await reader.currentPolicyEpoch(options):null;
 if(current)await reader.authorizeDelivery?.(current,options);
 if(comparison)await reader.authorizeDelivery?.(comparison,options);
 if(current)await reader.authorizeDelivery?.(current,options);
 if(recorded&&await reader.currentPolicyEpoch(options)!==epoch)throw Object.assign(Error('Comparison policy changed'),{code:'rights-blocked'});
}
