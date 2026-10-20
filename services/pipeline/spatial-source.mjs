/**
 * Owner-only resolution of existing retained spatial operations. Source bytes,
 * parameters, frame and purpose come from admitted Ledger records. This module
 * creates neither a job journal nor an acquisition/browser entry point.
 * Original native bytes are inspected through the fixed read-only action.
 */
import {performance} from 'node:perf_hooks';
import {parseStrict,digest} from '../../contracts/codec.ts';
import {jsonWire} from '../../contracts/json-wire.ts';
import {sha} from '../../adapters/persistent-ledger.mjs';
import {recordClosure,closureGuard,assertGuard} from './lineage.mjs';
import {eligible,pipelineCall,pipelineBytes,retainDocument,requireExecutionAuthor} from './runtime.mjs';
import {boundedRead} from './read-budget.mjs';
import {parseTime} from '../query-api/query.mjs';

const POINT_OPERATIONS=new Set(['wls.geo.inspect-source.v1','wls.geo.read-features.v1']);
const RASTER_OPERATION='wls.geo.read-raster-window.v1';
const OPERATIONS=new Set([...POINT_OPERATIONS,RASTER_OPERATION]);
const PRODUCTS=new Set(['materials','corridor','procurement']);
const POLICY_KINDS=new Set(['wls:rights-qualification','wls:source-terms']);
const REQUEST_SCHEMA='wls.retained-spatial-request.v1';
const POINT_PROFILE='wls:retained-point-geojson-small.v1';
const TIFF_PROFILE='wls:retained-single-image-gray8-tiff-small.v1';
const PIPELINE_BYTES=1048576;
const HASH=/^sha256:[0-9a-f]{64}$/;
const EXECUTION_ID=/^execution-[0-9a-f]{32}$/;
const RESULT_ID=/^result-[0-9a-f]{32}$/;
export const retainedSpatialLimits=Object.freeze({
 sourceBytes:32768,requestBytes:8192,closureRecords:32,closureBytes:262144,
 features:16,properties:16,fields:8,idBytes:64,keyBytes:32,scalarBytes:64,
 sourceDimension:256,tileDimension:64,tiles:16,windowPixels:256,bands:1,
 pipelineRequestBytes:131072,nativeResultBytes:49152,readWallMs:5000,
});

const STRONG_NATIVE_INSPECT_ACTION='inspect-spatial-source-occurrence';

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function fields(v,required,optional=[]){
 return object(v)&&required.every(k=>Object.hasOwn(v,k))
  &&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
}
const equal=(a,b)=>digest(a)===digest(b);
function text(v,max,{empty=false,nul=false}={}){
 return typeof v==='string'&&v.isWellFormed()&&(empty||v.trim().length>0)
  &&Buffer.byteLength(v,'utf8')<=max&&(nul||!v.includes('\0'));
}
const reference=v=>text(v,256);
const references=(v,{empty=false,max=32}={})=>Array.isArray(v)
 &&(empty||v.length>0)&&v.length<=max&&v.every(reference)&&new Set(v).size===v.length;
const finite=v=>typeof v==='number'&&Number.isFinite(v)
 &&(!Number.isInteger(v)||Number.isSafeInteger(v));
// The shared Rust codec's safe_u64 excludes -0. Coordinates/scalars preserve it.
const nonnegativeInteger=v=>Number.isSafeInteger(v)&&v>=0&&!Object.is(v,-0);
function document(bytes,max=PIPELINE_BYTES){
 if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>max)
  throw Error('SPATIAL_DOCUMENT_BYTES');
 // Fatal decoding is required: Buffer.toString silently replaces bad UTF-8.
 // Preserve a BOM so the strict JSON parser refuses it.
 return parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
}
const metadata=item=>item.row.data.candidate.assertion.metadata;

/**
 * Read budgets cover original immutable bytes; policy scans are never truncated.
 * A separate fresh budget is used for each later current-policy fence.
 */
