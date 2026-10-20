use rustgis_geom::{Coord, haversine_m};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::io::{self, Read};
mod raster;
mod intersection;
#[allow(dead_code)]
#[path="../../../apps/bevy-dashboard/src/codec.rs"]mod codec;
pub use raster::DataError;
pub type Result<T,E=DataError> = std::result::Result<T,E>;
const LIMIT: usize = 1_048_576;
fn source_operation(r: &Value) -> bool {
    matches!(r["operation"].as_str(), Some("wls.geo.inspect-source.v1"
        | "wls.geo.read-features.v1" | "wls.geo.read-raster-window.v1"))
}
fn coordinate(v: &Value) -> Result<Coord, String> {
    let a = v.as_array().ok_or("coordinate-array")?;
    if a.len() != 2 {
        return Err("two-dimensional-coordinate-required".into());
    }
    let x = a[0].as_f64().ok_or("longitude-number")?;
    let y = a[1].as_f64().ok_or("latitude-number")?;
    if !x.is_finite()
        || !y.is_finite()
        || !(-180.0..=180.0).contains(&x)
        || !(-90.0..=90.0).contains(&y)
    {
        return Err("coordinate-range".into());
    }
    Ok(Coord::new(x, y))
}
fn bbox(v: &Value) -> Result<[f64; 4], String> {
    let a = v.as_array().ok_or("bbox-required")?;
    if a.len() != 4 {
        return Err("bbox-length".into());
    }
    let first = coordinate(&json!([a[0], a[1]]))?;
    let last = coordinate(&json!([a[2], a[3]]))?;
    if first.y > last.y {
        return Err("bbox-latitude-order".into());
    }
    Ok([first.x, first.y, last.x, last.y])
}
fn inside(p: Coord, b: [f64; 4]) -> bool {
    let lon = if b[0] <= b[2] {
        p.x >= b[0] && p.x <= b[2]
    } else {
        p.x >= b[0] || p.x <= b[2]
    };
    lon && p.y >= b[1] && p.y <= b[3]
}
fn run(r: &Value) -> Result<Value, String> {
    let obj = r.as_object().ok_or("request-object")?;
    if obj.len()!=5||obj.keys().any(|k| {
        !["operation", "crs", "verticalDatum", "payload", "inputRef"].contains(&k.as_str())
    }) {
        return Err("unknown-request-field".into());
    }
    if r["crs"] != "EPSG:4326" || !r["verticalDatum"].is_null() {
        return Err("unsupported-crs-or-vertical-transform".into());
    }
    if !r["inputRef"]
        .as_str()
        .is_some_and(|s| !s.is_empty() && s.len() <= 256)
    {
        return Err("retained-input-reference-required".into());
    }
    let p = &r["payload"];
    let result = match r["operation"].as_str().ok_or("operation-required")? {
        "wls.geo.distance.v1" => {
            let a = coordinate(&p["from"])?;
            let b = coordinate(&p["to"])?;
            json!({"distanceM":haversine_m(a,b),"method":"rustgis-geom::haversine_m","earthRadiusM":rustgis_geom::EARTH_RADIUS_M,
                "precisionClaim":"spherical approximation; not survey-grade"})
        }
        "wls.geo.inspect-source.v1" | "wls.geo.read-features.v1" => {
            if p["source"]["type"] != "FeatureCollection" {
                return Err("only-inline-geojson-featurecollection-qualified".into());
            }
            let features = p["source"]["features"]
                .as_array()
                .ok_or("features-required")?;
            if features.len() > 1000 {
                return Err("feature-count-limit".into());
            }
            let window = bbox(&p["bbox"])?;
            let fields = p["fields"].as_array().ok_or("field-allowlist-required")?;
            if fields.len() > 16 || fields.iter().any(|f| !f.is_string()) {
                return Err("field-limit".into());
            }
            let mut rows = Vec::new();
            for f in features {
                if f["type"] != "Feature" || f["geometry"]["type"] != "Point" {
                    return Err("only-point-features-qualified".into());
                }
                let c = coordinate(&f["geometry"]["coordinates"])?;
                if inside(c, window) {
                    let mut props = serde_json::Map::new();
                    for field in fields {
                        let key = field.as_str().ok_or("field-string")?;
                        if let Some(v) = f["properties"].get(key) {
                            props.insert(key.to_owned(), v.clone());
                        }
                    }
                    rows.push(json!({"id":f["id"],"geometry":f["geometry"],"properties":props}));
                }
            }
            json!({"sourceFeatureCount":features.len(),"returnedFeatureCount":rows.len(),"features":rows,
                "format":"GeoJSON Point subset","boundedBeforeParseBytes":LIMIT})
        }
        "wls.geo.route-region-intersection.v1" => intersection::run(p,false)?,
        "wls.geo.region-intersection.v1" => intersection::run(p,true)?,
        "wls.geo.read-raster-window.v1" => raster::read_window(p)?,
        _ => return Err("operation-not-registered".into()),
    };
    let mut output =
        json!({"schema":"wls.geospatial-result.v1","operation":r["operation"],"inputRef":r["inputRef"],
        "inputDigest":format!("sha256:{:x}",Sha256::digest(serde_json::to_vec(r).map_err(|_|"serialization")?)),
        "horizontalCrs":"EPSG:4326","axisOrder":"longitude,latitude","verticalDatum":null,"result":result,
        "limitations":["Only explicitly supported EPSG:4326 geometry or bounded retained tiled TIFF windows; no datum-grid, vertical or survey-precision qualification."]});
    if source_operation(r) {
        // An explicit new source result profile avoids reinterpreting historical
        // geometry digests, which hash serde JSON bytes rather than this codec.
        output["schema"] = json!("wls.geospatial-source-result.v1");
        output["inputDigestCodec"] = json!("wls-canonical-v1");
        output["inputDigest"] = json!(codec::digest(r)?);
    }
    Ok(output)
}
fn main() {
    if std::env::args().nth(1).as_deref()==Some("--fixture-cog"){
        use std::io::Write;
        let _=io::stdout().write_all(&raster::cog::example(128,64));
        return;
    }
    let mut raw = Vec::new();
    let value = io::stdin()
        .take((LIMIT + 1) as u64)
        .read_to_end(&mut raw)
        .map_err(|_| "stdin-failed".to_string())
        .and_then(|_| {
            if raw.len() > LIMIT {
                return Err("input-byte-limit".into());
            }
            let parsed = codec::parse(std::str::from_utf8(&raw).map_err(|_|"invalid-utf8")?)?;
            // Source requests use the shared binary64 parser. Preserve the
            // historical geometry parser and byte-digest contract unchanged.
            let r: Value = if source_operation(&parsed) { parsed } else {
                serde_json::from_slice(&raw).map_err(|_| "invalid-json".to_string())?
            };
            run(&r)
        });
    match value {
        Ok(v) => println!("{v}"),
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(2);
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn request(op: &str, p: Value) -> Value {
        json!({"operation":op,"payload":p,"crs":"EPSG:4326","verticalDatum":null,"inputRef":"fixture:geo"})
    }
    #[test]
    fn distance_dateline_and_poles() {
        let v = run(&request(
            "wls.geo.distance.v1",
            json!({"from":[179,0],"to":[-179,0]}),
        ))
        .unwrap();
        assert!((v["result"]["distanceM"].as_f64().unwrap() - 222390.16).abs() < 1.0);
        let v = run(&request(
            "wls.geo.distance.v1",
            json!({"from":[0,90],"to":[180,90]}),
        ))
        .unwrap();
        assert!(v["result"]["distanceM"].as_f64().unwrap() < 1e-6);
    }
    #[test]
    fn refuses_unsupported_frames_and_missing_raster_bytes() {
        let mut r = request("wls.geo.distance.v1", json!({"from":[0,0],"to":[0,0]}));
        r["crs"] = json!("EPSG:4267");
        assert!(run(&r).is_err());
        r["crs"] = json!("EPSG:4326");
        r["verticalDatum"] = json!("NAVD88");
        assert!(run(&r).is_err());
        assert!(run(&request("wls.geo.read-raster-window.v1", json!({}))).is_err());
    }
    #[test]
    fn dateline_bbox_and_field_allowlist() {
        let source = json!({"type":"FeatureCollection","features":[{"type":"Feature","id":"a","geometry":{"type":"Point","coordinates":[179,0]},"properties":{"label":"A","secret":"hidden"}},{"type":"Feature","id":"b","geometry":{"type":"Point","coordinates":[0,0]},"properties":{}}]});
        let v = run(&request(
            "wls.geo.read-features.v1",
            json!({"source":source,"bbox":[170,-10,-170,10],"fields":["label"]}),
        ))
        .unwrap();
        assert_eq!(v["result"]["returnedFeatureCount"], 1);
        assert!(
            v["result"]["features"][0]["properties"]
                .get("secret")
                .is_none()
        );
    }
}
