//! Explicit exact-number transport: preserve representation; do not silently reduce or round.
use serde_json::Value;
fn integer(s: &str, signed: bool) -> bool {
    if signed && s == "0" { return true; }
    let digits = if signed { s.strip_prefix('-').unwrap_or(s) } else { s };
    !digits.is_empty() && !digits.starts_with('0') && digits.bytes().all(|b| b.is_ascii_digit())
}
pub fn validate(value: &Value) -> bool {
    let Some(obj) = value.as_object() else {return false;};
    match value["kind"].as_str() {
        Some("rational") => {
            if obj.len()!=3 {return false;}
            let (Some(n),Some(d))=(value["numerator"].as_str(),value["denominator"].as_str()) else{return false;};
            n.len()<=129 && d.len()<=128 && integer(n,true) && integer(d,false)
        },
        Some("decimal") => {
            if obj.len()!=2 {return false;}
            let Some(s)=value["value"].as_str() else{return false;};
            if s.len()>128{return false;}
            let unsigned=s.strip_prefix('-').unwrap_or(s);
            let mut parts=unsigned.split('.');
            let whole=parts.next().unwrap_or("");
            if !(whole=="0"||integer(whole,false)){return false;}
            if let Some(fraction)=parts.next(){if fraction.is_empty()||!fraction.bytes().all(|b|b.is_ascii_digit()){return false;}}
            parts.next().is_none()
        },_=>false
    }
}
#[cfg(test)]mod tests{
use super::*;
#[test]fn shared_exact_number_vectors(){
 let vectors:Value=serde_json::from_str(include_str!("../../../contracts/golden-vectors/exact-numbers.json")).unwrap();
 for v in vectors.as_array().unwrap(){assert_eq!(validate(&v["value"]),v["accept"].as_bool().unwrap(),"{}",v["id"]);}
}
}