function checkedReader(ledger,{signal,closure=false}={}){
 const bounded=boundedRead(ledger,{signal,deadline:performance.now()+retainedSpatialLimits.readWallMs});
 const seen=new Set();let bytes=0;
 return Object.freeze({
  list:(...args)=>bounded.ledger.list(...args),
  async read(id){
   const item=await bounded.ledger.read(id),m=metadata(item);
   if(item.row.recordId!==id||!Buffer.isBuffer(item.bytes)
    ||item.row.data.candidate.provenance.artifactDigest!==sha(item.bytes))
    throw Error('SPATIAL_RETAINED_BYTE_BINDING');
   if(!object(m)||(m.inputRefs!==undefined&&!references(m.inputRefs,{empty:true})))
    throw Error('SPATIAL_DEPENDENCY_REFERENCES');
   if(m.accessBinding!==undefined&&(!fields(m.accessBinding,['qualificationRef','sourceId'])
    ||!reference(m.accessBinding.qualificationRef)||!reference(m.accessBinding.sourceId)))
    throw Error('SPATIAL_ACCESS_BINDING');
   // lineage/access currently parse these with toString; prevalidate their
   // original bytes before allowing either consumer to see them.
   if(['wls:rights-qualification','wls:rights-revocation'].includes(item.row.predicate))
    document(item.bytes);
   if(closure&&!seen.has(id)){
    seen.add(id);bytes+=item.bytes.length;
    if(seen.size>retainedSpatialLimits.closureRecords||bytes>retainedSpatialLimits.closureBytes)
     throw Error('SPATIAL_CLOSURE_BUDGET');
   }
   bounded.check();return item;
  },
 });
}
async function currentFence(ledger,guard,{signal}={}){
 const authorization=await assertGuard(checkedReader(ledger,{signal}),guard);
 if(authorization.validUntil<=Date.now())throw Error('CURRENT_ACCESS_FENCE');
 return authorization;
}

function checkCoordinate(v){
 if(!Array.isArray(v)||v.length!==2||!v.every(finite)
  ||v[0]<-180||v[0]>180||v[1]<-90||v[1]>90)
  throw Error('SPATIAL_POINT_COORDINATE');
}
function checkPointParameters(parameters){
 if(!fields(parameters,['bbox','fields'])||!Array.isArray(parameters.bbox)
  ||parameters.bbox.length!==4)throw Error('SPATIAL_POINT_PARAMETERS');
 const [west,south,east,north]=parameters.bbox;
 checkCoordinate([west,south]);checkCoordinate([east,north]);
 if(south>north)throw Error('SPATIAL_BBOX_LATITUDE_ORDER');
 // west > east is the existing worker's explicit antimeridian-crossing query.
 if(!Array.isArray(parameters.fields)||parameters.fields.length<1
  ||parameters.fields.length>retainedSpatialLimits.fields
  ||parameters.fields.some(key=>!text(key,retainedSpatialLimits.keyBytes))
  ||new Set(parameters.fields).size!==parameters.fields.length)
  throw Error('SPATIAL_FIELD_ALLOWLIST');
}
function checkPointSource(bytes,parameters){
 const source=document(bytes,retainedSpatialLimits.sourceBytes);
 if(!fields(source,['type','features'])||source.type!=='FeatureCollection'
  ||!Array.isArray(source.features)||source.features.length>retainedSpatialLimits.features)
  throw Error('SPATIAL_POINT_SOURCE_PROFILE');
 checkPointParameters(parameters);
 const ids=new Set();
 for(const feature of source.features){
  if(!fields(feature,['type','id','geometry','properties'])||feature.type!=='Feature'
   ||!text(feature.id,retainedSpatialLimits.idBytes)||ids.has(feature.id)
   ||!fields(feature.geometry,['type','coordinates'])||feature.geometry.type!=='Point'
   ||!object(feature.properties)||Object.keys(feature.properties).length>retainedSpatialLimits.properties)
   throw Error('SPATIAL_POINT_FEATURE_PROFILE');
  ids.add(feature.id);checkCoordinate(feature.geometry.coordinates);
  for(const [key,value] of Object.entries(feature.properties)){
   if(!text(key,retainedSpatialLimits.keyBytes)
    ||!(value===null||typeof value==='boolean'||finite(value)
      ||text(value,retainedSpatialLimits.scalarBytes,{empty:true,nul:true})))
    throw Error('SPATIAL_POINT_PROPERTY_PROFILE');
  }
 }
 return {source,facts:{featureCount:source.features.length}};
}

