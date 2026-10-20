//! Calendar bins over the displayed projection only. This is not source coverage.
use std::collections::{BTreeMap, HashSet};
use serde_json::Value;
use crate::{results::utc_millis, view::Investigation};
use bevy_egui::egui;

#[derive(Debug, PartialEq, Eq)]
pub struct Bin {
    pub utc_hour: String,
    pub record_ids: Vec<String>,
}
#[derive(Debug, PartialEq, Eq)]
pub struct Availability {
    pub cutoff: String,
    pub shown_records: usize,
    pub bins: Vec<Bin>,
    pub unknown: Vec<String>,
    pub unsupported: Vec<String>,
    pub after_cutoff: Vec<String>,
}
/// The native view already bounds projections to 100 rows. Recheck before
/// allocation; do not collapse dates, fabricate empty hours or guess timezones.
pub fn prepare(rows: &[Value], cutoff: &str) -> Result<Availability, &'static str> {
    if rows.len() > 100 { return Err("availability_row_limit"); }
    let boundary = utc_millis(cutoff).ok_or("availability_cutoff_unavailable")?;
    let mut result = Availability { cutoff: cutoff.into(), shown_records: rows.len(),
        bins: vec![], unknown: vec![], unsupported: vec![], after_cutoff: vec![] };
    let mut bins = BTreeMap::<String, Vec<String>>::new();
    let mut ids = HashSet::new();
    for row in rows {
        let id = row["id"].as_str().filter(|s| !s.is_empty() && s.len() <= 256)
            .ok_or("availability_record_identity")?;
        if !ids.insert(id) { return Err("availability_duplicate_identity"); }
        let value = &row["availableAt"];
        if value.is_null() { result.unknown.push(id.into()); continue; }
        let Some(raw) = value.as_str() else { result.unsupported.push(id.into()); continue; };
        let Some(stamp) = utc_millis(raw) else { result.unsupported.push(id.into()); continue; };
        if stamp > boundary { result.after_cutoff.push(id.into()); continue; }
        // utc_millis verified the complete ASCII Gregorian UTC timestamp first.
        bins.entry(format!("{}:00:00Z", &raw[..13])).or_default().push(id.into());
    }
    result.bins = bins.into_iter().map(|(utc_hour, mut record_ids)| {
        record_ids.sort(); Bin { utc_hour, record_ids }
    }).collect();
    result.unknown.sort(); result.unsupported.sort(); result.after_cutoff.sort();
    Ok(result)
}

