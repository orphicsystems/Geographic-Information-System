/** Original retained product results, scoped to one owner-pinned projection. */
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {pipelineCall} from '../pipeline/runtime.mjs';
import {policyEpoch} from '../pipeline/access.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
import {parseTime,QueryError} from './query.mjs';

export const productAnalysisLimits=Object.freeze({
 concurrency:2,wallMs:8000,readCalls:2048,records:256,inputBytes:16777216,
 recordBytes:1048576,metadataBytes:131072,inventoryRows:10000,sourceRows:2048,outputBytes:1048576,
});
const operations=Object.freeze({
 materials:'wls.material-exposure.v1',corridor:'wls.corridor-evidence.v1',
 procurement:'wls.procurement-revisions.v1',
});
const fail=(code,message)=>{throw new QueryError(code,message);};
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function exact(v,required,optional=[]){
 if(!plain(v)||required.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!required.includes(k)&&!optional.includes(k)
   ||!('value' in Object.getOwnPropertyDescriptor(v,k))))
  fail('malformed','Closed product analysis read contract required');
}
function text(v){
 if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')||Buffer.byteLength(v)>256)
  fail('malformed','Bounded product analysis scope required');
}
function freeze(v){
 if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}
 return v;
}
const identity=item=>digest({row:item.row,bytes:sha(item.bytes)});
const equal=(a,b)=>digest(a)===digest(b);
function available(item,cutoff){
 const c=item.row.data.candidate,r=item.row.data.ruling;
 if(Math.max(parseTime(c.knownAt),parseTime(r.ruledAt))>parseTime(cutoff))
  fail('unavailable','Product analysis evidence was unavailable at this cutoff');
}

/**
 * Trusted loadProjection resolves the pinned source rows/reviews and current
 * product permission using the supplied bounded Ledger. It returns
 * {document, rows, authorization}. It is never a request argument.
 */