// This small structural preflight does not decode TIFF pixels. Tile decoding
// remains in the existing fixed Rust worker. Unknown TIFF/GeoTIFF tags refuse.
const TIFF_TAGS=new Map([
 [254,[[4],1,1]],[256,[[3,4],1,1]],[257,[[3,4],1,1]],
 [258,[[3],1,1]],[259,[[3],1,1]],[262,[[3],1,1]],
 [266,[[3],1,1]],[274,[[3],1,1]],[277,[[3],1,1]],
 [284,[[3],1,1]],[317,[[3],1,1]],
 [322,[[3,4],1,1]],[323,[[3,4],1,1]],
 [324,[[4],1,16]],[325,[[4],1,16]],[339,[[3],1,1]],
 [33550,[[12],3,3]],[33922,[[12],6,6]],[34735,[[3],12,16]],
]);
function checkTiffSource(bytes,parameters){
 if(!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>retainedSpatialLimits.sourceBytes
  ||bytes[0]!==0x49||bytes[1]!==0x49||bytes.readUInt16LE(2)!==42)
  throw Error('SPATIAL_TIFF_CLASSIC_LE_PROFILE');
 const ranges=[],tags=new Map();
 function reserve(start,length,label){
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||start<0||length<=0
   ||start+length>bytes.length||ranges.some(r=>start<r.end&&r.start<start+length))
   throw Error('SPATIAL_TIFF_OVERLAPPING_OR_MISSING_RANGE');
  ranges.push({start,end:start+length,label});
 }
 reserve(0,8,'header');
 const ifd=bytes.readUInt32LE(4);
 if(ifd<8||ifd%2!==0||ifd+2>bytes.length)throw Error('SPATIAL_TIFF_IFD_OFFSET');
 const entries=bytes.readUInt16LE(ifd);
 if(entries===0||entries>24)throw Error('SPATIAL_TIFF_TAG_LIMIT');
 reserve(ifd,2+entries*12+4,'first-ifd');
 if(bytes.readUInt32LE(ifd+2+entries*12)!==0)
  throw Error('SPATIAL_TIFF_SINGLE_IMAGE_REQUIRED');
 let previousTag=-1;
 for(let i=0;i<entries;i++){
  const at=ifd+2+i*12,tag=bytes.readUInt16LE(at),type=bytes.readUInt16LE(at+2);
  const count=bytes.readUInt32LE(at+4),spec=TIFF_TAGS.get(tag);
  if(tag<=previousTag||tags.has(tag)||!spec||!spec[0].includes(type)||count<spec[1]||count>spec[2])
   throw Error('SPATIAL_TIFF_TAG_CONTRACT');
  previousTag=tag;
  const unit={3:2,4:4,12:8}[type],size=count*unit;
  const offset=size<=4?at+8:bytes.readUInt32LE(at+8);
  if(size>4){
   if(offset%2!==0)throw Error('SPATIAL_TIFF_TAG_ALIGNMENT');
   reserve(offset,size,'tag:'+tag);
  }
  const values=[];
  for(let j=0;j<count;j++){
   const position=offset+j*unit;
   const value=type===3?bytes.readUInt16LE(position)
    :type===4?bytes.readUInt32LE(position):bytes.readDoubleLE(position);
   if(!Number.isFinite(value))throw Error('SPATIAL_TIFF_FINITE_TAG_REQUIRED');
   values.push(value);
  }
  tags.set(tag,values);
 }
 const required=tag=>{
  const value=tags.get(tag);if(value===undefined)throw Error('SPATIAL_TIFF_REQUIRED_TAG');
  return value;
 };
 const singleton=tag=>required(tag)[0];
 for(const [tag,value] of [[258,8],[259,1],[262,1],[277,1]])
  if(singleton(tag)!==value)throw Error('SPATIAL_TIFF_GRAY8_UNCOMPRESSED_REQUIRED');
 for(const [tag,value] of [[254,0],[266,1],[274,1],[284,1],[317,1],[339,1]])
  if(tags.has(tag)&&singleton(tag)!==value)throw Error('SPATIAL_TIFF_IDENTITY_TAG_REQUIRED');
 const width=singleton(256),height=singleton(257),tileWidth=singleton(322),tileHeight=singleton(323);
 if(width<1||height<1||width>retainedSpatialLimits.sourceDimension
  ||height>retainedSpatialLimits.sourceDimension||tileWidth<16||tileHeight<16
  ||tileWidth>retainedSpatialLimits.tileDimension||tileHeight>retainedSpatialLimits.tileDimension
  ||tileWidth%16!==0||tileHeight%16!==0)throw Error('SPATIAL_TIFF_DIMENSIONS');
 const tileCount=Math.ceil(width/tileWidth)*Math.ceil(height/tileHeight);
 const offsets=required(324),counts=required(325);
 if(tileCount>retainedSpatialLimits.tiles||offsets.length!==tileCount||counts.length!==tileCount)
  throw Error('SPATIAL_TIFF_TILE_TABLE');
 for(let i=0;i<tileCount;i++){
  // TIFF edge tiles retain their padded full-tile storage extent.
  if(counts[i]!==tileWidth*tileHeight)throw Error('SPATIAL_TIFF_UNCOMPRESSED_TILE_LENGTH');
  reserve(offsets[i],counts[i],'tile:'+i);
 }
 const keys=required(34735),geoKeys=new Map();
 if(keys[0]!==1||keys[1]!==1||keys[2]!==0||![2,3].includes(keys[3])
  ||keys.length!==4+keys[3]*4)throw Error('SPATIAL_TIFF_GEOKEY_DIRECTORY');
 for(let i=4;i<keys.length;i+=4){
  const [id,location,count,value]=keys.slice(i,i+4);
  if(![1024,1025,2048].includes(id)||geoKeys.has(id)||location!==0||count!==1)
   throw Error('SPATIAL_TIFF_GEOKEY_PROFILE');
  geoKeys.set(id,value);
 }
 if(geoKeys.get(1024)!==2||geoKeys.get(2048)!==4326
  ||(geoKeys.get(1025)??1)!==1)throw Error('SPATIAL_TIFF_EPSG4326_PIXEL_IS_AREA_REQUIRED');
 const scale=required(33550),tie=required(33922);
 if(scale[0]<=0||scale[1]<=0||scale[2]!==0
  ||tie[0]!==0||tie[1]!==0||tie[2]!==0||tie[5]!==0)
  throw Error('SPATIAL_TIFF_NORTH_UP_ORIGIN_REQUIRED');
 const east=tie[3]+width*scale[0],south=tie[4]-height*scale[1];
 // Refuse a source crossing the dateline even if its requested window is small.
 checkCoordinate([tie[3],tie[4]]);checkCoordinate([east,south]);
 if(!fields(parameters,['level','window'])||parameters.level!==0
  ||Object.is(parameters.level,-0)||!Array.isArray(parameters.window)
  ||parameters.window.length!==4||!parameters.window.every(nonnegativeInteger))
  throw Error('SPATIAL_TIFF_LEVEL_ZERO_WINDOW');
 const [x,y,w,h]=parameters.window;
 if(w<1||h<1||w*h>retainedSpatialLimits.windowPixels||x+w>width||y+h>height)
  throw Error('SPATIAL_TIFF_WINDOW_BUDGET');
 // This profile is uncompressed, one-band Gray8 with identity storage flags.
 // Independently select at most 256 original bytes from the already validated
 // padded tile ranges; no decoder, worker or whole-raster expansion is used.
 const expectedBand=[],tilesAcross=Math.ceil(width/tileWidth);
 for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++){
  const tile=Math.floor(row/tileHeight)*tilesAcross+Math.floor(col/tileWidth);
  const withinTile=(row%tileHeight)*tileWidth+(col%tileWidth);
  expectedBand.push(bytes[offsets[tile]+withinTile]);
 }
 // Preserve the native transform operation order, including IEEE-754 -0 and
 // level-zero scaling. scale * width / width need not round back to scale.
 return {facts:{width,height,tileWidth,tileHeight,tileCount,expectedBand,
  transform:{origin_x:tie[3]-tie[0]*scale[0],origin_y:tie[4]+tie[1]*scale[1],
   pixel_width:scale[0]*width/width,pixel_height:-scale[1]*height/height}}};
}

