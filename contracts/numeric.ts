export type Rational = {kind:'rational';numerator:string;denominator:string};
export function rational(value:unknown):Rational{
 if(typeof value!=='object'||value===null||Array.isArray(value))throw Error('explicit-rational-required');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='denominator,kind,numerator'||v.kind!=='rational')throw Error('explicit-rational-required');
 if(typeof v.numerator!=='string'||typeof v.denominator!=='string'||v.numerator.length>129||v.denominator.length>128||!/^(0|-?[1-9][0-9]*)$/.test(v.numerator)||!/^[1-9][0-9]*$/.test(v.denominator))throw Error('rational-integer-encoding');
 return {kind:'rational',numerator:v.numerator,denominator:v.denominator};
}
export function decimal(value:unknown):{kind:'decimal';value:string}{
 if(typeof value!=='object'||value===null||Array.isArray(value))throw Error('explicit-decimal-required');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='kind,value'||v.kind!=='decimal'||typeof v.value!=='string'||v.value.length>128||!/^\-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(v.value))throw Error('decimal-encoding');
 return {kind:'decimal',value:v.value};
}
