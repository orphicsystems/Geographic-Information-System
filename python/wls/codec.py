"""Strict JSON and versioned outer digest; native payload bytes stay separate."""
import hashlib
import json
import math
import struct

MAX_BYTES = 1_048_576
MAX_DEPTH = 32
SAFE = 9007199254740991


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('duplicate_key')
        result[key] = value
    return result


def number(text):
    value = float(text)
    if not math.isfinite(value) or (value.is_integer() and abs(value) > SAFE):
        raise ValueError('invalid_numeric')
    if value == 0 and any(c in '123456789' for c in text.lower().split('e')[0]):
        raise ValueError('underflow')
    return value


def loads(raw):
    if isinstance(raw, str):
        raw = raw.encode('utf-8')
    if len(raw) > MAX_BYTES:
        raise ValueError('size_limit')
    value = json.loads(raw.decode('utf-8'), object_pairs_hook=unique, parse_int=number,
                       parse_float=number, parse_constant=lambda _: (_ for _ in ()).throw(ValueError('invalid_numeric')))
    canonical(value)
    return value


def canonical(value, depth=0):
    if depth > MAX_DEPTH:
        raise ValueError('depth_limit')
    if value is None:
        return b'n'
    if type(value) is bool:
        return b't' if value else b'f'
    if type(value) in (int, float):
        n = float(value)
        if not math.isfinite(n) or (n.is_integer() and abs(n) > SAFE):
            raise ValueError('invalid_numeric')
        return b'd' + struct.pack('>d', n).hex().encode('ascii')
    if type(value) is str:
        data = value.encode('utf-8')
        return b's' + str(len(data)).encode('ascii') + b':' + data
    if type(value) is list:
        return b'a' + str(len(value)).encode() + b':' + b''.join(canonical(v, depth+1) for v in value)
    if type(value) is dict:
        if not all(type(k) is str for k in value):
            raise ValueError('invalid_key')
        keys = sorted(value, key=lambda k: k.encode('utf-8'))
        return b'o' + str(len(keys)).encode() + b':' + b''.join(canonical(k, depth+1)+canonical(value[k], depth+1) for k in keys)
    raise ValueError('unsupported_type')


def digest(value):
    return 'sha256:' + hashlib.sha256(b'wls-canonical-v1\0' + canonical(value)).hexdigest()


def native_loads(raw):
    """Validate the shared envelope without coercing native JSON integer fields to floats."""
    loads(raw)
    return json.loads(raw, object_pairs_hook=unique)