/**
 * Public only to the privileged owner tool/tests. Callers cannot supply source
 * bytes, a replacement operation, a URL, a filesystem path, frame or purpose.
 */
export async function resolveRetainedSpatialSource(ledger,args){
 if(!fields(args,['inputRef','product','cutoff'],['signal'])||!reference(args.inputRef)
  ||!PRODUCTS.has(args.product)||parseTime(args.cutoff)>Date.now())
  throw Error('SPATIAL_OWNER_SCOPE');
 const {inputRef,product,cutoff,signal}=args,boundary=parseTime(cutoff);
 const reader=checkedReader(ledger,{signal,closure:true});
 const closure=await recordClosure(reader,[inputRef],cutoff),input=closure.records.get(inputRef);
 if(input?.row.predicate!=='wls:scientific-input')throw Error('SPATIAL_REQUEST_RECORD');
 const request=document(input.bytes,retainedSpatialLimits.requestBytes);
 if(!fields(request,['schema','operation','purpose','cutoff','sourceRef','sourceDigest','crs','verticalDatum','parameters'])
  ||request.schema!==REQUEST_SCHEMA||!OPERATIONS.has(request.operation)
  ||!text(request.purpose,256)||request.cutoff!==cutoff||!reference(request.sourceRef)
  ||request.sourceRef===inputRef||typeof request.sourceDigest!=='string'||!HASH.test(request.sourceDigest)
  ||request.crs!=='EPSG:4326'||request.verticalDatum!==null)
  throw Error('SPATIAL_REQUEST_CONTRACT');
 if(!equal(metadata(input).inputRefs??[],[request.sourceRef]))
  throw Error('SPATIAL_ORDERED_REQUEST_BINDING');
 const source=closure.records.get(request.sourceRef);
 if(source?.row.predicate!=='wls:scientific-artifact'||source.bytes.length===0
  ||source.bytes.length>retainedSpatialLimits.sourceBytes||sha(source.bytes)!==request.sourceDigest)
  throw Error('SPATIAL_SOURCE_RECORD_OR_DIGEST');
 for(const item of closure.records.values()){
  const m=metadata(item),binding=m.accessBinding,internal=POLICY_KINDS.has(item.row.predicate);
  // A qualified container/request cannot grant its unqualified dependencies.
  if(!internal&&!binding)throw Error('SPATIAL_UNBOUND_DEPENDENCY');
  if(binding){
   const retained=closure.records.get(binding.qualificationRef);
   if(retained?.row.predicate!=='wls:rights-qualification'||m.purpose!==request.purpose)
    throw Error('SPATIAL_DEPENDENCY_PURPOSE');
   const permission=document(retained.bytes);
   if(!Array.isArray(permission.recordRefs)||!permission.recordRefs.includes(item.row.recordId)
    ||!Array.isArray(permission.allowedPurposes)||!permission.allowedPurposes.includes(request.purpose))
    throw Error('SPATIAL_RECORD_SPECIFIC_PURPOSE_GRANT');
   for(const action of ['access','retention','transformation','internal-display']){
    if(!eligible(permission,binding.sourceId,product,action,boundary))
     throw Error('SPATIAL_HISTORICAL_RIGHTS');
    const terms=closure.records.get(permission.gates[action].reviewedTermsRef);
    if(terms?.row.predicate!=='wls:source-terms')throw Error('SPATIAL_REVIEWED_TERMS_RECORD');
   }
  }
  if(item.row.predicate==='wls:collector-document'){
   const capture=m.capture;
   if(!capture||capture.sourceId!==binding?.sourceId||capture.artifactDigest!==sha(item.bytes)
    ||parseTime(capture.receivedAt)>boundary)throw Error('SPATIAL_COLLECTOR_CAPTURE_BINDING');
  }
 }
 let profile,facts,payload;
 if(POINT_OPERATIONS.has(request.operation)){
  if(metadata(source).mediaType!=='application/geo+json')throw Error('SPATIAL_SOURCE_MEDIA_TYPE');
  const checked=checkPointSource(source.bytes,request.parameters);facts=checked.facts;profile=POINT_PROFILE;
  payload={inputRef:request.sourceRef,crs:request.crs,verticalDatum:request.verticalDatum,
   payload:{source:checked.source,bbox:request.parameters.bbox,fields:request.parameters.fields}};
 }else{
  if(metadata(source).mediaType!=='image/tiff')throw Error('SPATIAL_SOURCE_MEDIA_TYPE');
  ({facts}=checkTiffSource(source.bytes,request.parameters));profile=TIFF_PROFILE;
  payload={inputRef:request.sourceRef,crs:request.crs,verticalDatum:request.verticalDatum,
   payload:{bytesHex:source.bytes.toString('hex'),level:0,window:request.parameters.window}};
 }
 const artifactRefs=[inputRef,request.sourceRef];
 const executionRequest={action:'analyze',operation:request.operation,inputRefs:artifactRefs,payload};
 if(Buffer.byteLength(jsonWire(executionRequest))>retainedSpatialLimits.pipelineRequestBytes)
  throw Error('SPATIAL_PIPELINE_REQUEST_BUDGET');
 const guard=await closureGuard(checkedReader(ledger,{signal}),closure,product,cutoff);
 // Include unclassified dependencies too; closureGuard alone only adds these
 // stronger requirements for its enumerated record kinds.
 for(const item of closure.records.values()){
  const binding=metadata(item).accessBinding;
  if(binding)guard.rows.push({qualificationRef:binding.qualificationRef,sourceId:binding.sourceId,
   requiredActions:['access'],requiredPurposes:[request.purpose]});
 }
 await currentFence(ledger,guard,{signal});
 return {request,payload,artifactRefs,profile,facts,guard,executionRequest,product,cutoff};
}