export function createRetainedProductAnalysis(ledger,{projectionRefs,purpose,loadProjection}){
 if(typeof loadProjection!=='function'||!plain(projectionRefs))
  fail('unavailable','Trusted product projection loader required');
 const pins=Object.freeze({...projectionRefs}),deliveries=new WeakMap();let active=0;
 function scope(args){
  exact(args,['product','projectionRef','cutoff']);text(args.product);text(args.projectionRef);text(args.cutoff);
  parseTime(args.cutoff);
  if(!Object.hasOwn(operations,args.product)||pins[args.product]!==args.projectionRef)
   fail('unavailable','Analysis does not match the pinned product projection');
  return freeze({...args});
 }
 async function work(options,fn){
  exact(options,[],['signal','deadline']);
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal)
   ||options.deadline!==undefined&&(!Number.isFinite(options.deadline)||options.deadline<0))
   fail('malformed','Host signal and monotonic analysis deadline required');
  if(active>=productAnalysisLimits.concurrency)fail('limit-exceeded','Product analysis read capacity exceeded');
  active++;
  const deadline=Math.min(options.deadline??Infinity,performance.now()+productAnalysisLimits.wallMs);
  const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
  const timer=setTimeout(()=>controller.abort(),Math.max(1,Math.ceil(deadline-performance.now())));timer.unref?.();
  const check=()=>{
   if(signal.aborted)fail('unavailable','Product analysis read cancelled');
   if(performance.now()>=deadline)fail('limit-exceeded','Product analysis read time budget exceeded');
  };
  let calls=0,bytes=0;const identities=new Map();
  const before=()=>{check();if(++calls>productAnalysisLimits.readCalls)fail('limit-exceeded','Product analysis read count exceeded');};
  const readLedger=Object.freeze({
   async read(id){
    before();const item=await ledger.read(id);check();
    const c=item?.row?.data?.candidate,r=item?.row?.data?.ruling;
    if(!Buffer.isBuffer(item?.bytes)||item.bytes.length>productAnalysisLimits.recordBytes
     ||item.row.recordId!==id||c?.recordId!==id||c.rightsDecision!=='PERMITTED'
     ||!['ADMITTED','ADMITTED_WITH_CONDITIONS'].includes(r?.outcome)
     ||c.provenance.artifactDigest!==sha(item.bytes))
     fail('unavailable','Original admitted product evidence is unavailable');
    const rowBytes=Buffer.byteLength(jsonWire(item.row));
    if(rowBytes>productAnalysisLimits.metadataBytes)fail('limit-exceeded','Product analysis metadata budget exceeded');
    bytes+=item.bytes.length+rowBytes;
    if(bytes>productAnalysisLimits.inputBytes)fail('limit-exceeded','Product analysis input byte budget exceeded');
    const observed=identity(item),prior=identities.get(id);
    if(prior!==undefined&&prior!==observed)fail('unavailable','Product evidence changed during the read');
    identities.set(id,observed);
    if(identities.size>productAnalysisLimits.records)fail('limit-exceeded','Product analysis record budget exceeded');
    return item;
   },
   async list(){
    before();const rows=await ledger.list();check();
    if(!Array.isArray(rows)||rows.length>productAnalysisLimits.inventoryRows)
     fail('limit-exceeded','Product analysis policy inventory exceeded');
    bytes+=Buffer.byteLength(jsonWire(rows));
    if(bytes>productAnalysisLimits.inputBytes)fail('limit-exceeded','Product analysis input byte budget exceeded');
    return rows;
   },
  });
  try{check();return await fn({ledger:readLedger,signal,deadline,check,identities});}
  finally{clearTimeout(timer);active--;}
 }
 async function view(read,args){
  const loaded=await loadProjection(args,{signal:read.signal,deadline:read.deadline},read.ledger);
  read.check();exact(loaded,['document','rows','authorization']);
  const {document,rows}=loaded;
  const item=await read.ledger.read(args.projectionRef),m=item.row.data.candidate.assertion.metadata;
  available(item,args.cutoff);
  const original=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(item.bytes));
  if(item.row.predicate!=='wls:recorded-projection'||m.product!==args.product||m.purpose!==purpose
   ||!equal(original,document)||document.product!==args.product||m.inputCutoff!==document.inputCutoff
   ||!['wls.recorded-projection.v2','wls.recorded-projection.v3'].includes(document.schema)
   ||parseTime(document.inputCutoff)>parseTime(args.cutoff)||!Array.isArray(rows)||rows.length>productAnalysisLimits.sourceRows)
   fail('unavailable','Original analysis projection binding failed');
  return {...loaded,authorization:deliveryPermit(loaded.authorization)};
 }
 async function fence(read,args,identities,epoch,permits=[]){
  const current=await view(read,args);permits=[...permits,current.authorization];
  for(const [ref,want]of identities){
   if(identity(await read.ledger.read(ref))!==want)fail('unavailable','Original product analysis evidence changed');
  }
  if(await policyEpoch(read.ledger)!==epoch)fail('rights-blocked','Product analysis policy changed');
  read.check();return deliveryPermit(...permits);
 }
 return Object.freeze({
  has(value){return deliveries.has(value);},
  async context(args,options={}){
   args=scope(args);
   return work(options,async read=>{
    const epoch=await policyEpoch(read.ledger);
    const {document,rows,authorization}=await view(read,args);
    const item=await read.ledger.read(document.occurrenceRef),m=item.row.data.candidate.assertion.metadata;
    available(item,args.cutoff);
    const operation=operations[args.product],inputs=[...document.inputRefs,...(document.reviewDecisionRefs??[])];
    if(item.row.predicate!=='wls:ncp-occurrence'||m.product!==args.product||m.purpose!==purpose
     ||m.operation!==operation||m.cutoff!==document.inputCutoff
     ||!equal(m.sourceInputRefs??m.inputRefs,document.inputRefs)||!equal(m.inputRefs,inputs)
     ||!equal(m.reviewDecisionRefs??[],document.reviewDecisionRefs??[])
     ||!equal(m.reviewScopes??[],document.reviewScopes??[]))
     fail('unavailable','Original product analysis occurrence binding failed');
    read.check();
    const native=await pipelineCall({action:'inspect-product-occurrence'},{
     signal:read.signal,timeoutMs:Math.max(1,Math.floor(read.deadline-performance.now())),retainedOccurrence:item.bytes,
    });
    read.check();const {execution,result,recording}=native,payload=execution.parameters.payload;
    if(execution.status!=='completed'||!result||native.disposition!=='completed'
     ||document.occurrenceRef!=='wls:ncp:'+execution.execution_id
     ||execution.operation_id!==operation||result.operation_id!==operation
     ||execution.execution_id!==document.nativeExecutionId||m.nativeExecutionId!==execution.execution_id
     ||result.execution_id!==execution.execution_id||result.result_id!==document.nativeResultId
     ||result.record_digest!==document.nativeRecordDigest||m.nativeResultId!==result.result_id
     ||!equal(recording.metadata.provenance.artifactRefs,inputs)
     ||payload.cutoff!==document.inputCutoff||!equal(payload.records,rows)
     ||recording.metadata.wlsInputDigest!==digest(payload)||!equal(result.parameters,execution.parameters)
     ||!equal(result.data.nativeOutput,result.data.worker.output))
     fail('unavailable','Original native product analysis identity failed');
    const value=freeze({
     schema:'wls.analysis-context.v1',product:args.product,projectionRef:args.projectionRef,
     cutoff:args.cutoff,inputCutoff:document.inputCutoff,executionRef:document.occurrenceRef,
     resultRef:result.result_id,payload:result.data.nativeOutput,coverage:document.coverage,
     physicalAcceptance:'not-established',
    });
    if(Buffer.byteLength(jsonWire(value))>productAnalysisLimits.outputBytes)
     fail('limit-exceeded','Product analysis response budget exceeded');
    await fence(read,args,[...read.identities],epoch,[authorization]);
    deliveries.set(value,{args,identities:[...read.identities],epoch,responseDigest:digest(value)});
    return value;
   });
  },
  async authorizeDelivery(value,options={}){
   const saved=deliveries.get(value);
   if(!saved||digest(value)!==saved.responseDigest)fail('rights-blocked','Original product analysis response required');
   return work(options,read=>fence(read,saved.args,saved.identities,saved.epoch));
  },
 });
}
