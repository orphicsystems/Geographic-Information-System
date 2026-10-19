/** Trusted-context transport only. Source/evidence context is resolved by the
 * Ledger service; this pure validator is never a public caller context API. */
import {validateIndustrialObservation,type QualityContext,type QualityEvidence,type RegistryView} from './upstream/industrialObservationQuality.ts';
import {digest,type Json} from '../../contracts/codec.ts';
const obj=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,any>,ks:string[])=>Object.keys(v).sort().join(',')===[...ks].sort().join(',');
export function inspectIndustrial(input:unknown){
 if(!obj(input)||!exact(input,['schema','inputRef','mode','sources','evidence'])||input.schema!=='wls.framemapper-industrial-request.v1'||typeof input.inputRef!=='string'||!input.inputRef||!['operational','synthetic'].includes(input.mode)||!Array.isArray(input.evidence)||input.evidence.length<1||input.evidence.length>64||!Array.isArray(input.sources)||input.sources.length>32)throw Error('industrial-request-contract');
 const evidence=new Map<string,QualityEvidence>();
 for(const e of input.evidence){if(!obj(e)||!exact(e,['evidenceId','artifactId','sourceId','sourceVersion','mode','subjectClass','evidenceClass','dependencies','subjectRef','times','payload'])||typeof e.evidenceId!=='string'||evidence.has(e.evidenceId))throw Error('industrial-evidence-contract');evidence.set(e.evidenceId,structuredClone(e) as QualityEvidence);}
 const sources:RegistryView[]=input.sources.map((s:unknown)=>{if(!obj(s)||!exact(s,['sourceId','accessClass','adapter','yields'])||typeof s.sourceId!=='string')throw Error('industrial-source-contract');return s as RegistryView;});
 if(new Set(sources.map(s=>s.sourceId)).size!==sources.length)throw Error('industrial-source-conflict');
 const context:QualityContext={mode:input.mode,sources,evidence};
 return {schema:'wls.framemapper-industrial-inspection.v1',inputRef:input.inputRef,inputDigest:digest(input as Json),
  nativeResult:validateIndustrialObservation({schemaVersion:'industrial-observation-quality.v1',evidenceId:input.inputRef},context),
  authority:'Ledger',physicalTruthAttested:false,limitations:['Representation validation only. Trusted context must be independently resolved from qualified Ledger records.','Source eligibility and lineage are not publisher authentication, scientific replay, physical causation or decision approval.']};
}
