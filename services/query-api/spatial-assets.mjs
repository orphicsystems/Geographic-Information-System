/** Read-only owner-pinned original-source resolution. The trusted view callback
 * recognizes original recordedReader authorization keys; no analysis or admission. */
import {performance} from 'node:perf_hooks';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {validateAssetDescriptor} from '../../contracts/map-workbench/assets.ts';
import {parseTime,QueryError} from './query.mjs';
import {assertGuard} from '../pipeline/lineage.mjs';
import {reopenRetainedSpatialSource,resolveRetainedSpatialSource} from '../pipeline/spatial-source.mjs';

export const spatialAssetReadLimits=Object.freeze({
 pins:16,occurrencesPerPin:16,totalPinnedOccurrences:128,pinBytes:32768,
 sourceBytes:32768,descriptorBytes:8192,sourceGuardRows:64,qualificationRecords:32,
 readCalls:256,inputBytes:8388608,inventoryRows:10000,wallMs:3000,concurrency:2,
});
const PRODUCTS=new Set(['materials','corridor','procurement']);
const OCCURRENCE=/^wls:ncp:execution-[0-9a-f]{32}$/;
const POINT_OPERATIONS=new Set(['wls.geo.inspect-source.v1','wls.geo.read-features.v1']);
const RASTER_OPERATION='wls.geo.read-raster-window.v1';
const LIMITATIONS=Object.freeze([
 'Delivers the complete original source; selection metadata describes the retained computation.',
 'Retention, hashes and completed computation do not establish physical truth.',
]);
const fail=(code,message)=>{throw new QueryError(code,message);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function exact(value,required,optional=[]){
 if(!object(value)||required.some(k=>!Object.hasOwn(value,k))
  ||Object.keys(value).some(k=>!required.includes(k)&&!optional.includes(k))
  ||Object.values(Object.getOwnPropertyDescriptors(value)).some(d=>!('value' in d)))
  fail('malformed','Closed spatial asset contract required');
 return value;
}
function text(value,max=256){
 if(typeof value!=='string'||!value.trim()||!value.isWellFormed()
  ||value.includes('\0')||Buffer.byteLength(value)>max)
  fail('malformed','Bounded spatial asset reference required');
 return value;
}
function freeze(value){
 if(value&&typeof value==='object'){
  for(const child of Object.values(value))freeze(child);
  Object.freeze(value);
 }
 return value;
}
const clone=value=>parseStrict(jsonWire(value));
const metadata=item=>item.row.data.candidate.assertion.metadata;
function document(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>1048576)
  fail('unavailable','Retained document bytes unavailable');
 return parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
}
function emptyKey(value){
 return object(value)&&Object.isFrozen(value)&&Reflect.ownKeys(value).length===0;
}
function projectionScope(value){
 exact(value,['product','cutoff','projectionId','projectionRef','dataMode']);
 if(!PRODUCTS.has(value.product)||value.dataMode!=='recorded')
  fail('unavailable','Only a recorded projection can bind this asset');
 text(value.projectionId);text(value.projectionRef);text(value.cutoff,64);parseTime(value.cutoff);
 return value;
}
function checkedScope(input){
 exact(input,['purpose','projection','comparison']);text(input.purpose);
 const primary=projectionScope(input.projection);
 if(input.comparison!==null&&projectionScope(input.comparison).product!==primary.product)
  fail('unavailable','Comparison product differs from the asset view');
 return freeze(clone(input));
}
function ownerPins(input){
 if(!Array.isArray(input)||input.length>spatialAssetReadLimits.pins
  ||Buffer.byteLength(jsonWire(input))>spatialAssetReadLimits.pinBytes)
  fail('malformed','Bounded owner spatial asset pins required');
 const pins=new Map();let total=0;
 for(const entry of input){
  exact(entry,['projectionRef','product','purpose'],['occurrenceRefs']);
  text(entry.projectionRef);text(entry.purpose);
  if(!PRODUCTS.has(entry.product))fail('malformed','Unknown owner asset product');
  const refs=entry.occurrenceRefs??[];
  if(!Array.isArray(refs)||refs.length>spatialAssetReadLimits.occurrencesPerPin
   ||refs.some(ref=>typeof ref!=='string'||!OCCURRENCE.test(ref))
   ||new Set(refs).size!==refs.length)
   fail('malformed','Exact bounded occurrence references required');
  total+=refs.length;
  if(total>spatialAssetReadLimits.totalPinnedOccurrences)
   fail('limit-exceeded','Owner asset reference budget exceeded');
  const key=digest({projectionRef:entry.projectionRef,product:entry.product,purpose:entry.purpose});
  if(pins.has(key))fail('malformed','Duplicate owner asset scope');
  pins.set(key,new Set(refs));
 }
 return pins;
}
function sourceClocks(item){
 const c=item.row.data.candidate;
 const clocks={publishedAt:c.sourceTime,capturedAt:c.provenance.capturedAt,
  availableAt:c.knownAt,admittedAt:item.row.data.ruling.ruledAt};
 for(const value of Object.values(clocks))parseTime(value);
 return clocks;
}
function available(item,cutoff){
 const clocks=sourceClocks(item);
 if(Math.max(parseTime(clocks.availableAt),parseTime(clocks.admittedAt))>parseTime(cutoff))
  fail('unavailable','Retained asset dependency was unavailable at this cutoff');
 return clocks;
}
function rowIdentity(item){
 return digest({id:item.row.recordId,kind:item.row.predicate,bytes:sha(item.bytes),
  metadata:metadata(item),clocks:sourceClocks(item)});
}
function compactGuard(guard){
 if(!object(guard)||typeof guard.epoch!=='string'||!PRODUCTS.has(guard.product)
  ||!Array.isArray(guard.rows)||guard.rows.length===0||guard.rows.length>128)
  fail('unavailable','Qualified source guard required');
 const rows=new Map();
 for(const row of guard.rows){
  text(row.qualificationRef);text(row.sourceId);
  const key=digest([row.qualificationRef,row.sourceId]),previous=rows.get(key);
  const requiredActions=[...new Set([...(previous?.requiredActions??[]),...(row.requiredActions??[])])].sort();
  const requiredPurposes=[...new Set([...(previous?.requiredPurposes??[]),...(row.requiredPurposes??[])])].sort();
  if(requiredActions.some(action=>action!=='access'))
   fail('unavailable','Explicit source access scope required');
  requiredPurposes.forEach(purpose=>text(purpose));
  rows.set(key,{qualificationRef:row.qualificationRef,sourceId:row.sourceId,requiredActions,requiredPurposes});
 }
 if(rows.size>spatialAssetReadLimits.sourceGuardRows)
  fail('limit-exceeded','Source guard budget exceeded');
 // closureGuard can emit a bare row for an unclassified dependency before the
 // source resolver appends its stronger purpose/access row. Merge before testing.
 if([...rows.values()].some(row=>row.requiredPurposes.length===0))
  fail('unavailable','Explicit source access purpose required');
 return freeze({epoch:guard.epoch,product:guard.product,rows:[...rows.values()]});
}
function horizon(value){
 exact(value,['validUntil']);
 if(!Number.isSafeInteger(value.validUntil)||value.validUntil<=Date.now())
  fail('rights-blocked','Current asset access has expired or is unavailable');
 return value.validUntil;
}

