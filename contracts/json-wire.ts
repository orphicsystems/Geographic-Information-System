/** Bounded JSON transport for the existing WLS numeric policy, including -0.
 * This is not a digest codec or a replacement for any native serializer.
 */
export function jsonWire(value:unknown,depth=0):string{
 if(depth>32)throw Error('depth_limit');let out:string;
 if(value===null)out='null';
 else if(typeof value==='boolean')out=value?'true':'false';
 else if(typeof value==='string'){if(!value.isWellFormed())throw Error('invalid_unicode');out=JSON.stringify(value);}
 else if(typeof value==='number'){if(!Number.isFinite(value)||Number.isInteger(value)&&!Number.isSafeInteger(value))throw Error('invalid_numeric');out=Object.is(value,-0)?'-0.0':JSON.stringify(value);}
 else if(Array.isArray(value)){
  const descriptors=Object.getOwnPropertyDescriptors(value),parts=[];for(let i=0;i<value.length;i++){const d=descriptors[String(i)];if(!d||!('value'in d))throw Error('invalid_array');parts.push(jsonWire(d.value,depth+1));}out='['+parts.join(',')+']';
 }else if(value&&typeof value==='object'&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)){
  const descriptors=Object.getOwnPropertyDescriptors(value);out='{'+Object.keys(value).map(k=>{const d=descriptors[k];if(!('value'in d))throw Error('invalid_object');return jsonWire(k,depth+1)+':'+jsonWire(d.value,depth+1);}).join(',')+'}';
 }else throw Error('unsupported_type');
 if(depth===0&&new TextEncoder().encode(out).length>1048576)throw Error('size_limit');return out;
}
