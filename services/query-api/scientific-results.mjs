/** Owner-pinned scientific evidence reads. No execution, admission or inferred linkage. */
import {performance} from 'node:perf_hooks';
import {digest,parseStrict} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {inspectBenchRetained} from '../pipeline/bench.mjs';
import {inspectAffineRetained} from '../pipeline/affine.mjs';
import {assertGuard} from '../pipeline/lineage.mjs';
import {policyEpoch} from '../pipeline/access.mjs';
import {deliveryPermit} from '../pipeline/delivery-permit.mjs';
import {parseTime,QueryError} from './query.mjs';

export const scientificReadLimits=Object.freeze({
 pins:16,occurrencesPerPin:8,totalOccurrences:64,pinBytes:32768,
 readCalls:2048,records:256,inputBytes:16777216,inventoryRows:10000,
 outputBytes:1048576,wallMs:8000,concurrency:2,
});
const products=['materials','corridor','procurement'];
const occurrencePattern=/^wls:ncp:execution-[0-9a-f]{32}$/;
const inspectors=Object.freeze({
 'wls.retained-bench.v1':inspectBenchRetained,
 'wls.retained-affine.v1':inspectAffineRetained,
});
const limitations=Object.freeze([
 'The association is an explicit owner configuration, not proof of mathematical derivation from the product projection.',
 'Original native receipts retain their own numerical policies, unavailable metrics and caller-only assertions. Computation does not establish physical validity.',
 'Only admitted pinned occurrences are shown. This read does not execute, replay, admit, cancel or recover an unadmitted attempt.',
 'Payloads are parsed JSON views; native digests refer to the retained original bytes and native serialization.',
]);
const fail=(code,message)=>{throw new QueryError(code,message);};
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function exact(v,required,optional=[]){
 if(!plain(v)||required.some(k=>!Object.hasOwn(v,k))
  ||Reflect.ownKeys(v).some(k=>typeof k!=='string'||!required.includes(k)&&!optional.includes(k)
   ||!('value' in Object.getOwnPropertyDescriptor(v,k))))
  fail('malformed','Closed scientific read contract required');
}
function text(v){
 if(typeof v!=='string'||!v.trim()||!v.isWellFormed()||v.includes('\0')||Buffer.byteLength(v)>256)
  fail('malformed','Bounded scientific read scope required');
}
function freeze(v){
 if(v&&typeof v==='object'){for(const item of Object.values(v))freeze(item);Object.freeze(v);}
 return v;
}
const clone=v=>parseStrict(jsonWire(v));
const metadata=item=>item.row.data.candidate.assertion.metadata;
const identity=item=>digest({row:item.row,bytes:sha(item.bytes)});
const key=scope=>digest({product:scope.product,projectionRef:scope.projectionRef});
function available(item,cutoff){
 const c=item.row.data.candidate,r=item.row.data.ruling;
 if(Math.max(parseTime(c.knownAt),parseTime(r.ruledAt))>parseTime(cutoff)
  ||parseTime(c.provenance.capturedAt)>Math.min(parseTime(c.knownAt),parseTime(r.ruledAt)))
  fail('unavailable','Scientific evidence was unavailable at this cutoff');
}

/**
 * Trusted constructor only. The projection callback must verify this reader's
 * pinned product/projection/purpose and current source permissions using the
 * supplied bounded Ledger; it returns {inputCutoff, authorization:{validUntil}}.
 * Neither pins nor callbacks are accepted as request arguments.
 */
