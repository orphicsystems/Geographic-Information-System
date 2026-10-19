//! Reader for the two bundled D1 schemas, not a general JSON-Schema engine.
use serde_json::Value;
use std::collections::BTreeSet;
fn shape(v: &Value, s: &Value) -> bool {
    if let Some(variants) = s["oneOf"].as_array() {
        if variants.iter().filter(|x| shape(v, x)).count() != 1 {
            return false;
        }
    }
    if s.get("const").is_some_and(|c| c != v) {
        return false;
    }
    if s["enum"]
        .as_array()
        .is_some_and(|values| !values.contains(v))
    {
        return false;
    }
    let is = |t: &str| match t {
        "object" => v.is_object(),
        "array" => v.is_array(),
        "string" => v.is_string(),
        "null" => v.is_null(),
        "boolean" => v.is_boolean(),
        "number" => v.is_number(),
        "integer" => v.as_f64().is_some_and(|x| x.fract() == 0.0),
        _ => false,
    };
    if let Some(t) = s.get("type") {
        if !t.as_str().map(is).unwrap_or_else(|| {
            t.as_array()
                .is_some_and(|ts| ts.iter().any(|t| t.as_str().is_some_and(is)))
        }) {
            return false;
        }
    }
    if let Some(o) = v.as_object() {
        if let Some(required) = s["required"].as_array() {
            if required
                .iter()
                .any(|r| !o.contains_key(r.as_str().unwrap()))
            {
                return false;
            }
        }
        if let Some(props) = s["properties"].as_object() {
            for (k, x) in o {
                if let Some(spec) = props.get(k) {
                    if !shape(x, spec) {
                        return false;
                    }
                } else if s["additionalProperties"] == false {
                    return false;
                }
            }
        }
    }
    if let Some(a) = v.as_array() {
        if s["minItems"].as_u64().is_some_and(|n| a.len() < n as usize)
            || s["maxItems"].as_u64().is_some_and(|n| a.len() > n as usize)
        {
            return false;
        }
        if let Some(item) = s.get("items") {
            if a.iter().any(|x| !shape(x, item)) {
                return false;
            }
        }
    }
    if let Some(t) = v.as_str() {
        if s["minLength"]
            .as_u64()
            .is_some_and(|n| t.chars().count() < n as usize)
            || s["maxLength"]
                .as_u64()
                .is_some_and(|n| t.chars().count() > n as usize)
        {
            return false;
        }
    }
    if let Some(n) = v.as_f64() {
        if s["minimum"].as_f64().is_some_and(|b| n < b)
            || s["maximum"].as_f64().is_some_and(|b| n > b)
        {
            return false;
        }
    }
    true
}
fn bounds(v: &Value, key: &str) -> bool {
    match v {
        Value::String(s) => {
            s.len()
                <= match key {
                    "text" => 4096,
                    "continuation_token" | "next_token" => 2048,
                    "message" => 512,
                    _ => 256,
                }
        }
        Value::Array(a) => a.iter().all(|x| bounds(x, key)),
        Value::Object(o) => o.iter().all(|(k, x)| bounds(x, k)),
        _ => true,
    }
}
pub fn validate(v: &Value) -> Result<(), &'static str> {
    let kind = v["schema"].as_str().ok_or("retrieval-schema")?;
    let raw = match kind {
        "wls.retrieval-request.v1" => {
            include_str!("../../../contracts/retrieval/wls.retrieval-request.v1.json")
        }
        "wls.retrieval-result.v1" => {
            include_str!("../../../contracts/retrieval/wls.retrieval-result.v1.json")
        }
        _ => return Err("retrieval-schema"),
    };
    let schema: Value = serde_json::from_str(raw).unwrap();
    if !shape(v, &schema) || !bounds(v, "") {
        return Err("retrieval-fields");
    }
    if kind == "wls.retrieval-request.v1" {
        for key in ["system_cutoff", "effective_at"] {
            if let Some(t) = v["temporal_scope"].get(key) {
                if !crate::map_contract::valid_time(t.as_str().unwrap()) {
                    return Err("retrieval-time-profile");
                }
            }
        }
        for key in [
            "entity_refs",
            "relation_type_refs",
            "analytical_operation_refs",
        ] {
            let a = v[key].as_array().unwrap();
            let unique: BTreeSet<_> = a.iter().map(|x| x.as_str().unwrap()).collect();
            if unique.len() != a.len() {
                return Err("duplicate-request-reference");
            }
        }
        if v["intent"]["type"] == "typed_plan" {
            let mut seen = BTreeSet::new();
            for node in v["intent"]["nodes"].as_array().unwrap() {
                let id = node["node_id"].as_str().unwrap();
                if seen.contains(id)
                    || node["input_refs"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .any(|r| !seen.contains(r.as_str().unwrap()))
                {
                    return Err("retrieval-ast-order");
                }
                seen.insert(id);
                if node["kind"] == "Semantic" && !v.get("model_profile_ref").is_some() {
                    return Err("model-profile-required");
                }
            }
        }
    } else {
        let ids:BTreeSet<_>=[&v["request_id"],&v["result_id"],&v["attempt_id"]].into_iter().map(|x|x.as_str().unwrap()).collect();if ids.len()!=3{return Err("retrieval-identity-collision");}
        if v["operation_status"]=="cancelled"&&v["coverage"]["state"]=="complete"{return Err("cancelled-coverage");}
        let complete = v["operation_status"] == "complete";
        let answer = v["answer_disposition"] == "complete";
        if v["branch_results"]
            .as_array()
            .unwrap()
            .iter()
            .any(|b| b["requirement"] == "required" && b["operation_status"] != "complete")
            && (complete || answer)
        {
            return Err("required-branch-incomplete");
        }
        if complete && v["coverage"]["state"] != "complete" {
            return Err("required-coverage-incomplete");
        }
        if !v["outputs"].as_array().unwrap().is_empty()
            && [
                "semantic_snapshot_ref",
                "build_manifest_ref",
                "current_access_attestation_ref",
                "exposure_manifest_ref",
            ]
            .iter()
            .any(|k| v.get(k).is_none())
        {
            return Err("delivery-binding-required");
        }
        if answer && !complete {
            return Err("answer-status-binding");
        }
        if v["page"]["terminal"].as_bool().unwrap() == v["page"].get("next_token").is_some() {
            return Err("retrieval-page-binding");
        }
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shared_wire_vectors() {
        let vectors: Value = serde_json::from_str(include_str!(
            "../../../contracts/retrieval/conformance.json"
        ))
        .unwrap();
        for vector in vectors.as_array().unwrap() {
            let result = crate::codec::parse(vector["raw"].as_str().unwrap())
                .and_then(|v| validate(&v).map(|_| v).map_err(str::to_owned));
            assert_eq!(
                result.is_ok(),
                vector["accept"].as_bool().unwrap(),
                "{}",
                vector["name"]
            );
        }
    }
}
