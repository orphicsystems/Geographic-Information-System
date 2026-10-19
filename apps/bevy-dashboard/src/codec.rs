use serde_json::{Map, Number, Value};
use sha2::{Digest, Sha256};

/// JSON numbers follow the shared binary64 policy, independent of serde's
/// integer/float storage variant. Negative zero is not an unsigned offset.
pub fn safe_u64(v: &Value) -> Option<u64> {
    v.as_f64().filter(|n| n.is_finite() && !n.is_sign_negative()
        && n.fract() == 0.0 && *n <= 9_007_199_254_740_991.0).map(|n| n as u64)
}

pub fn parse(raw: &str) -> Result<Value, String> {
    if raw.len() > 1_048_576 {
        return Err("size_limit".into());
    }
    let mut p = Parser { raw, i: 0 };
    let v = p.value(0)?;
    p.ws();
    if p.i != raw.len() {
        return Err("trailing_input".into());
    }
    Ok(v)
}
struct Parser<'a> {
    raw: &'a str,
    i: usize,
}
impl Parser<'_> {
    fn byte(&self) -> u8 {
        self.raw.as_bytes().get(self.i).copied().unwrap_or(0)
    }
    fn ws(&mut self) {
        while matches!(self.byte(), b' ' | b'\t' | b'\n' | b'\r') {
            self.i += 1;
        }
    }
    fn string(&mut self) -> Result<String, String> {
        let start = self.i;
        self.i += 1;
        while self.i < self.raw.len() {
            let b = self.byte();
            self.i += 1;
            if b == b'\\' {
                self.i += 1;
            } else if b == b'"' {
                return serde_json::from_str(&self.raw[start..self.i])
                    .map_err(|_| "invalid_string".into());
            }
        }
        Err("invalid_string".into())
    }
    fn value(&mut self, depth: usize) -> Result<Value, String> {
        if depth > 32 {
            return Err("depth_limit".into());
        }
        self.ws();
        match self.byte() {
            b'"' => Ok(Value::String(self.string()?)),
            b'{' | b'[' => {
                let object = self.byte() == b'{';
                let end = if object { b'}' } else { b']' };
                self.i += 1;
                self.ws();
                let mut map = Map::new();
                let mut list = Vec::new();
                if self.byte() == end {
                    self.i += 1;
                    return Ok(if object {
                        Value::Object(map)
                    } else {
                        Value::Array(list)
                    });
                }
                loop {
                    self.ws();
                    if object {
                        if self.byte() != b'"' {
                            return Err("invalid_key".into());
                        }
                        let key = self.string()?;
                        self.ws();
                        if self.byte() != b':' {
                            return Err("invalid_colon".into());
                        }
                        self.i += 1;
                        if map.contains_key(&key) {
                            return Err("duplicate_key".into());
                        }
                        map.insert(key, self.value(depth + 1)?);
                    } else {
                        list.push(self.value(depth + 1)?);
                    }
                    self.ws();
                    if self.byte() == end {
                        self.i += 1;
                        break;
                    }
                    if self.byte() != b',' {
                        return Err("invalid_delimiter".into());
                    }
                    self.i += 1;
                }
                Ok(if object {
                    Value::Object(map)
                } else {
                    Value::Array(list)
                })
            }
            _ => {
                for (token, value) in [
                    ("true", Value::Bool(true)),
                    ("false", Value::Bool(false)),
                    ("null", Value::Null),
                ] {
                    if self.raw[self.i..].starts_with(token) {
                        self.i += token.len();
                        return Ok(value);
                    }
                }
                let start = self.i;
                while matches!(self.byte(), b'0'..=b'9' | b'-' | b'+' | b'.' | b'e' | b'E') {
                    self.i += 1;
                }
                let token = &self.raw[start..self.i];
                let _: Value = serde_json::from_str(token).map_err(|_| "invalid_numeric")?;
                let n: f64 = token.parse().map_err(|_| "invalid_numeric")?;
                if !n.is_finite() || n.fract() == 0.0 && n.abs() > 9_007_199_254_740_991.0 {
                    return Err("invalid_numeric".into());
                }
                if n == 0.0
                    && token
                        .split(['e', 'E'])
                        .next()
                        .unwrap_or("")
                        .bytes()
                        .any(|b| (b'1'..=b'9').contains(&b))
                {
                    return Err("underflow".into());
                }
                Number::from_f64(n)
                    .map(Value::Number)
                    .ok_or_else(|| "invalid_numeric".into())
            }
        }
    }
}
fn encode(v: &Value, out: &mut Vec<u8>, depth: usize) -> Result<(), String> {
    if depth > 32 {
        return Err("depth_limit".into());
    }
    match v {
        Value::Null => out.push(b'n'),
        Value::Bool(b) => out.push(if *b { b't' } else { b'f' }),
        Value::Number(n) => {
            let n = n.as_f64().ok_or("invalid_numeric")?;
            if !n.is_finite() || n.fract() == 0.0 && n.abs() > 9_007_199_254_740_991.0 {
                return Err("invalid_numeric".into());
            }
            out.extend_from_slice(format!("d{:016x}", n.to_bits()).as_bytes());
        }
        Value::String(s) => {
            out.extend_from_slice(format!("s{}:", s.len()).as_bytes());
            out.extend_from_slice(s.as_bytes());
        }
        Value::Array(a) => {
            out.extend_from_slice(format!("a{}:", a.len()).as_bytes());
            for x in a {
                encode(x, out, depth + 1)?;
            }
        }
        Value::Object(o) => {
            out.extend_from_slice(format!("o{}:", o.len()).as_bytes());
            let mut keys: Vec<_> = o.keys().collect();
            keys.sort_by(|a, b| a.as_bytes().cmp(b.as_bytes()));
            for k in keys {
                encode(&Value::String(k.clone()), out, depth + 1)?;
                encode(&o[k], out, depth + 1)?;
            }
        }
    }
    Ok(())
}
pub fn digest(v: &Value) -> Result<String, String> {
    let mut bytes = b"wls-canonical-v1\0".to_vec();
    encode(v, &mut bytes, 0)?;
    Ok(format!("sha256:{:x}", Sha256::digest(bytes)))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unsigned_fields_use_numeric_policy_not_json_storage_variants() {
        for raw in ["0", "12", "12.0", "12e0", "9007199254740991"] {
            assert!(safe_u64(&parse(raw).unwrap()).is_some(), "{raw}");
        }
        for raw in ["-0", "-0.0", "-1", "12.5", "null", "\"12\""] {
            assert!(safe_u64(&parse(raw).unwrap()).is_none(), "{raw}");
        }
    }
    #[test]
    fn shared_golden_vectors() {
        let vectors: Value = serde_json::from_str(include_str!(
            "../../../contracts/golden-vectors/serialization.json"
        ))
        .unwrap();
        for v in vectors.as_array().unwrap() {
            let result = parse(v["json"].as_str().unwrap());
            if v["accept"] == true {
                assert_eq!(
                    digest(&result.unwrap()).unwrap(),
                    v["digest"].as_str().unwrap(),
                    "{}",
                    v["id"]
                );
            } else {
                assert!(result.is_err(), "{}", v["id"]);
            }
        }
    }
}