fn records(ui: &mut egui::Ui, ids: &[String], state: &mut Investigation) {
    for id in ids {
        if ui.selectable_label(state.selected_id.as_ref() == Some(id), id).clicked() {
            if let Err(error) = state.select(id) { state.error = Some(error); }
        }
    }
}
/// Text labels and ordinary keyboard-focusable controls accompany every bar.
/// Selection uses the same canonical row ID as map, table and evidence inspector.
pub fn draw(ui: &mut egui::Ui, rows: &[Value], cutoff: &str, state: &mut Investigation) {
    let chart = match prepare(rows, cutoff) {
        Ok(chart) => chart,
        Err(error) => { ui.label(format!("Availability chart unavailable: {error}")); return; }
    };
    ui.label(format!("Shown cutoff: {}", chart.cutoff));
    ui.small(format!("Records by usable UTC date and hour. Denominator: {} shown records. This is not source coverage or physical activity. Unshown hours are not measured zeros.", chart.shown_records));
    if chart.shown_records == 0 { ui.label("No records in this view; no availability distribution."); return; }
    egui::ScrollArea::vertical().id_salt("availability-calendar-bins").max_height(180.0).show(ui, |ui| {
        for bin in &chart.bins {
            ui.push_id(&bin.utc_hour, |ui| {
                ui.horizontal(|ui| {
                    ui.label(format!("{} · {} / {} records", bin.utc_hour, bin.record_ids.len(), chart.shown_records));
                    ui.add(egui::ProgressBar::new(bin.record_ids.len() as f32 / chart.shown_records as f32).desired_width(120.0));
                });
                ui.collapsing("Select a record in this hour", |ui| records(ui, &bin.record_ids, state));
            });
        }
        for (label, ids) in [("Unknown usable clock", &chart.unknown),
            ("Unsupported or invalid usable clock", &chart.unsupported),
            ("After shown cutoff — excluded from bins", &chart.after_cutoff)] {
            if !ids.is_empty() {
                ui.collapsing(format!("{label}: {} / {} records", ids.len(), chart.shown_records), |ui| records(ui, ids, state));
            }
        }
        if chart.bins.is_empty() { ui.label("No supported usable clocks at this cutoff; no dated bins."); }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn row(id: &str, stamp: Value) -> Value { json!({"id":id,"availableAt":stamp}) }
    #[test]
    fn full_dates_never_merge_equal_hours_and_rows_remain_literal() {
        let rows=vec![row("later",json!("2026-10-20T12:45:00Z")),row("earlier",json!("2026-10-19T12:02:00.125Z")),row("first",json!("2026-10-19T12:59:59Z"))];
        let original=rows.clone();let a=prepare(&rows,"2026-10-20T13:00:00Z").unwrap();
        assert_eq!(a.bins,vec![Bin{utc_hour:"2026-10-19T12:00:00Z".into(),record_ids:vec!["earlier".into(),"first".into()]},Bin{utc_hour:"2026-10-20T12:00:00Z".into(),record_ids:vec!["later".into()]}]);
        assert_eq!(a.shown_records,3);assert_eq!(rows,original);
    }
    #[test]
    fn calendar_transitions_are_sparse_without_invented_zero_hours() {
        let rows=vec![row("leap",json!("2000-02-29T23:59:59Z")),row("march",json!("2000-03-01T00:00:00Z")),row("year",json!("2001-01-01T00:00:00Z"))];
        let a=prepare(&rows,"2001-01-01T00:00:00Z").unwrap();
        assert_eq!(a.bins.iter().map(|b|b.utc_hour.as_str()).collect::<Vec<_>>(),vec!["2000-02-29T23:00:00Z","2000-03-01T00:00:00Z","2001-01-01T00:00:00Z"]);
    }
    #[test]
    fn exact_boundary_and_missing_unsupported_future_clocks_are_distinct() {
        let rows=vec![row("at",json!("2026-10-20T12:00:00.125Z")),row("future",json!("2026-10-20T12:00:00.126Z")),row("missing",Value::Null),row("calendar",json!("1900-02-29T12:00:00Z")),row("offset",json!("2026-10-20T12:00:00+00:00")),row("unicode",json!("é026-10-20T12:00:00Z")),row("number",json!(0))];
        let a=prepare(&rows,"2026-10-20T12:00:00.125Z").unwrap();
        assert_eq!(a.bins[0].record_ids,vec!["at"]);assert_eq!(a.after_cutoff,vec!["future"]);assert_eq!(a.unknown,vec!["missing"]);assert_eq!(a.unsupported,vec!["calendar","number","offset","unicode"]);
        assert_eq!(a.bins.iter().map(|b|b.record_ids.len()).sum::<usize>()+a.unknown.len()+a.unsupported.len()+a.after_cutoff.len(),a.shown_records);
    }
    #[test]
    fn empty_unknown_invalid_cutoff_and_profile_bound_never_invent_counts() {
        assert_eq!(prepare(&[],"2026-10-20T12:00:00Z").unwrap().shown_records,0);
        let a=prepare(&[row("a",Value::Null)],"2026-10-20T12:00:00Z").unwrap();assert!(a.bins.is_empty());assert_eq!(a.unknown,vec!["a"]);
        assert_eq!(prepare(&[],"unknown"),Err("availability_cutoff_unavailable"));
        assert_eq!(prepare(&vec![row("a",Value::Null);101],"2026-10-20T12:00:00Z"),Err("availability_row_limit"));
        let rows=(0..100).map(|i|row(&format!("r:{i}"),Value::Null)).collect::<Vec<_>>();assert_eq!(prepare(&rows,"2026-10-20T12:00:00Z").unwrap().unknown.len(),100);
        assert_eq!(prepare(&[row("a",Value::Null),row("a",Value::Null)],"2026-10-20T12:00:00Z"),Err("availability_duplicate_identity"));
    }
    #[test]
    fn stale_response_cannot_replace_shown_calendar_or_selection() {
        let mut state=Investigation::default();
        let original=json!({"id":"view:a","cutoff":"2026-10-19T13:00:00Z","parameters":[{"name":"product","value":"corridor"}],"rows":[row("a",json!("2026-10-19T12:00:00Z"))]});
        state.accept(0,Ok(original.clone()));state.generation=2;state.loading=true;
        let late=json!({"id":"view:late","cutoff":"2026-10-20T13:00:00Z","parameters":[{"name":"product","value":"corridor"}],"rows":[row("late",json!("2026-10-20T12:00:00Z"))]});
        state.accept(1,Ok(late));assert_eq!(state.projection,Some(original));assert_eq!(state.selected_id.as_deref(),Some("a"));assert!(state.loading);
        let p=state.projection.as_ref().unwrap();assert_eq!(prepare(p["rows"].as_array().unwrap(),p["cutoff"].as_str().unwrap()).unwrap().bins[0].utc_hour,"2026-10-19T12:00:00Z");
    }
    #[test]
    fn actual_ui_labels_full_date_cutoff_and_denominator() {
        fn text(shape:&egui::epaint::Shape,out:&mut String){match shape{egui::epaint::Shape::Text(t)=>{out.push_str(&t.galley.job.text);out.push('\n');},egui::epaint::Shape::Vec(v)=>for s in v{text(s,out)},_=>{}}}
        let rows=vec![row("a",json!("2026-10-19T12:00:00Z")),row("b",json!("2026-10-20T12:00:00Z"))];
        let mut state=Investigation::default();let ctx=egui::Context::default();let mut labels=String::new();
        let output=ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1440.0,900.0))),..Default::default()},|ctx|{egui::CentralPanel::default().show(ctx,|ui|draw(ui,&rows,"2026-10-20T13:00:00Z",&mut state));});
        for s in output.shapes{text(&s.shape,&mut labels)}
        for expected in ["2026-10-19T12:00:00Z","2026-10-20T12:00:00Z","2026-10-20T13:00:00Z","Denominator: 2 shown records","1 / 2 records"]{assert!(labels.contains(expected),"missing {expected}: {labels}");}
    }
}
