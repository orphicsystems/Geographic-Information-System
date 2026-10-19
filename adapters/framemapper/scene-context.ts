/** Transient, single-invocation source view from Ledger; never a registry owner. */
import {validateIndustrialObservation,type QualityContext,type RegistryView} from './upstream/industrialObservationQuality.ts';
export const SOURCE_REGISTRY:RegistryView[]=[];
export function withSceneSources<T>(sources:RegistryView[],invoke:()=>T):T{
 if(SOURCE_REGISTRY.length)throw Error('scene-context-reentry');
 SOURCE_REGISTRY.push(...structuredClone(sources));
 try{return invoke();}finally{SOURCE_REGISTRY.length=0;}
}
export function inspectIndustrialObservation(input:unknown,context:Omit<QualityContext,'sources'>){return validateIndustrialObservation(input,{...context,sources:SOURCE_REGISTRY});}