function identityHeader(occurrence){
 if(!fields(occurrence,['schema','recording','execution','result','disposition'])
  ||occurrence.schema!=='wls.ncp-retained-occurrence.v1'
  ||!object(occurrence.execution)||typeof occurrence.execution.execution_id!=='string'
  ||!EXECUTION_ID.test(occurrence.execution.execution_id)
  ||!['completed','refused'].includes(occurrence.execution.status)
  ||(occurrence.result!==null&&(!object(occurrence.result)||typeof occurrence.result.result_id!=='string'
   ||!RESULT_ID.test(occurrence.result.result_id))))
  throw Error('SPATIAL_OCCURRENCE_IDENTITY_HEADER');
 // This check only protects the Ledger identifier. It does not validate seals.
 return 'wls:ncp:'+occurrence.execution.execution_id;
}
function retainedWireFits(bytes){
 document(bytes);
 // Original native bytes go directly in the read-only inspection envelope.
 // Account for wrapper bytes, not only the 1 MiB retained artifact limit.
 const overhead=Buffer.byteLength('{"action":"inspect-spatial-source-occurrence","occurrence":')+1;
 if(bytes.length+overhead>PIPELINE_BYTES)throw Error('SPATIAL_REOPEN_WIRE_BUDGET');
}
function expectedPointResult(payload){
 const {source,bbox,fields:selected}=payload.payload,[west,south,east,north]=bbox;
 const features=[];
 for(const feature of source.features){
  const [x,y]=feature.geometry.coordinates;
  const inLongitude=west<=east?x>=west&&x<=east:x>=west||x<=east;
  if(!inLongitude||y<south||y>north)continue;
  const properties=Object.create(null);
  for(const key of selected)if(Object.hasOwn(feature.properties,key))properties[key]=feature.properties[key];
  features.push({id:feature.id,geometry:feature.geometry,properties});
 }
 return {sourceFeatureCount:source.features.length,returnedFeatureCount:features.length,
  features,format:'GeoJSON Point subset',boundedBeforeParseBytes:PIPELINE_BYTES};
}
function expectedRasterSelection(resolved){
 const {width,tileWidth,tileHeight,transform}=resolved.facts;
 const [x,y,w,h]=resolved.request.parameters.window,decodedTileIndices=[];
 for(let ty=Math.floor(y/tileHeight);ty<=Math.floor((y+h-1)/tileHeight);ty++)
  for(let tx=Math.floor(x/tileWidth);tx<=Math.floor((x+w-1)/tileWidth);tx++)
   decodedTileIndices.push(ty*Math.ceil(width/tileWidth)+tx);
 return {decodedTileIndices,transform:{
  origin_x:transform.origin_x+x*transform.pixel_width,
  origin_y:transform.origin_y+y*transform.pixel_height,
  pixel_width:transform.pixel_width,pixel_height:transform.pixel_height,
 }};
}
function checkNativeBindings(native,resolved){
 const {request,payload,artifactRefs}=resolved,{execution,result,recording}=native;
 identityHeader(native);
 if(execution.operation_id!==request.operation||!fields(execution.parameters,['payload'])
  ||!equal(execution.parameters.payload,payload)
  ||!equal(recording.metadata.provenance.artifactRefs,artifactRefs)
  ||recording.metadata.wlsInputDigest!==digest(payload))
  throw Error('SPATIAL_NATIVE_REQUEST_BINDING');
 if(result===null)return;
 const binding=result.data.nativeOutput;
 if(!fields(binding,['schema','nativeResult','nativeOutputDigest','nativeOutputBytesHex',
  'workerCodeDigest','retainedInputRef','scope'])||binding.schema!=='wls.spatial-worker-binding.v1'
  ||binding.retainedInputRef!==request.sourceRef||typeof binding.workerCodeDigest!=='string'
  ||!HASH.test(binding.workerCodeDigest)||!text(binding.scope,1024)
  ||typeof binding.nativeOutputBytesHex!=='string'
  ||binding.nativeOutputBytesHex.length>retainedSpatialLimits.nativeResultBytes*2
  ||!/^(?:[0-9a-f]{2})+$/.test(binding.nativeOutputBytesHex))
  throw Error('SPATIAL_NATIVE_RESULT_BYTES');
 const bytes=Buffer.from(binding.nativeOutputBytesHex,'hex'),output=document(bytes);
 if(sha(bytes)!==binding.nativeOutputDigest||!equal(output,binding.nativeResult))
  throw Error('SPATIAL_NATIVE_RESULT_DIGEST');
 // Source-only v1 envelope; legacy geometry operations retain their existing
 // serde-byte inputDigest contract. Require the explicit canonical codec
 // identity rather than guessing legacy hash equivalence.
 if(!fields(output,['schema','operation','inputRef','inputDigest','inputDigestCodec',
  'horizontalCrs','axisOrder','verticalDatum','result','limitations'])
  ||output.schema!=='wls.geospatial-source-result.v1'
  ||output.operation!==request.operation||output.inputRef!==request.sourceRef
  ||output.inputDigestCodec!=='wls-canonical-v1'
  ||output.inputDigest!==digest({operation:request.operation,...payload})
  ||output.horizontalCrs!=='EPSG:4326'
  ||output.axisOrder!=='longitude,latitude'||output.verticalDatum!==null
  ||!Array.isArray(output.limitations)||output.limitations.length<1||output.limitations.length>8
  ||output.limitations.some(value=>!text(value,1024)))
  throw Error('SPATIAL_NATIVE_FRAME_BINDING');
 // The strong inspector must independently validate this canonical digest, the
 // outer worker input digest, recording, original seals and both output seals.
 if(POINT_OPERATIONS.has(request.operation)){
  // Bounded independent validation of the declared Point subset, not a worker
  // invocation. Preserve feature order, selected-field absence and signed zero.
  if(!equal(output.result,expectedPointResult(payload)))throw Error('SPATIAL_NATIVE_POINT_SUBSET_BINDING');
 }else{
  const r=output.result,{width,height}=resolved.facts,[,,w,h]=request.parameters.window;
  const expected=expectedRasterSelection(resolved);
  if(!fields(r,['format','sourceDigest','sourceDimensions','overviewLevel','overviewDimensions',
   'window','transform','bands','nodata','nativeDataTypeLabel','valueEncoding','colorHint',
   'decodedTileIndices','nativeDecoder','resolutionClaim'])
   ||r.format!=='retained-tiled-GeoTIFF'
   ||r.sourceDigest!==request.sourceDigest||!equal(r.sourceDimensions,[width,height])
   ||!equal(r.overviewDimensions,[width,height])||r.overviewLevel!==0
   ||!equal(r.transform,expected.transform)||!equal(r.decodedTileIndices,expected.decodedTileIndices)
   ||!equal(r.window,request.parameters.window)||r.nativeDataTypeLabel!=='UInt8'
   ||r.colorHint!=='gray'||!Array.isArray(r.bands)||r.bands.length!==1||!Array.isArray(r.bands[0])
   ||r.bands[0].length!==w*h||!r.bands[0].every(n=>nonnegativeInteger(n)&&n<=255)
   ||!equal(r.bands[0],resolved.facts.expectedBand)
   ||r.nodata!=='null pixels; no zero fill'
   ||r.valueEncoding!=='RustGIS f32 samples serialized as JSON; not source numeric precision'
   ||r.nativeDecoder!=='RustGIS cog::layout / cog::decode_tile, strict WLS TIFF binding'
   ||r.resolutionClaim!=='Explicit selected overview resolution; no full-resolution or inferred datum claim')
   throw Error('SPATIAL_NATIVE_RASTER_PROFILE_BINDING');
 }
}
async function inspectOriginalBytes(bytes,resolved,{signal}={}){
 retainedWireFits(bytes);
 const original=document(bytes),id=identityHeader(original);
 const inspected=await pipelineCall({action:STRONG_NATIVE_INSPECT_ACTION},
  {signal,timeoutMs:10000,retainedOccurrence:bytes});
 if(!equal(inspected,original))throw Error('SPATIAL_INSPECTOR_CHANGED_OCCURRENCE');
 checkNativeBindings(inspected,resolved);
 return {id,occurrence:original};
}
function occurrenceMetadata(resolved,occurrence){
 return {
  inputRefs:[...resolved.artifactRefs],requestRef:resolved.artifactRefs[0],
  sourceRef:resolved.request.sourceRef,sourceDigest:resolved.request.sourceDigest,
  profile:resolved.profile,product:resolved.product,purpose:resolved.request.purpose,
  cutoff:resolved.cutoff,operation:resolved.request.operation,
  nativeExecutionId:occurrence.execution.execution_id,nativeResultId:occurrence.result?.result_id??null,
 };
}

