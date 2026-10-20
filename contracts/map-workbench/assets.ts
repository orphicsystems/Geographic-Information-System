/** Browser-safe retained asset metadata validation; no IO or authority. */
import {jsonWire} from '../json-wire.ts';

export const assetContractLimits=Object.freeze({
 sourceBytes:32768,
 descriptorBytes:8192,
});
export const assetDescriptorLimitations=Object.freeze([
 'Delivers the complete original source; selection metadata describes the retained computation.',
 'Retention, hashes and completed computation do not establish physical truth.',
] as const);

/** Shared error identity; the server may add its fixed transport status codes. */
export class AssetContractError extends Error{
 readonly code:string;
 readonly status:number;
 constructor(code:string,status=400){super(code);this.code=code;this.status=status;}
}
const fail=(code:string):never=>{throw new AssetContractError(code);};
const HASH=/^sha256:[0-9a-f]{64}$/;
const EXECUTION=/^execution-[0-9a-f]{32}$/;
const RESULT=/^result-[0-9a-f]{32}$/;
const POINT_OPERATIONS=new Set(['wls.geo.inspect-source.v1','wls.geo.read-features.v1']);
const PRODUCTS=new Set(['corridor','materials','procurement']);
const encoder=new TextEncoder();

export type AssetProduct='corridor'|'materials'|'procurement';
export type AssetProjectionScope=Readonly<{
 product:AssetProduct;
 cutoff:string;
 projectionId:string;
 projectionRef:string;
 dataMode:'recorded';
}>;
export type AssetViewScope=Readonly<{
 purpose:string;
 projection:AssetProjectionScope;
 comparison:AssetProjectionScope|null;
}>;
export type AssetSourceClocks=Readonly<{
 publishedAt:string;
 capturedAt:string;
 availableAt:string;
 admittedAt:string;
}>;
type AssetSource=Readonly<{
 ref:string;
 digest:string;
 byteLength:number;
 clocks:AssetSourceClocks;
 observationTime:null;
}>;
type AssetRequest=Readonly<{
 ref:string;
 digest:string;
 inputCutoff:string;
 purpose:string;
}>;
type AssetExecution=Readonly<{
 occurrenceRef:string;
 occurrenceDigest:string;
 executionId:string;
 resultId:string;
 resultDigest:string;
 createdAt:string;
 availableAt:string;
 admittedAt:string;
}>;
type AssetFrame=Readonly<{
 horizontalCrs:'EPSG:4326';
 axisOrder:'longitude,latitude';
 coordinateUnits:'degree';
 verticalDatum:null;
 transformation:null;
}>;
type AssetDescriptorBase=Readonly<{
 schema:'wls.retained-spatial-source-asset.v1';
 representation:'original-retained-source';
 request:AssetRequest;
 frame:AssetFrame;
 limitations:typeof assetDescriptorLimitations;
}>;
export type PointAssetDescriptor=AssetDescriptorBase&Readonly<{
 source:AssetSource&Readonly<{
  mediaType:'application/geo+json';
  profile:'wls:retained-point-geojson-small.v1';
 }>;
 execution:AssetExecution&Readonly<{
  operation:'wls.geo.inspect-source.v1'|'wls.geo.read-features.v1';
 }>;
 spatial:Readonly<{
  kind:'points';
  sourceFeatureCount:number;
 }>;
 selection:Readonly<{
  bbox:readonly[number,number,number,number];
  fields:readonly string[];
 }>;
}>;
export type RasterAssetDescriptor=AssetDescriptorBase&Readonly<{
 source:AssetSource&Readonly<{
  mediaType:'image/tiff';
  profile:'wls:retained-single-image-gray8-tiff-small.v1';
 }>;
 execution:AssetExecution&Readonly<{
  operation:'wls.geo.read-raster-window.v1';
 }>;
 spatial:Readonly<{
  kind:'raster';
  dimensions:readonly[number,number];
  bands:1;
  sampleType:'uint8';
  overviewLevel:0;
  sourceTransform:Readonly<{
   originX:number;
   originY:number;
   pixelWidth:number;
   pixelHeight:number;
  }>;
  resolutionUnit:'degree';
 }>;
 selection:Readonly<{
  level:0;
  window:readonly[number,number,number,number];
 }>;
}>;
export type AssetDescriptor=PointAssetDescriptor|RasterAssetDescriptor;

