/** Closed local-launcher configuration; never accepted through a read request. */
import {parseStrict} from '../../contracts/codec.ts';
const profiles=Object.freeze({
 'wls.recorded-reader-bindings.v1':['projectionRefs','purpose'],
 'wls.recorded-reader-bindings.v2':['domainRefs','projectionRefs','purpose'],
 'wls.recorded-reader-bindings.v3':['domainRefs','projectionRefs','purpose','spatialAssetPins'],
 'wls.recorded-reader-bindings.v4':['domainRefs','projectionRefs','purpose','scientificPins','spatialAssetPins'],
 'wls.recorded-reader-bindings.v5':['domainRefs','graphPins','projectionRefs','purpose','scientificPins','spatialAssetPins'],
});
export function parseRecordedReaderBindings(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length>131072)throw Error('projection-manifest-limit');
 const value=parseStrict(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('recorded-reader-binding-fields');
 if(!['wls.recorded-reader-bindings.v4','wls.recorded-reader-bindings.v5'].includes(value.schema)&&bytes.length>16384)throw Error('projection-manifest-limit');
 if(!Object.hasOwn(value,'schema'))return {projectionRefs:value};
 const fields=Object.hasOwn(profiles,value.schema)?profiles[value.schema]:null;
 if(!fields||Object.keys(value).sort().join(',')!==[...fields,'schema'].sort().join(','))
  throw Error('recorded-reader-binding-fields');
 return Object.fromEntries(fields.map(field=>[field,value[field]]));
}
