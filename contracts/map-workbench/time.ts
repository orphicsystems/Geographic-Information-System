/** Explicit UTC millisecond profile. Precision is retained, never rounded. */
export function mapTime(value:unknown,milliseconds=false):string{
 if(typeof value!=='string'||!(milliseconds?/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3})?Z$/:/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/).test(value)||value.startsWith('0000')||!Number.isFinite(Date.parse(value)))throw Error('unsupported_time_mode');
 const iso=new Date(value).toISOString();
 if((value.length===20?iso.replace('.000Z','Z'):iso)!==value)throw Error('unsupported_time_mode');
 return value;
}
