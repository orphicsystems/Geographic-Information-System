import { createHash } from 'node:crypto';
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const MAX = 1_048_576;
function scalar(s: string): Buffer {
  if (!s.isWellFormed()) throw Error('invalid_unicode');
  return Buffer.from(s, 'utf8');
}
export function canonical(v: Json, depth = 0): Buffer {
  if (depth > 32) throw Error('depth_limit');
  if (v === null) return Buffer.from('n');
  if (typeof v === 'boolean') return Buffer.from(v ? 't' : 'f');
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))) throw Error('invalid_numeric');
    const b = Buffer.alloc(8); b.writeDoubleBE(v); return Buffer.from('d' + b.toString('hex'));
  }
  if (typeof v === 'string') { const b=scalar(v); return Buffer.concat([Buffer.from(`s${b.length}:`), b]); }
  if (Array.isArray(v)) return Buffer.concat([Buffer.from(`a${v.length}:`), ...v.map(x=>canonical(x,depth+1))]);
  if (typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) throw Error('invalid_object');
  const keys=Object.keys(v).sort((a,b)=>Buffer.compare(scalar(a),scalar(b)));
  return Buffer.concat([Buffer.from(`o${keys.length}:`), ...keys.flatMap(k=>[canonical(k,depth+1),canonical(v[k],depth+1)])]);
}
export function digest(v: Json): string { return 'sha256:'+createHash('sha256').update('wls-canonical-v1\0').update(canonical(v)).digest('hex'); }

/** Bounded parser checks duplicate keys before they can be lost by JSON.parse. */
export function parseStrict(input: string): Json {
  if (Buffer.byteLength(input)>MAX) throw Error('size_limit');
  let i=0;
  const ws=()=>{while(/[\x20\x09\x0a\x0d]/.test(input[i]??'x')) i++;};
  function string(): string {
    const start=i++;
    while(i<input.length) {
      const c=input[i++];
      if(c==='\\') { i++; continue; }
      if(c==='"') { const v=JSON.parse(input.slice(start,i));scalar(v);return v; }
    }
    throw Error('invalid_string');
  }
  function value(depth: number): Json {
    if(depth>32) throw Error('depth_limit'); ws();
    const c=input[i];
    if(c==='"') return string();
    if(c==='{' || c==='[') {
      const object=c==='{'; i++;ws();
      const result: {[key:string]:Json}=Object.create(null), list:Json[]=[];
      if(input[i]===(object?'}':']')) {i++;return object?result:list;}
      while(true) {
        ws();
        if(object) {
          if(input[i]!=='"') throw Error('invalid_key');
          const k=string();ws();if(input[i++]!==':') throw Error('invalid_colon');
          if(Object.hasOwn(result,k)) throw Error('duplicate_key'); result[k]=value(depth+1);
        } else list.push(value(depth+1));
        ws();if(input[i]===(object?'}':']')) {i++;return object?result:list;}
        if(input[i++]!==',') throw Error('invalid_delimiter');
      }
    }
    for(const [token,v] of [['true',true],['false',false],['null',null]] as const) if(input.startsWith(token,i)){i+=token.length;return v;}
    const m=/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(input.slice(i));
    if(!m) throw Error('invalid_value');i+=m[0].length;
    const n=Number(m[0]); canonical(n);
    if(n===0 && /[1-9]/.test(m[0].split(/[eE]/)[0])) throw Error('underflow');
    return n;
  }
  const v=value(0);ws();if(i!==input.length) throw Error('trailing_input');return v;
}
