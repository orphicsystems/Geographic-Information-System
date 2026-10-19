//! Retained scientific fixtures are read models. Rendering never invokes a provider.
use crate::codec;
use bevy_egui::egui;
use serde_json::Value;
use sha2::{Digest, Sha256};

pub struct Store {
    pub document: Value,
    pub preview: Preview,
    pub linked_result: String,
}
pub struct Preview {
    pub points: Vec<[f64; 3]>,
    pub arcs: Vec<f64>,
    pub source_result: String,
}
fn utc_key(t: &str) -> Result<String, String> {
    let base = t
        .strip_suffix('Z')
        .or_else(|| t.strip_suffix("+00:00"))
        .ok_or("UTC required")?;
    let (whole, fraction) = base.split_once('.').unwrap_or((base, ""));
    if whole.len() != 19 || fraction.len() > 6 || !fraction.bytes().all(|b| b.is_ascii_digit()) {
        return Err("timestamp precision".into());
    }
    Ok(format!("{whole}.{fraction:0<6}"))
}
pub fn parse_store(raw: &str) -> Result<Value, String> {
    let v = codec::parse(raw)?;
    if v["schema"] != "wls.scientific-inspector.v1" || v["dataMode"] != "synthetic-author-owned" {
        return Err("inspector schema".into());
    }
    let mut body = v.clone();
    body.as_object_mut()
        .ok_or("inspector object")?
        .remove("contentDigest");
    if codec::digest(&body)? != v["contentDigest"].as_str().unwrap_or("") {
        return Err("inspector digest".into());
    }
    let rows = v["walkthroughs"].as_array().ok_or("walkthrough array")?;
    if rows.len() != 4 {
        return Err("four bounded walkthroughs required".into());
    }
    let mut ids = std::collections::HashSet::new();
    for row in rows {
        if !ids.insert(row["id"].as_str().ok_or("walkthrough identity")?) {
            return Err("duplicate walkthrough".into());
        }
        if utc_key(row["availableAt"].as_str().ok_or("available time")?)?
            > utc_key(row["cutoff"].as_str().ok_or("view cutoff")?)?
        {
            return Err("result unavailable at view cutoff".into());
        }
        if row["context"]["verificationScope"].as_str().is_none() {
            return Err("scoped verification required".into());
        }
    }
    Ok(v)
}
pub fn parse_preview(raw: &str) -> Result<Preview, String> {
    // Deliberately stricter than the native 16 MiB limit: WLS display ingress is 1 MiB/depth 32.
    let v = codec::parse(raw)?;
    let obj = v.as_object().ok_or("preview object")?;
    let fields = [
        "format",
        "role",
        "coordinates",
        "units",
        "geometry",
        "curvature",
        "source_result_id",
        "arc_lengths",
        "positions",
    ];
    if obj.len() != fields.len() || fields.iter().any(|f| !obj.contains_key(*f)) {
        return Err("preview fields".into());
    }
    if v["format"] != "csr-polyline-view.v1"
        || v["role"] != "visualization-only"
        || v["coordinates"] != "csr-ambient-x0-x1-x2"
        || v["units"] != "model-unit"
    {
        return Err("local visual-only frame required".into());
    }
    let k = v["curvature"]
        .as_i64()
        .or_else(|| {
            v["curvature"]
                .as_f64()
                .filter(|x| x.fract() == 0.0)
                .map(|x| x as i64)
        })
        .ok_or("curvature")?;
    let geometry = match k {
        0 => "euclidean-plane",
        1 => "unit-sphere",
        -1 => "hyperbolic-plane",
        _ => return Err("geometry curvature".into()),
    };
    if v["geometry"] != geometry {
        return Err("geometry mismatch".into());
    }
    let rows = v["positions"].as_array().ok_or("positions")?;
    let arc = v["arc_lengths"].as_array().ok_or("arc lengths")?;
    if rows.len() < 2 || rows.len() > 100_000 || arc.len() != rows.len() {
        return Err("preview point limit or shape".into());
    }
    let mut points = Vec::with_capacity(rows.len());
    let mut arcs = Vec::with_capacity(rows.len());
    for (i, row) in rows.iter().enumerate() {
        let a = row.as_array().ok_or("position row")?;
        if a.len() != 3 {
            return Err("position dimension".into());
        }
        let mut p = [0.0; 3];
        for j in 0..3 {
            p[j] = a[j].as_f64().ok_or("numeric coordinate")?;
            if !p[j].is_finite() || p[j].abs() > f32::MAX as f64 {
                return Err("render coordinate range".into());
            }
        }
        let s = arc[i].as_f64().ok_or("numeric arc")?;
        if !s.is_finite() || s < 0.0 || arcs.last().is_some_and(|old| *old >= s) {
            return Err("ordered nonnegative arc lengths".into());
        }
        points.push(p);
        arcs.push(s);
    }
    let id = v["source_result_id"].as_str().ok_or("source result text")?;
    if id.trim().is_empty() || id.len() > 512 {
        return Err("source result text limit".into());
    }
    Ok(Preview {
        points,
        arcs,
        source_result: id.to_owned(),
    })
}
fn unhex(s: &str) -> Result<Vec<u8>, String> {
    if s.len() % 2 != 0 {
        return Err("hex bytes".into());
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).map_err(|_| "hex bytes".into()))
        .collect()
}
pub fn resolve_link(raw: &str, p: &Preview) -> Result<String, String> {
    let v = codec::parse(raw)?;
    if v["schema"] != "wls.preview-ledger-link.v1" || v["sourceResultId"] != p.source_result {
        return Err("Ledger result reference".into());
    }
    let bytes = unhex(v["bytesHex"].as_str().ok_or("Ledger original bytes")?)?;
    let hash = format!("sha256:{:x}", Sha256::digest(&bytes));
    if v["artifactDigest"] != hash
        || v["row"]["data"]["candidate"]["provenance"]["artifactDigest"] != hash
        || v["row"]["recordId"] != p.source_result
    {
        return Err("Ledger byte binding".into());
    }
    let result = codec::parse(std::str::from_utf8(&bytes).map_err(|_| "UTF-8 result")?)?;
    if result["result_id"] != p.source_result
        || result["data"]["nativeOutput"]["positions"] != serde_json::json!(p.points)
        || result["data"]["nativeOutput"]["arcLengths"] != serde_json::json!(p.arcs)
    {
        return Err("preview does not match retained native coordinates".into());
    }
    Ok(p.source_result.clone())
}
impl Store {
    pub fn load() -> Result<Self, String> {
        let document = parse_store(include_str!("../../../fixtures/followup/inspector.json"))?;
        let preview = parse_preview(include_str!("../../../fixtures/followup/preview.json"))?;
        let linked_result = resolve_link(
            include_str!("../../../fixtures/followup/preview-link.json"),
            &preview,
        )?;
        Ok(Self {
            document,
            preview,
            linked_result,
        })
    }
}
pub fn retained() -> &'static Result<Store, String> {
    static STORE: std::sync::OnceLock<Result<Store, String>> = std::sync::OnceLock::new();
    STORE.get_or_init(Store::load)
}
fn fields(ui: &mut egui::Ui, value: &Value, depth: usize) {
    if depth > 8 {
        return;
    }
    match value {
        Value::Object(o) => {
            for (k, v) in o {
                ui.push_id(k, |ui| {
                    if v.is_object() || v.is_array() {
                        ui.collapsing(k, |ui| fields(ui, v, depth + 1));
                    } else {
                        ui.label(format!(
                            "{k}: {}",
                            if v.is_null() {
                                "unknown / unavailable".into()
                            } else {
                                v.to_string()
                            }
                        ));
                    }
                });
            }
        }
        Value::Array(a) => {
            for (i, v) in a.iter().enumerate() {
                ui.push_id(i, |ui| fields(ui, v, depth + 1));
            }
        }
        _ => {
            ui.label(if value.is_null() {
                "unknown / unavailable".into()
            } else {
                value.to_string()
            });
        }
    }
}
pub fn draw(ctx: &egui::Context, store: &Store, selected: &mut usize) {
    let rows = store.document["walkthroughs"]
        .as_array()
        .expect("validated store");
    *selected = (*selected).min(rows.len() - 1);
    egui::TopBottomPanel::bottom("science-clock").show(ctx,|ui|{
        let row=&rows[*selected];ui.strong("RETAINED FIXTURE · READ ONLY");
        ui.label(format!("Input cutoff {} | Result usable {} | View cutoff {}",row["inputCutoff"],row["availableAt"],row["cutoff"]));
        ui.small("Opening this view performs no collection, calibration or replay. Explicit replay through NCP creates a new occurrence; old evidence stays unchanged.");
    });
    egui::SidePanel::right("science-inspector")
        .min_width(360.)
        .show(ctx, |ui| {
            ui.heading("Scientific evidence inspector");
            let row = &rows[*selected];
            ui.small(row["id"].as_str().unwrap_or("unknown"));
            ui.small(row["packetDigest"].as_str().unwrap_or("unknown"));
            egui::ScrollArea::vertical().show(ui, |ui| {
                fields(ui, &row["context"], 0);
                ui.separator();
                ui.strong("Separate verification scopes");
                fields(ui, &row["findings"], 0);
                ui.collapsing("Retained NCP identities", |ui| {
                    fields(ui, &row["executionRefs"], 0);
                    fields(ui, &row["resultRefs"], 0);
                });
            });
        });
    egui::CentralPanel::default().show(ctx,|ui|{
        ui.heading("MEASUREMENT / TIME / SCIENTIFIC CONTRACTS");
        ui.label("Author-owned synthetic walkthroughs · source accuracy and decision usefulness unqualified");
        ui.horizontal(|ui|{for(i,row)in rows.iter().enumerate(){if ui.selectable_label(*selected==i,row["label"].as_str().unwrap_or("unknown")).clicked(){*selected=i;}}});
        ui.separator();let row=&rows[*selected];
        if row["label"]=="geometry" {
            ui.strong("VISUALIZATION ONLY · LOCAL MODEL · MODEL UNITS");ui.label("Sampled analytic geometry; no WGS84, freight route or continuous clearance certificate.");
            let (rect,_)=ui.allocate_exact_size(egui::vec2(ui.available_width(),260.),egui::Sense::hover());
            ui.painter().rect_filled(rect,4.,egui::Color32::from_rgb(12,18,25));
            let p=&store.preview.points;let minx=p.iter().map(|p|p[0]).fold(f64::INFINITY,f64::min);let maxx=p.iter().map(|p|p[0]).fold(f64::NEG_INFINITY,f64::max);
            let miny=p.iter().map(|p|p[1]).fold(f64::INFINITY,f64::min);let maxy=p.iter().map(|p|p[1]).fold(f64::NEG_INFINITY,f64::max);
            let scale=((rect.width()-40.)as f64/(maxx-minx).max(1e-9)).min((rect.height()-40.)as f64/(maxy-miny).max(1e-9));
            let render=|p:[f64;3]|egui::pos2(rect.left()+20.+((p[0]-minx)*scale)as f32,rect.bottom()-20.-((p[1]-miny)*scale)as f32);
            for pair in p.windows(2){ui.painter().line_segment([render(pair[0]),render(pair[1])],egui::Stroke::new(3.,egui::Color32::LIGHT_BLUE));}
            ui.label(format!("Retained Ledger fixture readback: {}",store.linked_result));
            ui.collapsing("Coordinate table / accessible geometry alternative",|ui|{egui::ScrollArea::vertical().max_height(170.).show(ui,|ui|{for(i,p)in p.iter().enumerate(){ui.label(format!("{} · s={:.6} · x={:.6} y={:.6} z={:.6}",i,store.preview.arcs[i],p[0],p[1],p[2]));}});});
        } else {ui.label("Use the linked inspector to inspect clocks, quality, quantity basis, uncertainty knowledge and exclusions. Tab navigates controls; Enter opens a focused disclosure.");}
        ui.separator();fields(ui,&row["findings"],0);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn retained_store_and_preview_resolve_without_workers() {
        let s = Store::load().unwrap();
        assert_eq!(s.preview.points.len(), 17);
        assert_eq!(s.document["walkthroughs"].as_array().unwrap().len(), 4);
    }
    #[test]
    fn unknown_result_or_coordinate_mutation_cannot_gain_evidence_link() {
        let s = Store::load().unwrap();
        let mut p = s.preview;
        p.points[0][0] += 1.;
        assert!(
            resolve_link(
                include_str!("../../../fixtures/followup/preview-link.json"),
                &p
            )
            .is_err()
        );
        p.source_result = "caller-text:unknown".into();
        assert!(
            resolve_link(
                include_str!("../../../fixtures/followup/preview-link.json"),
                &p
            )
            .is_err()
        );
    }
    #[test]
    fn preview_rejects_schema_coercion_duplicates_and_wgs84() {
        let raw = include_str!("../../../fixtures/followup/preview.json");
        for bad in [
            raw.replace("visualization-only", "measurement"),
            raw.replace("csr-ambient-x0-x1-x2", "WGS84"),
            raw.replace("\"curvature\": 0", "\"curvature\": true"),
            raw.replacen("{", "{\"role\":\"visualization-only\",", 1),
        ] {
            assert!(parse_preview(&bad).is_err());
        }
    }
    #[test]
    fn all_four_inspectors_render_cpu_and_keep_source_coordinates() {
        let s = Store::load().unwrap();
        let before = s.preview.points.clone();
        let ctx = egui::Context::default();
        for mut selected in 0..4 {
            let out = ctx.run(
                egui::RawInput {
                    screen_rect: Some(egui::Rect::from_min_size(
                        egui::Pos2::ZERO,
                        egui::vec2(1440., 900.),
                    )),
                    ..Default::default()
                },
                |ctx| draw(ctx, &s, &mut selected),
            );
            assert!(!out.shapes.is_empty());
        }
        assert_eq!(s.preview.points, before);
    }
}
