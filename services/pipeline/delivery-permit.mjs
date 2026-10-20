/** Current delivery bounds, never persisted or reused as authorization. */
const refuse=()=>{throw Object.assign(Error('Current access permission expired or is unavailable'),{code:'rights-blocked'});};
export function deliveryPermit(...permits){
 let validUntil=Number.MAX_SAFE_INTEGER;
 for(const permit of permits){
  if(!permit||typeof permit!=='object'||Array.isArray(permit)
   ||![Object.prototype,null].includes(Object.getPrototypeOf(permit)))refuse();
  const properties=Object.getOwnPropertyDescriptors(permit),keys=Reflect.ownKeys(properties);
  if(keys.length!==1||keys[0]!=='validUntil'||!Object.hasOwn(properties.validUntil,'value'))refuse();
  const bound=properties.validUntil.value;
  if(!Number.isSafeInteger(bound)||Object.is(bound,-0)||bound<0)refuse();
  validUntil=Math.min(validUntil,bound);
 }
 // Check after all property inspection: even synchronous serialization/host
 // callbacks can consume the remaining lifetime of an earlier authorization.
 if(validUntil<=Date.now())refuse();
 return Object.freeze({validUntil});
}
export function optionalDeliveryPermit(permit){
 return permit===undefined?undefined:deliveryPermit(permit);
}
