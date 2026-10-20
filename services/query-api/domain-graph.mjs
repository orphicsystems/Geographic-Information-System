/** Original typed graph documents and review history. Never a graph canon or executor. */
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {dependencies} from '../pipeline/lineage.mjs';
import {readDecision} from '../pipeline/decisions.mjs';
import {eligible,resolveSourceRows} from '../pipeline/runtime.mjs';
import {policyEpoch,checkServing,permitsPurposes} from '../pipeline/access.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
import {parseTime,QueryError} from './query.mjs';
export const domainGraphLimits=Object.freeze({pins:16,nodes:32,relations:64,reviews:32,totalRoots:256,pinBytes:65536,
 readCalls:8192,records:512,inputBytes:16777216,inventoryRows:10000,outputBytes:1048576,
 detailBytes:32768,depth:32,wallMs:8000,concurrency:2});
const products=['materials','corridor','procurement'];
const internal=new Set(['wls:rights-qualification','wls:source-terms','wls:review-decision','wls:normalized-source-rows','wls:collector-document']);
const limitations=[
 'Graph membership is owner-configured. Original document dependencies do not establish physical relationships or independent corroboration.',
 'Typed v1 relations do not record an inference basis. Admission is not adjudication; unknown basis remains unknown.',
 'Review statuses are original named-reviewer testimony with their own effective intervals. Active adjudication is not evaluated without a separately selected effective time.',
 'Availability cutoff is not world-effective time. Layout positions are presentation only; no physical geometry or operational instruction is implied.',
 'Only bounded existing records are read. No graph expansion, numerical analysis, source collection or admission is executed.',
];
const fail=(code,message)=>{throw new QueryError(code,message);};
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function exact(v,required,optional=[]){
 if(!plain(v)||required.some(k=>!Object.hasOwn(v,k))||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!required.includes(k)&&!optional.includes(k)||!('value'in Object.getOwnPropertyDescriptor(v,k))))fail('malformed','Closed graph read contract required');
}
function text(v,max=256){if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')||Buffer.byteLength(v)>max)fail('malformed','Bounded graph text required');return v;}
function refs(v,max,empty=true){if(!Array.isArray(v)||v.length>max||!empty&&!v.length||new Set(v).size!==v.length)fail('malformed','Bounded unique graph references required');for(const r of v)text(r);return v;}
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
const clone=v=>parseStrict(jsonWire(v));
const identity=item=>digest({row:item.row,bytes:sha(item.bytes)});
const metadata=item=>item.row.data.candidate.assertion.metadata??{};
const key=p=>digest({product:p.product,projectionRef:p.projectionRef});
const value=item=>parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(item.bytes));
function available(item,cutoff){const c=item.row.data.candidate,r=item.row.data.ruling;
 if(Math.max(parseTime(c.knownAt),parseTime(r.ruledAt))>parseTime(cutoff)||parseTime(c.provenance.capturedAt)>Math.min(parseTime(c.knownAt),parseTime(r.ruledAt)))fail('unavailable','Graph evidence was unavailable at this cutoff');
}
function interval(from,to){
 if(from===null){if(to!==null)fail('unavailable','Unknown graph validity cannot have a known end');return;}
 if(to!==null&&parseTime(to)<=parseTime(from))fail('unavailable','Graph validity interval is invalid');parseTime(from);
}
function descriptor(item){const c=item.row.data.candidate,m=metadata(item),sourceId=m.accessBinding?.sourceId??m.capture?.sourceId??m.sourceId??null;
 if(sourceId!==null)text(sourceId);text(item.row.recordId);text(item.row.predicate);
 return {
 id:item.row.recordId,kind:item.row.predicate,digest:sha(item.bytes),availableAt:c.knownAt,admittedAt:item.row.data.ruling.ruledAt,
 inputRefs:[...(m.inputRefs??[])],sourceId,
};}
/** Constructor pins and projection authorization are trusted local configuration only. */
export function createRetainedDomainGraph(ledger,{pins=[],authorizeProjection}={}){
 if(typeof authorizeProjection!=='function')fail('unavailable','Trusted graph projection authorization required');
 if(!Array.isArray(pins)||pins.length>domainGraphLimits.pins||Buffer.byteLength(jsonWire(pins))>domainGraphLimits.pinBytes)fail('malformed','Bounded owner graph pins required');
 const configured=new Map(),deliveries=new WeakMap();let total=0,active=0;
 for(const p of pins){
  exact(p,['product','projectionRef','purpose','inputCutoff','nodeRefs','relationRefs','reviewRefs']);
  for(const s of [p.projectionRef,p.purpose,p.inputCutoff])text(s);
  if(!products.includes(p.product)||parseTime(p.inputCutoff)>Date.now())fail('malformed','Known graph product and input cutoff required');
  refs(p.nodeRefs,domainGraphLimits.nodes);refs(p.relationRefs,domainGraphLimits.relations);refs(p.reviewRefs,domainGraphLimits.reviews);
  const roots=[...p.nodeRefs,...p.relationRefs,...p.reviewRefs];total+=roots.length;
  if(new Set(roots).size!==roots.length||total>domainGraphLimits.totalRoots||configured.has(key(p)))fail('malformed','Duplicate or excessive graph roots');
  configured.set(key(p),freeze(clone(p)));
 }
 function scope(args){
  exact(args,['product','projectionRef','cutoff'],['ref']);text(args.projectionRef);text(args.cutoff);if(args.ref!==undefined)text(args.ref);
  if(!products.includes(args.product)||parseTime(args.cutoff)>Date.now())fail('malformed','Known graph product and nonfuture cutoff required');
  const pin=configured.get(key(args));if(!pin||parseTime(args.cutoff)<parseTime(pin.inputCutoff))fail('unavailable','Graph is outside its owner-pinned projection scope');
  return {pin,args:freeze(clone(args))};
 }
 async function work(options,fn){
  exact(options,[],['signal','deadline']);
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal)
   ||options.deadline!==undefined&&(!Number.isFinite(options.deadline)||options.deadline<0))
   fail('malformed','Host signal and monotonic graph read deadline required');
  if(active>=domainGraphLimits.concurrency)fail('limit-exceeded','Graph read capacity exceeded');
  active++;
  const deadline=Math.min(options.deadline??Infinity,performance.now()+domainGraphLimits.wallMs);
  const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
  const timer=setTimeout(()=>controller.abort(),Math.max(1,Math.ceil(deadline-performance.now())));
  timer.unref?.();
  const check=()=>{
   if(signal.aborted)fail('unavailable','Graph read cancelled');
   if(performance.now()>=deadline)fail('limit-exceeded','Graph read time budget exceeded');
  };
  let calls=0,bytes=0;const identities=new Map();
  const before=()=>{check();if(++calls>domainGraphLimits.readCalls)fail('limit-exceeded','Graph read count exceeded');};
  const readLedger=Object.freeze({
   async read(id){
    before();const item=await ledger.read(id);check();
    const c=item?.row?.data?.candidate,r=item?.row?.data?.ruling;
    if(!Buffer.isBuffer(item?.bytes)||item.bytes.length>1048576
     ||item.row.recordId!==id||c?.recordId!==id||c.rightsDecision!=='PERMITTED'
     ||!['ADMITTED','ADMITTED_WITH_CONDITIONS'].includes(r?.outcome)
     ||c.provenance.artifactDigest!==sha(item.bytes))
     fail('unavailable','Original admitted graph evidence is unavailable');
    const rowBytes=Buffer.byteLength(jsonWire(item.row));
    if(rowBytes>131072)fail('limit-exceeded','Graph record metadata budget exceeded');
    bytes+=item.bytes.length+rowBytes;
    if(bytes>domainGraphLimits.inputBytes)fail('limit-exceeded','Graph read bytes exceeded');
    const observed=identity(item),prior=identities.get(id);
    if(prior!==undefined&&prior!==observed)fail('unavailable','Retained evidence changed during the read');
    identities.set(id,observed);
    if(identities.size>domainGraphLimits.records)fail('limit-exceeded','Graph evidence record budget exceeded');
    return item;
   },
   async list(){
    before();const rows=await ledger.list();check();
    if(!Array.isArray(rows)||rows.length>domainGraphLimits.inventoryRows)
     fail('limit-exceeded','Graph policy inventory exceeded');
    bytes+=Buffer.byteLength(jsonWire(rows));
    if(bytes>domainGraphLimits.inputBytes)fail('limit-exceeded','Graph read bytes exceeded');
    return rows;
   },
  });
  try{check();return await fn({ledger:readLedger,signal,deadline,check,identities});}
  finally{clearTimeout(timer);active--;}
 } async function view(read,state){
  const {pin,args}=state,result=await authorizeProjection(Object.freeze({product:pin.product,projectionRef:pin.projectionRef,purpose:pin.purpose,cutoff:args.cutoff}),{signal:read.signal,deadline:read.deadline},read.ledger);
  read.check();exact(result,['inputCutoff','authorization']);if(result.inputCutoff!==pin.inputCutoff)fail('unavailable','Graph and projection input cutoffs differ');
  const item=await read.ledger.read(pin.projectionRef),m=metadata(item),d=value(item);available(item,args.cutoff);
  if(item.row.predicate!=='wls:recorded-projection'||m.product!==pin.product||m.purpose!==pin.purpose||m.inputCutoff!==pin.inputCutoff||d.product!==pin.product||d.inputCutoff!==pin.inputCutoff||!['wls.recorded-projection.v2','wls.recorded-projection.v3'].includes(d.schema))fail('unavailable','Original graph projection binding failed');
  return deliveryPermit(result.authorization);
 }
 async function closure(read,state){
  const {pin,args}=state,records=new Map(),visiting=new Set(),edges=[],rows=[],qualifiedRaw=new Set(),unboundRaw=new Set();
  async function visit(id,depth=0){
   read.check();if(depth>domainGraphLimits.depth||visiting.has(id))fail('unavailable','Graph dependency depth or cycle refused');if(records.has(id))return;
   visiting.add(id);const item=await read.ledger.read(id),m=metadata(item);available(item,args.cutoff);
   if(m.inputRefs!==undefined)refs(m.inputRefs,128);
   const binding=m.accessBinding;
   if(!internal.has(item.row.predicate)&&!binding)fail('rights-blocked','Graph dependency requires an explicit access binding');
   if(binding){exact(binding,['qualificationRef','sourceId']);text(binding.qualificationRef);text(binding.sourceId);}
   if(item.row.predicate==='wls:collector-document'){
    const c=m.capture;if(!c||c.artifactDigest!==sha(item.bytes)||typeof c.sourceId!=='string'||!c.sourceId||parseTime(c.receivedAt)>parseTime(args.cutoff)||binding&&binding.sourceId!==c.sourceId)fail('rights-blocked','Graph source capture binding failed');
    if(!binding)unboundRaw.add(id);
   }
   const inputs=dependencies(item);for(const ref of inputs){
    await visit(ref,depth+1);if(edges.length>=8192)fail('limit-exceeded','Graph dependency count exceeded');
    edges.push({from:id,to:ref,role:'document-input'});
   }
   if(item.row.predicate==='wls:review-decision'){
    const review=readDecision(item);
    for(const ref of review.evidenceRefs)available(records.get(ref),review.inputCutoff);
    for(const ref of review.supersedesRefs){
     const previous=records.get(ref),original=readDecision(previous);available(previous,review.inputCutoff);
     if(original.kind!==review.kind||original.scopeKey!==review.scopeKey)fail('unavailable','Graph review dependency scope failed');
    }
   }
   if(binding){
    const policy=records.get(binding.qualificationRef),q=policy&&value(policy);
    if(policy?.row.predicate!=='wls:rights-qualification'||!Array.isArray(q.recordRefs)||!q.recordRefs.includes(id)||!permitsPurposes(q,[pin.purpose]))fail('rights-blocked','Graph record qualification membership failed');
    for(const action of ['access','retention','transformation','internal-display']){
     if(!eligible(q,binding.sourceId,pin.product,action,parseTime(args.cutoff)))fail('rights-blocked','Graph historical source permission unavailable');
     const terms=records.get(q.gates[action].reviewedTermsRef);if(terms?.row.predicate!=='wls:source-terms')fail('rights-blocked','Graph reviewed terms unavailable');
    }
    rows.push({qualificationRef:binding.qualificationRef,sourceId:binding.sourceId,requiredActions:['access'],requiredPurposes:[pin.purpose]});
   }
   if(item.row.predicate==='wls:normalized-source-rows'){
    const policy=records.get(m.qualificationRecordRef),q=policy&&value(policy);
    if(policy?.row.predicate!=='wls:rights-qualification'
     ||!eligible(q,m.sourceId,pin.product,'access',parseTime(args.cutoff))
     ||!eligible(q,m.sourceId,pin.product,'access',Date.now())
     ||records.get(q.gates.access.reviewedTermsRef)?.row.predicate!=='wls:source-terms')
     fail('rights-blocked','Normalized graph source access is unavailable');
    try{await resolveSourceRows(read.ledger,[id],{cutoff:args.cutoff,product:pin.product,purpose:pin.purpose,signal:read.signal,deadline:read.deadline});}
    catch(error){read.check();if(/^(SOURCE_RIGHTS|CURRENT_ACCESS)/.test(error.message))fail('rights-blocked','Normalized graph source permission is unavailable');throw error;}
    qualifiedRaw.add(m.rawRecordRef);rows.push({qualificationRef:m.qualificationRecordRef,sourceId:m.sourceId,requiredActions:['access'],requiredPurposes:[pin.purpose]});
   }
   visiting.delete(id);records.set(id,item);
  }
  for(const ref of [...pin.nodeRefs,...pin.relationRefs,...pin.reviewRefs])await visit(ref);
  if([...unboundRaw].some(ref=>!qualifiedRaw.has(ref)))fail('rights-blocked','Graph source has no independently qualified binding');
  return {records,rows,edges:edges.sort((a,b)=>(a.from+'\0'+a.to).localeCompare(b.from+'\0'+b.to))};
 }
 function graph(state,retained){
  const {pin,args}=state,{records}=retained;
  const nodes=pin.nodeRefs.map(ref=>{
   const item=records.get(ref),v=value(item);exact(v,['schema','node_type','text','effective_from','effective_to']);
   if(item.row.predicate!=='wls:retrieval-node'||v.schema!=='wls.retrieval-domain-node.v1'||!metadata(item).inputRefs?.length)fail('unavailable','Original graph node contract failed');
   text(v.node_type);text(v.text,4096);interval(v.effective_from,v.effective_to);
   return {...descriptor(item),nodeType:v.node_type,text:v.text,effectiveFrom:v.effective_from,effectiveTo:v.effective_to};
  });
  const relations=pin.relationRefs.map(ref=>{
   const item=records.get(ref),v=value(item);exact(v,['schema','source_ref','target_ref','relation_type','effective_from','effective_to']);
   if(item.row.predicate!=='wls:retrieval-relation'||v.schema!=='wls.retrieval-domain-relation.v1'||![v.source_ref,v.target_ref].every(r=>pin.nodeRefs.includes(r)&&metadata(item).inputRefs?.includes(r)))fail('unavailable','Original graph relationship endpoints failed');
   text(v.relation_type);interval(v.effective_from,v.effective_to);
   return {...descriptor(item),sourceRef:v.source_ref,targetRef:v.target_ref,relationType:v.relation_type,effectiveFrom:v.effective_from,effectiveTo:v.effective_to,inferenceBasis:'not-recorded',reviewRefs:[]};
  });
  const reviewHistory=pin.reviewRefs.map(ref=>{
   const item=records.get(ref),d=readDecision(item);
   if(d.kind!=='relationship')fail('unavailable','Graph review kind is unavailable');
   text(d.scopeKey);text(d.authority);text(d.reason,4096);
   for(const input of d.evidenceRefs)available(records.get(input),d.inputCutoff);
   for(const previous of d.supersedesRefs){
    const original=records.get(previous),p=readDecision(original);available(original,d.inputCutoff);
    if(p.kind!==d.kind||p.scopeKey!==d.scopeKey)fail('unavailable','Original graph review predecessor scope failed');
   }
   const linked=relations.filter(e=>d.evidenceRefs.includes(e.id)&&d.value.subjectId===e.sourceRef&&d.value.objectId===e.targetRef&&d.value.relationship===e.relationType);
   if(!linked.length)fail('unavailable','Graph review does not bind exact original endpoints, type and evidence');
   for(const edge of linked)edge.reviewRefs.push(ref);
   return {...descriptor(item),scopeKey:d.scopeKey,status:d.status,authority:d.authority,reason:d.reason,authoredAt:d.authoredAt,inputCutoff:d.inputCutoff,effectiveFrom:d.effectiveFrom,effectiveTo:d.effectiveTo,evidenceRefs:d.evidenceRefs,supersedesRefs:d.supersedesRefs,relationRefs:linked.map(e=>e.id),physicalTruthAttested:false};
  });
  return {schema:'wls.domain-graph.v1',product:pin.product,projectionRef:pin.projectionRef,purpose:pin.purpose,inputCutoff:pin.inputCutoff,cutoff:args.cutoff,
   association:'owner-configured',timeMode:'system-available-as-of',effectiveAt:null,activeAdjudication:'not-evaluated',nodes,relations,reviewHistory,
   records:[...records.values()].map(descriptor),dependencies:retained.edges,limitations:[...limitations],limits:domainGraphLimits};
 }
 function detail(state,retained){
  const item=retained.records.get(state.args.ref);if(!item)fail('unavailable','Record is outside the original graph closure');
  let content={encoding:null,value:null,complete:false,byteLength:item.bytes.length,reason:'Original content exceeds the bounded inspector; its exact identity remains available.'};
  if(item.bytes.length<=domainGraphLimits.detailBytes){
   let decoded;try{decoded=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(item.bytes);}catch{}
   const utf8=decoded!==undefined&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(decoded);
   content={encoding:utf8?'utf-8':'hex',value:utf8?decoded:item.bytes.toString('hex'),complete:true,byteLength:item.bytes.length,reason:null};
  }
  return {schema:'wls.domain-graph-record.v1',product:state.pin.product,projectionRef:state.pin.projectionRef,purpose:state.pin.purpose,inputCutoff:state.pin.inputCutoff,cutoff:state.args.cutoff,
   association:'owner-configured',record:descriptor(item),content,limitations:[...limitations],limits:domainGraphLimits};
 }
 async function fence(read,state,fingerprints,rows,epoch,permits=[]){
  permits=[...permits,await view(read,state)];
  try{permits.push(await checkServing(read.ledger,epoch,rows,state.pin.product));}
  catch(error){read.check();if(error instanceof QueryError)throw error;fail('rights-blocked','Current graph source permission is unavailable or changed');}
  for(const [ref,expected] of fingerprints)if(identity(await read.ledger.read(ref))!==expected)fail('unavailable','Original graph evidence changed');
  if(await policyEpoch(read.ledger)!==epoch)fail('rights-blocked','Graph policy changed');read.check();return deliveryPermit(...permits);
 }
 return Object.freeze({
  has(v){return deliveries.has(v);},
  async context(args,options={}){
   const state=scope(args);return work(options,async read=>{
    const epoch=await policyEpoch(read.ledger),initial=await view(read,state),retained=await closure(read,state);
    const full=graph(state,retained),result=freeze(args.ref===undefined?full:detail(state,retained));
    if(Buffer.byteLength(jsonWire(result))>domainGraphLimits.outputBytes)fail('limit-exceeded','Graph response byte budget exceeded');
    await fence(read,state,[...read.identities],retained.rows,epoch,[initial]);
    deliveries.set(result,{state,fingerprints:[...read.identities],rows:freeze(clone(retained.rows)),epoch,responseDigest:digest(result)});return result;
   });
  },
  async authorizeDelivery(result,options={}){
   const saved=deliveries.get(result);if(!saved||digest(result)!==saved.responseDigest)fail('rights-blocked','Original graph response required');
   return work(options,read=>fence(read,saved.state,saved.fingerprints,saved.rows,saved.epoch));
  },
 });
}