export async function prepareRetainedSpatialSource(ledger,args){
 if(!fields(args,['inputRef','product','cutoff','authority','conditions'],['signal']))
  throw Error('SPATIAL_OWNER_FIELDS');
 requireExecutionAuthor(args.authority,args.conditions);
 const resolved=await resolveRetainedSpatialSource(ledger,
  {inputRef:args.inputRef,product:args.product,cutoff:args.cutoff,signal:args.signal});
 await currentFence(ledger,resolved.guard,{signal:args.signal});
 const occurrence=await pipelineCall(resolved.executionRequest,{signal:args.signal});
 const bytes=pipelineBytes(occurrence),id=identityHeader(occurrence),at=new Date().toISOString();
 retainedWireFits(bytes);
 // Preserve the original sealed terminal outcome before interpreting completion.
 // The bytes are never round-tripped through JSON.stringify.
 const saved=await retainDocument(ledger,{
  id,kind:'wls:ncp-occurrence',bytes,metadata:occurrenceMetadata(resolved,occurrence),
  publishedAt:at,capturedAt:at,availableAt:at,ruledAt:at,
  authority:args.authority,conditions:args.conditions,rightsDecision:'PERMITTED',
 });
 // Once an actual native terminal receipt exists, a late caller abort must not
 // discard it or change completion into cancellation. Use fresh bounded reads;
 // changed rights still refuse delivery after the outcome has been retained.
 await currentFence(ledger,resolved.guard);
 await inspectOriginalBytes(bytes,resolved);
 const authorization=await currentFence(ledger,resolved.guard);
 const value={...saved,status:occurrence.execution.status,disposition:occurrence.disposition,occurrence,
  profile:resolved.profile};
 if(authorization.validUntil<=Date.now())throw Error('CURRENT_ACCESS_FENCE');
 return value;
}

