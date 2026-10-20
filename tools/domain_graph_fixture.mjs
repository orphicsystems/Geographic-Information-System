/** Authored graph and review testimony; no genuine publisher or physical acceptance. */
import {productChartFixture} from './product_chart_fixture.mjs';
import {retainDocument} from '../services/pipeline/runtime.mjs';
import {retainDecision} from '../services/pipeline/decisions.mjs';
import {recordedReader} from '../services/query-api/recorded.mjs';
import {jsonWire} from '../contracts/json-wire.ts';
export async function domainGraphFixture(ledger,{normalizedInputRef=null}={}){
 const base=await productChartFixture(ledger),purpose='fixture:product-charts',at='2026-10-19T00:00:00Z';
 const authority='fixture:graph-reviewer',conditions=['Authored graph evidence and rights declarations for software qualification only. No genuine source or physical relationship qualification.'];
 const prefix='fixture:graph:',sourceRef=prefix+'source',sourceId='fixture:graph-source';
 const doc=(id,kind,value,metadata={},time=at)=>retainDocument(ledger,{id,kind,
  bytes:Buffer.isBuffer(value)?value:Buffer.from(jsonWire(value)),metadata,
  publishedAt:time,capturedAt:time,availableAt:time,ruledAt:time,authority,conditions,rightsDecision:'PERMITTED'});
 const nodeRefs=['entity','facility','material','source-node'].map(id=>prefix+id),relationRefs=['owner','capability'].map(id=>prefix+id);
 const qualificationRef=prefix+'rights',binding={qualificationRef,sourceId};
 await doc(prefix+'terms','wls:source-terms',{scope:conditions[0]});
 const gate={state:'allowed',reviewedTermsRef:prefix+'terms',reviewer:authority,rightsVersion:'fixture:1',
  reviewedAt:at,effectiveFrom:at,expiresAt:'2030-01-01T00:00:00Z'};
 await doc(qualificationRef,'wls:rights-qualification',{sourceId,recordRefs:[sourceRef,...nodeRefs,...relationRefs],
  allowedProducts:['materials','procurement'],allowedPurposes:[purpose],
  gates:Object.fromEntries(['access','retention','transformation','internal-display'].map(action=>[action,gate]))});
 await doc(sourceRef,'wls:graph-source',Buffer.from('Original authored graph source: entity E, facility F and material M. Ownership is disputed in the subsequent review. This text establishes no physical fact.'),{accessBinding:binding,inputRefs:[]});
 for(const [i,id]of nodeRefs.entries())await doc(id,'wls:retrieval-node',{
  schema:'wls.retrieval-domain-node.v1',node_type:['entity','facility','material','source'][i],
  text:['Authored entity E','Authored facility F','Authored material M','Original graph source'][i],
  effective_from:null,effective_to:null},{accessBinding:binding,inputRefs:[sourceRef,...(i===0&&normalizedInputRef?[normalizedInputRef]:[])]});
 for(const [i,id]of relationRefs.entries())await doc(id,'wls:retrieval-relation',{
  schema:'wls.retrieval-domain-relation.v1',source_ref:nodeRefs[0],target_ref:nodeRefs[i+1],
  relation_type:i?'capability-candidate':'owner',effective_from:null,effective_to:null},
  {accessBinding:binding,inputRefs:[nodeRefs[0],nodeRefs[i+1],sourceRef]});
 const reviewRefs=[];
 for(const [i,status]of ['accepted','rejected'].entries()){
  const time=i?'2026-10-19T00:10:00Z':'2026-10-19T00:05:00Z';
  const retained=await retainDecision(ledger,{schema:'wls.review-decision.v1',kind:'relationship',scopeKey:prefix+'ownership',
   status,reason:i?'Authored later reviewer rejects this declared ownership.':'Authored first reviewer accepts this declared ownership.',
   evidenceRefs:[relationRefs[0]],inputCutoff:i?'2026-10-19T00:05:00Z':at,
   effectiveFrom:i?'2026-10-19T12:00:00Z':at,effectiveTo:i?null:'2026-10-19T12:00:00Z',
   supersedesRefs:[...reviewRefs],value:{subjectId:nodeRefs[0],objectId:nodeRefs[1],relationship:'owner'}},
   {authority,conditions,rightsDecision:'PERMITTED',at:time});
  reviewRefs.push(retained.id??retained.recordId??retained.row?.recordId);
 }
 if(reviewRefs.some(id=>typeof id!=='string'))throw Error('GRAPH_FIXTURE_DECISION_ID');
 const graphPins=Object.entries(base.projectionRefs).map(([product,projectionRef])=>({
  product,projectionRef,purpose,inputCutoff:base.inputCutoff,nodeRefs,relationRefs,reviewRefs}));
 const bindings={projectionRefs:base.projectionRefs,purpose,graphPins};
 const makeReader=(readLedger=ledger)=>recordedReader(readLedger,bindings);
 return {...base,reader:makeReader(),makeReader,bindings,graphPins,sourceRef,nodeRefs,relationRefs,reviewRefs,
  revokeGraph:()=>doc(prefix+'revocation','wls:rights-revocation',{qualificationRef},{},new Date().toISOString())};
}