function object(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&[Object.prototype,null].includes(Object.getPrototypeOf(value));
}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!object(value))return fail('asset-contract');
 const names=Object.keys(value);
 if(names.length!==keys.length||keys.some(key=>!Object.hasOwn(value,key)))
  return fail('asset-contract');
 if(Object.values(Object.getOwnPropertyDescriptors(value)).some(d=>!('value' in d)))
  return fail('asset-contract');
 return value;
}
function text(value:unknown,max=256):string{
 if(typeof value!=='string'||!value.trim()||!value.isWellFormed()||value.includes('\0')
  ||encoder.encode(value).length>max)return fail('asset-text');
 return value;
}
function hash(value:unknown):string{
 if(typeof value!=='string'||!HASH.test(value))return fail('asset-digest');
 return value;
}
function integer(value:unknown,min:number,max:number):number{
 if(typeof value!=='number'||!Number.isSafeInteger(value)||Object.is(value,-0)
  ||value<min||value>max)return fail('asset-integer');
 return value;
}
function finite(value:unknown):number{
 if(typeof value!=='number'||!Number.isFinite(value)
  ||Number.isInteger(value)&&!Number.isSafeInteger(value))return fail('asset-number');
 return value;
}
function coordinate(value:unknown):readonly[number,number]{
 if(!Array.isArray(value)||value.length!==2)return fail('asset-coordinate');
 const x=finite(value[0]),y=finite(value[1]);
 if(x< -180||x>180||y< -90||y>90)return fail('asset-coordinate');
 return [x,y];
}
function time(value:unknown):number{
 const literal=text(value,64);
 // Preserve query-api/parseTime's accepted millisecond RFC3339 profile,
 // including explicit offsets and one/two/three fractional digits. Importing
 // a service here would pull server dependencies into browser contracts.
 // This parser validates metadata; it never rewrites the original literal.
 const match=/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.exec(literal);
 const instant=Date.parse(literal);
 if(!match||!Number.isFinite(instant))return fail('asset-time');
 if(Number(match[2])>23||Number(match[3])>59||Number(match[4])>59
  ||new Date(match[1]+'T00:00:00Z').toISOString().slice(0,10)!==match[1])
  return fail('asset-time');
 return instant;
}
function nativeCreatedAt(value:unknown):void{
 const literal=text(value,64);
 // CIW native creation timestamps may retain microseconds. They remain
 // metadata and never become a rounded availability cutoff.
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(literal))
  fail('asset-native-time');
 time(literal.replace(/\.\d+(?=Z|[+-]\d\d:\d\d$)/,''));
}
function freeze<T>(value:T):T{
 if(value!==null&&typeof value==='object'){
  for(const child of Object.values(value))freeze(child);
  Object.freeze(value);
 }
 return value;
}
function cloneWire(value:unknown):unknown{
 // This parses ONLY a wire just generated from an object by jsonWire. That
 // producer validates scalar/numeric/depth/accessor rules and emits unique
 // own keys; it writes -0 as -0.0. JSON.parse therefore preserves the prior
 // parseStrict(jsonWire(value)) object-copy semantics. This is not a parser
 // for arbitrary network JSON and not a canonical hash implementation.
 return JSON.parse(jsonWire(value)) as unknown;
}
function projectionScope(value:unknown):void{
 const projection=exact(value,['product','cutoff','projectionId','projectionRef','dataMode']);
 if(typeof projection.product!=='string'||!PRODUCTS.has(projection.product)
  ||projection.dataMode!=='recorded')fail('asset-view-scope');
 time(projection.cutoff);text(projection.projectionId);text(projection.projectionRef);
}

/** Exact semantic view; session identity and access stay in the trusted host. */
export function validateAssetScope(input:unknown):AssetViewScope{
 const value=exact(input,['purpose','projection','comparison']);
 text(value.purpose);projectionScope(value.projection);
 const primary=value.projection as Record<string,unknown>;
 if(value.comparison!==null){
  projectionScope(value.comparison);
  const comparison=value.comparison as Record<string,unknown>;
  if(comparison.product!==primary.product)fail('asset-view-scope');
 }
 return freeze(cloneWire(value)) as AssetViewScope;
}
function sourceClocks(value:unknown):Record<string,unknown>{
 const clocks=exact(value,['publishedAt','capturedAt','availableAt','admittedAt']);
 for(const clock of Object.values(clocks))time(clock);
 return clocks;
}