export async function reopenRetainedSpatialSource(ledger,args){
 if(!fields(args,['id','product','purpose'],['signal'])||!reference(args.id)
  ||!PRODUCTS.has(args.product)||!text(args.purpose,256))throw Error('SPATIAL_REOPEN_SCOPE');
 const retained=await checkedReader(ledger,{signal:args.signal}).read(args.id),m=metadata(retained);
 if(retained.row.predicate!=='wls:ncp-occurrence'
  ||!fields(m,['inputRefs','requestRef','sourceRef','sourceDigest','profile','product','purpose',
   'cutoff','operation','nativeExecutionId','nativeResultId'])
  ||m.product!==args.product||m.purpose!==args.purpose||!OPERATIONS.has(m.operation)
  ||!reference(m.requestRef)||!reference(m.sourceRef)||!equal(m.inputRefs,[m.requestRef,m.sourceRef]))
  throw Error('SPATIAL_REOPEN_RECORD_SCOPE');
 const resolved=await resolveRetainedSpatialSource(ledger,
  {inputRef:m.requestRef,product:args.product,cutoff:m.cutoff,signal:args.signal});
 const original=document(retained.bytes);
 if(identityHeader(original)!==args.id||!equal(m,occurrenceMetadata(resolved,original)))
  throw Error('SPATIAL_REOPEN_METADATA_BINDING');
 const inspected=await inspectOriginalBytes(retained.bytes,resolved,{signal:args.signal});
 if(inspected.id!==args.id)throw Error('SPATIAL_REOPEN_ORIGINAL_ID');
 const authorization=await currentFence(ledger,resolved.guard,{signal:args.signal});
 // No analyze action, admission, replacement ID, restamping or code-digest
 // comparison against the current executable occurs during reopening.
 const value={id:args.id,artifactDigest:sha(retained.bytes),profile:resolved.profile,
  status:original.execution.status,disposition:original.disposition,occurrence:original};
 if(authorization.validUntil<=Date.now())throw Error('CURRENT_ACCESS_FENCE');
 return value;
}