export function createRetainedScientificResults(ledger,{pins=[],authorizeProjection}={}){
 if(typeof authorizeProjection!=='function')fail('unavailable','Trusted projection authorization required');
 if(!Array.isArray(pins)||pins.length>scientificReadLimits.pins
  ||Buffer.byteLength(jsonWire(pins))>scientificReadLimits.pinBytes)
  fail('malformed','Bounded owner scientific pins required');
 const configured=new Map(),deliveries=new WeakMap();let total=0,active=0;
 for(const p of pins){
  exact(p,['product','projectionRef','purpose','inputCutoff','occurrenceRefs']);
  for(const v of [p.projectionRef,p.purpose,p.inputCutoff])text(v);
  if(!products.includes(p.product)||parseTime(p.inputCutoff)>Date.now()
   ||!Array.isArray(p.occurrenceRefs)||p.occurrenceRefs.length>scientificReadLimits.occurrencesPerPin
   ||p.occurrenceRefs.some(ref=>typeof ref!=='string'||!occurrencePattern.test(ref))
   ||new Set(p.occurrenceRefs).size!==p.occurrenceRefs.length)
   fail('malformed','Exact bounded scientific occurrence pins required');
  total+=p.occurrenceRefs.length;
  if(total>scientificReadLimits.totalOccurrences||configured.has(key(p)))
   fail('malformed','Duplicate or excessive scientific pin scope');
  configured.set(key(p),freeze(clone(p)));
 }
 function scope(args){
  exact(args,['product','projectionRef','cutoff'],['ref']);
  text(args.projectionRef);text(args.cutoff);
  if(!products.includes(args.product)||parseTime(args.cutoff)>Date.now())
   fail('malformed','Known product and nonfuture view cutoff required');
  const pin=configured.get(key(args));
  if(!pin||parseTime(args.cutoff)<parseTime(pin.inputCutoff)
   ||args.ref!==undefined&&!pin.occurrenceRefs.includes(args.ref))
   fail('unavailable','Scientific result is outside the owner-pinned projection scope');
  return {pin,args:freeze(clone(args))};
 }
 async function work(options,fn){
  exact(options,[],['signal','deadline']);
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal)
   ||options.deadline!==undefined&&(!Number.isFinite(options.deadline)||options.deadline<0))
   fail('malformed','Host signal and monotonic scientific read deadline required');
  if(active>=scientificReadLimits.concurrency)fail('limit-exceeded','Scientific read capacity exceeded');
  active++;
  const deadline=Math.min(options.deadline??Infinity,performance.now()+scientificReadLimits.wallMs);
  const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
  const timer=setTimeout(()=>controller.abort(),Math.max(1,Math.ceil(deadline-performance.now())));
  timer.unref?.();
  const check=()=>{
   if(signal.aborted)fail('unavailable','Scientific read cancelled');
   if(performance.now()>=deadline)fail('limit-exceeded','Scientific read time budget exceeded');
  };
  let calls=0,bytes=0;const identities=new Map();
  const before=()=>{check();if(++calls>scientificReadLimits.readCalls)fail('limit-exceeded','Scientific read count exceeded');};
  const readLedger=Object.freeze({
   async read(id){
    before();const item=await ledger.read(id);check();
    const c=item?.row?.data?.candidate,r=item?.row?.data?.ruling;
    if(!Buffer.isBuffer(item?.bytes)||item.bytes.length>1048576
     ||item.row.recordId!==id||c?.recordId!==id||c.rightsDecision!=='PERMITTED'
     ||!['ADMITTED','ADMITTED_WITH_CONDITIONS'].includes(r?.outcome)
     ||c.provenance.artifactDigest!==sha(item.bytes))
     fail('unavailable','Original admitted scientific evidence is unavailable');
    const rowBytes=Buffer.byteLength(jsonWire(item.row));
    if(rowBytes>131072)fail('limit-exceeded','Scientific record metadata budget exceeded');
    bytes+=item.bytes.length+rowBytes;
    if(bytes>scientificReadLimits.inputBytes)fail('limit-exceeded','Scientific read bytes exceeded');
    const observed=identity(item),prior=identities.get(id);
    if(prior!==undefined&&prior!==observed)fail('unavailable','Retained evidence changed during the read');
    identities.set(id,observed);
    if(identities.size>scientificReadLimits.records)fail('limit-exceeded','Scientific evidence record budget exceeded');
    return item;
   },
   async list(){
    before();const rows=await ledger.list();check();
    if(!Array.isArray(rows)||rows.length>scientificReadLimits.inventoryRows)
     fail('limit-exceeded','Scientific policy inventory exceeded');
    bytes+=Buffer.byteLength(jsonWire(rows));
    if(bytes>scientificReadLimits.inputBytes)fail('limit-exceeded','Scientific read bytes exceeded');
    return rows;
   },
  });
  try{check();return await fn({ledger:readLedger,signal,deadline,check,identities});}
  finally{clearTimeout(timer);active--;}
 }
 async function view(read,state){
  const {pin,args}=state;
  const result=await authorizeProjection(Object.freeze({
   product:pin.product,projectionRef:pin.projectionRef,purpose:pin.purpose,cutoff:args.cutoff,
  }),{signal:read.signal,deadline:read.deadline},read.ledger);
  read.check();exact(result,['inputCutoff','authorization']);
  if(result.inputCutoff!==pin.inputCutoff)fail('unavailable','Scientific and projection input cutoffs differ');
  const item=await read.ledger.read(pin.projectionRef),m=metadata(item);
  available(item,args.cutoff);
  const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(item.bytes),d=parseStrict(raw);
  if(item.row.predicate!=='wls:recorded-projection'||m.product!==pin.product||m.purpose!==pin.purpose
   ||m.inputCutoff!==pin.inputCutoff||d.product!==pin.product||d.inputCutoff!==pin.inputCutoff
   ||!['wls.recorded-projection.v2','wls.recorded-projection.v3'].includes(d.schema))
   fail('unavailable','Original projection scope binding failed');
  return deliveryPermit(result.authorization);
 }
 async function fence(read,state,identities,guards,epoch,permits=[]){
  permits=[...permits,await view(read,state)];
  for(const guard of guards){
   try{permits.push(await assertGuard(read.ledger,guard));}
   catch(error){
    read.check();
    if(error instanceof QueryError)throw error;
    fail('rights-blocked','Current scientific source permission is unavailable or changed');
   }
   read.check();
  }
  for(const [ref,expected] of identities){
   if(identity(await read.ledger.read(ref))!==expected)
    fail('unavailable','Original scientific read evidence changed');
  }
  // All view/source policy reads belong to one epoch; scheduled activation and
  // expiries are additionally bounded by the minimum finite permit horizon.
  if(await policyEpoch(read.ledger)!==epoch)fail('rights-blocked','Scientific read policy changed');
  read.check();return deliveryPermit(...permits);
 }
 return Object.freeze({
  has(value){return deliveries.has(value);},
  async context(args,options={}){
   const state=scope(args);
   return work(options,async read=>{
    const epoch=await policyEpoch(read.ledger),initial=await view(read,state),guards=[],permits=[initial],entries=[];
    const selected=state.args.ref===undefined?state.pin.occurrenceRefs:[state.args.ref];
    for(const ref of selected){
     const item=await read.ledger.read(ref),m=metadata(item);available(item,state.args.cutoff);
     const inspect=Object.hasOwn(inspectors,m.profile)?inspectors[m.profile]:null;
     if(item.row.predicate!=='wls:ncp-occurrence'||typeof inspect!=='function'
      ||m.product!==state.pin.product||m.purpose!==state.pin.purpose||m.cutoff!==state.pin.inputCutoff
      ||!Array.isArray(m.inputRefs)||m.inputRefs.length!==1)
      fail('unavailable','Pinned scientific occurrence scope failed');
     let reopened;
     try{
      reopened=await inspect(read.ledger,{
       inputRef:m.inputRefs[0],resultRef:ref,product:state.pin.product,purpose:state.pin.purpose,
       cutoff:state.pin.inputCutoff,viewCutoff:state.args.cutoff,signal:read.signal,
       authorizeRead:()=>{read.check();return deliveryPermit(initial);},
      });
     }catch(error){
      read.check();
      if(/CURRENT_ACCESS|SOURCE_RIGHTS|HISTORICAL_RIGHTS|RIGHTS_SCOPE/.test(error.message))
       fail('rights-blocked','Current scientific source permission is unavailable or changed');
      throw error;
     }
     read.check();
     if(reopened.artifactDigest!==sha(item.bytes))fail('unavailable','Original occurrence identity changed');
     guards.push(freeze(clone(reopened.sourceGuard)));permits.push(reopened.authorization);
     const {execution,result}=reopened.occurrence,c=item.row.data.candidate;
     const native=result?.data.nativeOutput??null;
     const entry={
      occurrenceRef:ref,occurrenceDigest:sha(item.bytes),profile:m.profile,
      inputRef:m.inputRefs[0],operationId:execution.operation_id,
      executionId:execution.execution_id,executionDigest:execution.record_digest,
      nativeStatus:execution.status,disposition:reopened.disposition,
      scientificStatus:m.profile==='wls.retained-affine.v1'?native?.status??null:null,
      resultRef:result?.result_id??null,resultDigest:result?.record_digest??null,
      nativeReceiptRef:m.profile==='wls.retained-affine.v1'?native?.result_id??null:native?.verification_id??null,
      createdAt:execution.created_at,availableAt:c.knownAt,admittedAt:item.row.data.ruling.ruledAt,
     };
     if(state.args.ref!==undefined)Object.assign(entry,{
      parameters:execution.parameters,output:native,refusal:execution.refusal??null,
      workerReceipt:result?.data.worker??null,physicalAcceptance:'not-established',
     });
     entries.push(entry);
    }
    const value=freeze({
     schema:state.args.ref===undefined?'wls.scientific-result-history.v1':'wls.scientific-result-detail.v1',
     product:state.pin.product,projectionRef:state.pin.projectionRef,purpose:state.pin.purpose,
     cutoff:state.args.cutoff,inputCutoff:state.pin.inputCutoff,association:'owner-configured',
     ...(state.args.ref===undefined?{entries}: {entry:entries[0]}),
     limitations:[...limitations],limits:scientificReadLimits,
    });
    if(Buffer.byteLength(jsonWire(value))>scientificReadLimits.outputBytes)
     fail('limit-exceeded','Scientific response byte budget exceeded');
    await fence(read,state,[...read.identities],guards,epoch,permits);
    deliveries.set(value,{state,identities:[...read.identities],guards,epoch,responseDigest:digest(value)});
    return value;
   });
  },
  async authorizeDelivery(value,options={}){
   const saved=deliveries.get(value);
   if(!saved||digest(value)!==saved.responseDigest)fail('rights-blocked','Original scientific read result required');
   return work(options,read=>fence(read,saved.state,saved.identities,saved.guards,saved.epoch));
  },
 });
}