/**
 * Constructor-only trust boundary:
 *   pins: [{projectionRef,product,purpose,occurrenceRefs:[]}] (default empty)
 *   authorizeView(viewAuthorization,scope,{signal,deadline},readLedger) -> {validUntil}
 *
 * authorizeView must recognize its original empty key in recordedReader's
 * private deliveries map, bind the complete primary/comparison scope and check
 * both current projection guards. It must include expiries AND known scheduled
 * revocation activation times in the returned horizon. The internal fourth
 * argument is this operation's bounded Ledger reader; every view policy read
 * must use it so that source and view reads share one aggregate budget.
 * It is never supplied through browser/request options. No default is provided.
 */
export function createRetainedSpatialAssets(ledger,{pins=[],authorizeView}={}){
 if(typeof authorizeView!=='function')fail('unavailable','Trusted view authorization is required');
 const allowed=ownerPins(pins),grants=new WeakMap();
 let active=0;
 function pin(scope,ref){
  const p=scope.projection,key=digest({projectionRef:p.projectionRef,product:p.product,purpose:scope.purpose});
  if(typeof ref!=='string'||!OCCURRENCE.test(ref)||!allowed.get(key)?.has(ref))
   fail('unavailable','Asset is not pinned to this exact owner view scope');
 }
 function stateFor(scope,descriptor,authorization){
  const state=emptyKey(authorization)?grants.get(authorization):undefined;
  if(!state||state.scopeDigest!==digest(scope)
   ||Buffer.byteLength(jsonWire(descriptor))>spatialAssetReadLimits.descriptorBytes
   ||state.descriptorDigest!==digest(descriptor))
   fail('rights-blocked','Asset delivery is not bound to its original authorized read');
  pin(scope,state.occurrenceRef);
  return state;
 }
 async function work(options,fn){
  exact(options,[],['signal','deadline','maxBytes','viewAuthorization']);
  if(options.signal!==undefined&&!(options.signal instanceof AbortSignal))
   fail('malformed','Asset signal must be a host AbortSignal');
  if(options.deadline!==undefined&&(!Number.isFinite(options.deadline)||options.deadline<0))
   fail('malformed','Asset deadline must be monotonic');
  if(active>=spatialAssetReadLimits.concurrency)fail('limit-exceeded','Asset read concurrency exceeded');
  active++;
  const deadline=Math.min(options.deadline??Infinity,performance.now()+spatialAssetReadLimits.wallMs);
  const controller=new AbortController(),remaining=Math.max(1,Math.ceil(deadline-performance.now()));
  const timer=setTimeout(()=>controller.abort(),remaining);timer.unref?.();
  const signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
  const check=()=>{
   if(signal.aborted)fail('unavailable','Asset read cancelled');
   if(performance.now()>=deadline)fail('limit-exceeded','Asset read time budget exceeded');
  };
  let calls=0,totalBytes=0;
  const readLedger=Object.freeze({
   async read(id){
    check();
    if(++calls>spatialAssetReadLimits.readCalls)fail('limit-exceeded','Asset read count budget exceeded');
    const item=await ledger.read(id);check();
    if(!Buffer.isBuffer(item.bytes)||item.row.recordId!==id
     ||sha(item.bytes)!==item.row.data.candidate.provenance.artifactDigest)
     fail('unavailable','Original retained byte binding failed');
    totalBytes+=item.bytes.length;
    if(totalBytes>spatialAssetReadLimits.inputBytes)fail('limit-exceeded','Asset read byte budget exceeded');
    // Existing policy helpers decode through toString; reject malformed original
    // UTF-8 first so that replacement characters cannot alter permission scope.
    if(['wls:rights-qualification','wls:rights-revocation'].includes(item.row.predicate))
     document(item.bytes);
    return item;
   },
   async list(){
    check();
    if(++calls>spatialAssetReadLimits.readCalls)fail('limit-exceeded','Asset read count budget exceeded');
    const rows=await ledger.list();check();
    if(!Array.isArray(rows)||rows.length>spatialAssetReadLimits.inventoryRows)
     fail('limit-exceeded','Policy inventory budget exceeded');
    return rows;
   },
  });
  try{check();return await fn({ledger:readLedger,signal,deadline,check});}
  finally{clearTimeout(timer);active--;}
 }
 async function projectionRecord(read,scope,identity=null){
  const p=scope.projection,item=await read.ledger.read(p.projectionRef),m=metadata(item);
  available(item,p.cutoff);
  if(item.row.predicate!=='wls:recorded-projection'||m.product!==p.product||m.purpose!==scope.purpose)
   fail('unavailable','Exact projection product and purpose binding required');
  const d=document(item.bytes);
  if(!['wls.recorded-projection.v2','wls.recorded-projection.v3'].includes(d.schema)
   ||d.product!==p.product||d.inputCutoff!==m.inputCutoff
   ||parseTime(d.inputCutoff)>parseTime(p.cutoff))
   fail('unavailable','Retained projection scope unavailable');
  const actual=rowIdentity(item);
  if(identity!==null&&actual!==identity)fail('unavailable','Original projection binding changed');
  return actual;
 }
 async function sourceRecord(read,scope,state){
  const item=await read.ledger.read(state.sourceRef);
  available(item,state.inputCutoff);
  if(item.row.predicate!=='wls:scientific-artifact'
   ||item.bytes.length<1||item.bytes.length>spatialAssetReadLimits.sourceBytes
   ||metadata(item).purpose!==scope.purpose||rowIdentity(item)!==state.sourceIdentity)
   fail('unavailable','Original retained source is unavailable or changed');
  return item;
 }
 async function sourceFence(read,state){
  const checked=async()=>{
   read.check();
   let permit;
   try{permit=await assertGuard(read.ledger,state.sourceGuard);}
   catch(error){read.check();fail('rights-blocked','Current source access is unavailable or changed');}
   read.check();return horizon(permit);
  };
  const first=await checked();
  for(const ref of Object.keys(state.qualificationIdentities)){
   const item=await read.ledger.read(ref);
   if(item.row.predicate!=='wls:rights-qualification'
    ||rowIdentity(item)!==state.qualificationIdentities[ref])
    fail('rights-blocked','Original source qualification binding changed');
  }
  // Updated assertGuard/checkServing returns the minimum applicable expiry and
  // known scheduled revocation activation, after its final policy-epoch await.
  const validUntil=Math.min(first,await checked());
  if(validUntil<=Date.now())
   fail('rights-blocked','Current source access has expired or is revoked');
  return validUntil;
 }
 async function authorize(read,scope,state){
  const options={signal:read.signal,deadline:read.deadline};
  const firstView=horizon(await authorizeView(state.viewAuthorization,scope,options,read.ledger));read.check();
  await projectionRecord(read,scope,state.projectionIdentity);
  // Cache hits must not conceal deletion/corruption of the canonical retained
  // source. This at-most-32-KiB read verifies availability and original identity
  // without rerunning native receipt inspection or spatial computation.
  await sourceRecord(read,scope,state);
  const sourceUntil=await sourceFence(read,state);
  const finalView=horizon(await authorizeView(state.viewAuthorization,scope,options,read.ledger));read.check();
  // Protect source policy against changes during the view's final awaited read.
  let finalSource;
  try{finalSource=await assertGuard(read.ledger,state.sourceGuard);}
  catch(error){read.check();fail('rights-blocked','Source policy changed before delivery');}
  read.check();
  const validUntil=Math.min(firstView,sourceUntil,finalView,horizon(finalSource));
  if(validUntil<=Date.now())fail('rights-blocked','Asset authorization expired before delivery');
  return Object.freeze({validUntil});
 }
 return Object.freeze({
  async choices(inputScope,options={}){
   const scope=checkedScope(inputScope);
   exact(options,['viewAuthorization'],['signal','deadline']);
   if(!emptyKey(options.viewAuthorization))fail('rights-blocked','Original view authorization key required');
   return work(options,async read=>{
    const viewOptions={signal:read.signal,deadline:read.deadline};
    const first=horizon(await authorizeView(options.viewAuthorization,scope,viewOptions,read.ledger));
    read.check();await projectionRecord(read,scope);
    const p=scope.projection,key=digest({projectionRef:p.projectionRef,product:p.product,purpose:scope.purpose});
    // Constructor configuration authorizes association-count disclosure under
    // this exact view. These refs remain private to the trusted transport.
    // This is not source availability, permission, completion or inspection.
    const occurrenceRefs=[...(allowed.get(key)??[])];
    const last=horizon(await authorizeView(options.viewAuthorization,scope,viewOptions,read.ledger));
    read.check();const validUntil=Math.min(first,last);
    if(validUntil<=Date.now())fail('rights-blocked','Configured choice authorization expired');
    return freeze({scope,occurrenceRefs,validUntil});
   });
  },
  async resolve(inputScope,occurrenceRef,options={}){
   const scope=checkedScope(inputScope);pin(scope,occurrenceRef);
   exact(options,['viewAuthorization'],['signal','deadline']);
   if(!emptyKey(options.viewAuthorization))fail('rights-blocked','Original view authorization key required');
   return work(options,async read=>{
    const p=scope.projection,viewOptions={signal:read.signal,deadline:read.deadline};
    horizon(await authorizeView(options.viewAuthorization,scope,viewOptions,read.ledger));read.check();
    const projectionIdentity=await projectionRecord(read,scope);
    const retained=await read.ledger.read(occurrenceRef),m=metadata(retained);
    const executionClocks=available(retained,p.cutoff);
    if(retained.row.predicate!=='wls:ncp-occurrence'||m.product!==p.product
     ||m.purpose!==scope.purpose||parseTime(m.cutoff)>parseTime(p.cutoff))
     fail('unavailable','Occurrence is outside this retained view scope');
    // Only the existing strong read-only inspector runs here. No analysis or
    // source worker operation is invoked and no occurrence is admitted.
    const reopened=await reopenRetainedSpatialSource(read.ledger,
     {id:occurrenceRef,product:p.product,purpose:scope.purpose,signal:read.signal});
    read.check();
    if(reopened.status!=='completed'||reopened.disposition!=='completed'
     ||!reopened.occurrence.result||reopened.artifactDigest!==sha(retained.bytes))
     fail('unavailable','Only a completed original occurrence can bind an asset');
    const resolved=await resolveRetainedSpatialSource(read.ledger,
     {inputRef:m.requestRef,product:p.product,cutoff:m.cutoff,signal:read.signal});
    read.check();
    const request=await read.ledger.read(m.requestRef),source=await read.ledger.read(m.sourceRef);
    available(request,m.cutoff);const clocks=available(source,m.cutoff);
    if(request.row.predicate!=='wls:scientific-input'||source.row.predicate!=='wls:scientific-artifact'
     ||digest(document(request.bytes))!==digest(resolved.request)
     ||resolved.request.sourceRef!==m.sourceRef||resolved.request.purpose!==scope.purpose
     ||resolved.request.sourceDigest!==sha(source.bytes)||m.sourceDigest!==sha(source.bytes)
     ||reopened.profile!==resolved.profile||m.profile!==resolved.profile
     ||source.bytes.length<1||source.bytes.length>spatialAssetReadLimits.sourceBytes)
     fail('unavailable','Original request and source binding changed');
    const {execution,result}=reopened.occurrence;
    let spatial;
    if(POINT_OPERATIONS.has(resolved.request.operation)){
     spatial={kind:'points',sourceFeatureCount:resolved.facts.featureCount};
    }else if(resolved.request.operation===RASTER_OPERATION){
     const f=resolved.facts,t=f.transform;
     spatial={kind:'raster',dimensions:[f.width,f.height],bands:1,sampleType:'uint8',overviewLevel:0,
      sourceTransform:{originX:t.origin_x,originY:t.origin_y,pixelWidth:t.pixel_width,pixelHeight:t.pixel_height},
      resolutionUnit:'degree'};
    }else fail('unavailable','Unsupported retained source asset operation');
    const descriptor=validateAssetDescriptor({
     schema:'wls.retained-spatial-source-asset.v1',representation:'original-retained-source',
     source:{ref:m.sourceRef,digest:sha(source.bytes),byteLength:source.bytes.length,
      mediaType:metadata(source).mediaType,profile:resolved.profile,clocks,observationTime:null},
     request:{ref:m.requestRef,digest:sha(request.bytes),inputCutoff:m.cutoff,purpose:scope.purpose},
     execution:{occurrenceRef,occurrenceDigest:sha(retained.bytes),executionId:execution.execution_id,
      resultId:result.result_id,resultDigest:result.record_digest,operation:execution.operation_id,
      createdAt:execution.created_at,availableAt:executionClocks.availableAt,admittedAt:executionClocks.admittedAt},
     frame:{horizontalCrs:'EPSG:4326',axisOrder:'longitude,latitude',coordinateUnits:'degree',
      verticalDatum:null,transformation:null},
     spatial,selection:clone(resolved.request.parameters),limitations:[...LIMITATIONS],
    },scope);
    const sourceGuard=compactGuard(resolved.guard),qualificationIdentities=Object.create(null);
    const qualificationRefs=[...new Set(sourceGuard.rows.map(row=>row.qualificationRef))];
    if(qualificationRefs.length>spatialAssetReadLimits.qualificationRecords)
     fail('limit-exceeded','Source qualification budget exceeded');
    for(const ref of qualificationRefs){
     const item=await read.ledger.read(ref);
     if(item.row.predicate!=='wls:rights-qualification')fail('rights-blocked','Source qualification unavailable');
     qualificationIdentities[ref]=rowIdentity(item);
    }
    // Keep only small immutable guard/identity data. Do not close over resolved,
    // reopened, retained, request, source, payload, facts.expectedBand or buffers.
    const state=Object.freeze({
     scopeDigest:digest(scope),descriptorDigest:digest(descriptor),occurrenceRef,
     projectionIdentity,sourceRef:m.sourceRef,inputCutoff:m.cutoff,
     sourceIdentity:rowIdentity(source),sourceGuard,
     qualificationIdentities:freeze(qualificationIdentities),viewAuthorization:options.viewAuthorization,
    });
    await authorize(read,scope,state);read.check();
    const authorization=Object.freeze({});grants.set(authorization,state);
    return Object.freeze({descriptor,authorization});
   });
  },
  async authorize(inputScope,descriptor,authorization,options={}){
   exact(options,[],['signal','deadline']);
   const scope=checkedScope(inputScope),state=stateFor(scope,descriptor,authorization);
   return work(options,read=>authorize(read,scope,state));
  },
  async readBytes(inputScope,descriptor,authorization,options={}){
   exact(options,[],['signal','deadline','maxBytes']);
   const scope=checkedScope(inputScope),state=stateFor(scope,descriptor,authorization);
   if(!Number.isSafeInteger(options.maxBytes)||options.maxBytes<descriptor.source.byteLength
    ||options.maxBytes>spatialAssetReadLimits.sourceBytes)
    fail('limit-exceeded','Original source byte budget required');
   return work(options,async read=>{
    await authorize(read,scope,state);
    const source=await sourceRecord(read,scope,state);
    if(source.row.predicate!=='wls:scientific-artifact'||rowIdentity(source)!==state.sourceIdentity
     ||sha(source.bytes)!==descriptor.source.digest||source.bytes.length!==descriptor.source.byteLength
     ||metadata(source).mediaType!==descriptor.source.mediaType
     ||metadata(source).purpose!==scope.purpose
     ||digest(sourceClocks(source))!==digest(descriptor.source.clocks))
     fail('unavailable','Original source bytes or metadata changed');
    const bytes=Buffer.from(source.bytes);
    // Full original bytes, not a TIFF window, a GeoJSON field subset or a
    // recomputed output. The transport owns optional explicit byte slicing.
    const permit=await authorize(read,scope,state);read.check();
    if(permit.validUntil<=Date.now())fail('rights-blocked','Asset access expired before byte delivery');
    return bytes;
   });
  },
 });
}