/** Closed original-source descriptor. Its validation grants no permission. */
export function validateAssetDescriptor(input:unknown,view:unknown):AssetDescriptor{
 const scope=validateAssetScope(view);
 const wire=jsonWire(input);
 if(encoder.encode(wire).length>assetContractLimits.descriptorBytes)
  fail('asset-descriptor-budget');
 const d=exact(JSON.parse(wire) as unknown,
  ['schema','representation','source','request','execution','frame','spatial','selection','limitations']);
 if(d.schema!=='wls.retained-spatial-source-asset.v1'||d.representation!=='original-retained-source')
  fail('asset-representation');
 const source=exact(d.source,['ref','digest','byteLength','mediaType','profile','clocks','observationTime']);
 text(source.ref);hash(source.digest);integer(source.byteLength,1,assetContractLimits.sourceBytes);
 const clocks=sourceClocks(source.clocks);
 if(source.observationTime!==null)fail('asset-observation-time');
 const request=exact(d.request,['ref','digest','inputCutoff','purpose']);
 text(request.ref);hash(request.digest);time(request.inputCutoff);text(request.purpose);
 if(request.ref===source.ref||request.purpose!==scope.purpose)fail('asset-request-binding');
 const execution=exact(d.execution,['occurrenceRef','occurrenceDigest','executionId','resultId',
  'resultDigest','operation','createdAt','availableAt','admittedAt']);
 text(execution.occurrenceRef);hash(execution.occurrenceDigest);hash(execution.resultDigest);
 if(typeof execution.executionId!=='string'||!EXECUTION.test(execution.executionId)
  ||execution.occurrenceRef!=='wls:ncp:'+execution.executionId
  ||typeof execution.resultId!=='string'||!RESULT.test(execution.resultId))
  fail('asset-native-identity');
 nativeCreatedAt(execution.createdAt);time(execution.availableAt);time(execution.admittedAt);
 if(Math.max(time(clocks.availableAt),time(clocks.admittedAt))>time(request.inputCutoff)
  ||time(request.inputCutoff)>time(scope.projection.cutoff)
  ||Math.max(time(execution.availableAt),time(execution.admittedAt))>time(scope.projection.cutoff))
  fail('asset-unavailable-at-cutoff');
 const frame=exact(d.frame,['horizontalCrs','axisOrder','coordinateUnits','verticalDatum','transformation']);
 if(frame.horizontalCrs!=='EPSG:4326'||frame.axisOrder!=='longitude,latitude'
  ||frame.coordinateUnits!=='degree'||frame.verticalDatum!==null||frame.transformation!==null)
  fail('asset-frame');
 if(typeof execution.operation==='string'&&POINT_OPERATIONS.has(execution.operation)){
  if(source.mediaType!=='application/geo+json'||source.profile!=='wls:retained-point-geojson-small.v1')
   fail('asset-media-profile');
  const spatial=exact(d.spatial,['kind','sourceFeatureCount']);
  if(spatial.kind!=='points')fail('asset-spatial-profile');
  integer(spatial.sourceFeatureCount,0,16);
  const selection=exact(d.selection,['bbox','fields']);
  if(!Array.isArray(selection.bbox)||selection.bbox.length!==4)fail('asset-selection');
  const bbox=selection.bbox as unknown[];
  coordinate([bbox[0],bbox[1]]);coordinate([bbox[2],bbox[3]]);
  if(finite(bbox[1])>finite(bbox[3]))fail('asset-selection');
  if(!Array.isArray(selection.fields)||selection.fields.length<1||selection.fields.length>8
   ||new Set(selection.fields).size!==selection.fields.length)fail('asset-selection');
  (selection.fields as unknown[]).forEach(field=>text(field,32));
 }else if(execution.operation==='wls.geo.read-raster-window.v1'){
  if(source.mediaType!=='image/tiff'||source.profile!=='wls:retained-single-image-gray8-tiff-small.v1')
   fail('asset-media-profile');
  const spatial=exact(d.spatial,['kind','dimensions','bands','sampleType','overviewLevel',
   'sourceTransform','resolutionUnit']);
  if(spatial.kind!=='raster'||spatial.bands!==1||spatial.sampleType!=='uint8'
   ||spatial.overviewLevel!==0||Object.is(spatial.overviewLevel,-0)
   ||spatial.resolutionUnit!=='degree'||!Array.isArray(spatial.dimensions)
   ||spatial.dimensions.length!==2)fail('asset-spatial-profile');
  const dimensions=spatial.dimensions as unknown[];
  const width=integer(dimensions[0],1,256),height=integer(dimensions[1],1,256);
  const transform=exact(spatial.sourceTransform,['originX','originY','pixelWidth','pixelHeight']);
  const originX=finite(transform.originX),originY=finite(transform.originY);
  const pixelWidth=finite(transform.pixelWidth),pixelHeight=finite(transform.pixelHeight);
  if(pixelWidth<=0||pixelHeight>=0)fail('asset-source-transform');
  coordinate([originX,originY]);coordinate([originX+width*pixelWidth,originY+height*pixelHeight]);
  const selection=exact(d.selection,['level','window']);
  if(selection.level!==0||Object.is(selection.level,-0)||!Array.isArray(selection.window)
   ||selection.window.length!==4)fail('asset-selection');
  const window=selection.window as unknown[];
  const x=integer(window[0],0,256),y=integer(window[1],0,256);
  const w=integer(window[2],0,256),h=integer(window[3],0,256);
  if(w<1||h<1||w*h>256||x+w>width||y+h>height)fail('asset-selection');
 }else fail('asset-operation');
 const limitations=d.limitations;
 if(!Array.isArray(limitations)||limitations.length!==assetDescriptorLimitations.length
  ||assetDescriptorLimitations.some((value,index)=>limitations[index]!==value))
  fail('asset-limitations');
 // Every discriminated field above is validated before this isolated cast.
 return freeze(d) as unknown as AssetDescriptor;
}
