//! Read-only path presentation. Prepare on the read worker, never in a frame
//! callback. This neither expands a graph nor interprets an edge's semantics.
use bevy_egui::egui;
use serde_json::Value;
use std::collections::HashSet;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Reference { pub id: String, pub revision: String }
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Path { pub records: Vec<Reference>, pub edges: Vec<Reference>, pub state: u16 }
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Group { pub stage: String, pub status: String, pub paths: Vec<Path> }
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GraphPaths { pub artifact: String, pub snapshot: String, pub groups: Vec<Group>, pub total: usize }
#[derive(Default)]
pub struct Navigation { pub group: usize, pub page: usize }

fn text(v: &Value) -> Result<&str, String> {
    v.as_str().filter(|s| !s.is_empty() && s.len() <= 256).ok_or("graph-path-reference".into())
}
fn status(v: &Value) -> Result<&str, String> {
    v.as_str().filter(|s| matches!(*s, "complete" | "partial")).ok_or("graph-path-status".into())
}
fn fields(v: &Value, names: &[&str]) -> bool {
    v.as_object().is_some_and(|o| o.len() == names.len() && names.iter().all(|k| o.contains_key(*k)))
}
fn reference(v: &Value) -> Result<Reference, String> {
    if !fields(v, &["id", "revision"]) { return Err("graph-path-reference".into()); }
    Ok(Reference { id: text(&v["id"])?.into(), revision: text(&v["revision"])?.into() })
}
fn paths(v: &Value) -> Result<Vec<Path>, String> {
    let list = v.as_array().filter(|a| a.len() <= 256).ok_or("graph-path-budget")?;
    list.iter().map(|p| {
        if !fields(p, &["records", "edges", "state"]) { return Err("graph-path-shape".into()); }
        let records = p["records"].as_array().filter(|a| !a.is_empty() && a.len() <= 4).ok_or("graph-path-shape")?;
        let edges = p["edges"].as_array().filter(|a| a.len() + 1 == records.len()).ok_or("graph-path-shape")?;
        let state = crate::codec::safe_u64(&p["state"]).filter(|n| *n <= 65535).ok_or("graph-path-shape")? as u16;
        let records = records.iter().map(reference).collect::<Result<Vec<_>, _>>()?;
        let edges = edges.iter().map(reference).collect::<Result<Vec<_>, _>>()?;
        for refs in [&records, &edges] {
            if refs.iter().map(|r| (&r.id, &r.revision)).collect::<HashSet<_>>().len() != refs.len() {
                return Err("graph-path-cycle".into());
            }
        }
        Ok(Path { records, edges, state })
    }).collect()
}
pub fn prepare(result: &Value, artifact: &Value) -> Result<Option<GraphPaths>, String> {
    let p = &artifact["value"];
    if p["schema"] != "wls.retrieval-kernel-result.v1" { return Ok(None); }
    if artifact["schema"] != "wls.retrieval-artifact.v1"
        || artifact["id"] != result["outputs"][0]["ref"]
        || artifact["id"] != result["candidate_manifest_ref"]
        || artifact["id"] != result["evidence_paths_ref"]
        || p["snapshot_ref"] != result["semantic_snapshot_ref"] {
        return Err("graph-path-binding".into());
    }
    let id = text(&artifact["id"])?;
    let snapshot = text(&p["snapshot_ref"])?;
    if p.get("plan").is_some() && p.get("graph").is_some() { return Err("graph-path-mixed-profile".into()); }
    let mut groups = vec![];
    if let Some(plan) = p.get("plan") {
        status(&plan["status"])?;
        let stages = plan["stages"].as_array().filter(|a| !a.is_empty() && a.len() <= 16).ok_or("graph-path-stage-budget")?;
        let mut seen = HashSet::new();
        for s in stages {
            let stage = text(&s["node_id"])?;
            if !seen.insert(stage) { return Err("graph-path-stage".into()); }
            groups.push(Group { stage: stage.into(), status: status(&s["status"])?.into(), paths: paths(&s["evidence_paths"])? });
        }
    } else {
        groups.push(Group { stage: "graph".into(), status: status(&p["graph"]["status"])?.into(), paths: paths(&p["graph"]["witnesses"])? });
    }
    let total = groups.iter().map(|g| g.paths.len()).sum();
    Ok(Some(GraphPaths { artifact: id.into(), snapshot: snapshot.into(), groups, total }))
}

pub fn draw(ui: &mut egui::Ui, graph: Option<&GraphPaths>, nav: &mut Navigation) {
    ui.heading("Retained graph paths");
    let Some(graph) = graph else {
        ui.label("Graph paths are not included in this delivered artifact. No relationship absence can be inferred.");
        return;
    };
    ui.label("Returned traversal paths only. Relation type, original direction and inferred/adjudicated status are not included here. A path does not establish ownership, a shipment or physical causation.");
    ui.monospace(format!("Snapshot: {}", graph.snapshot));
    ui.monospace(format!("Artifact: {}", graph.artifact));
    ui.label(format!("{} returned paths across {} stages", graph.total, graph.groups.len()));
    nav.group = nav.group.min(graph.groups.len() - 1);
    let old = nav.group;
    egui::ComboBox::from_id_salt("graph-path-stage").selected_text(&graph.groups[nav.group].stage).show_ui(ui, |ui| {
        for (i, g) in graph.groups.iter().enumerate() {
            ui.selectable_value(&mut nav.group, i, format!("{} · {} · {} paths", g.stage, g.status, g.paths.len()));
        }
    });
    if nav.group != old { nav.page = 0; }
    let group = &graph.groups[nav.group];
    nav.page = nav.page.min(group.paths.len().saturating_sub(1) / 16);
    ui.horizontal(|ui| {
        if ui.add_enabled(nav.page > 0, egui::Button::new("Previous path page")).clicked() { nav.page -= 1; }
        if ui.add_enabled((nav.page + 1) * 16 < group.paths.len(), egui::Button::new("Next path page")).clicked() { nav.page += 1; }
    });
    let start = nav.page * 16;
    let end = (start + 16).min(group.paths.len());
    if group.paths.is_empty() {
        ui.label(format!("{} · {} · No returned paths in this stage; this does not establish absence of relationships.", group.stage, group.status));
    } else {
        ui.label(format!("{} · {} · Paths {}–{} of {}", group.stage, group.status, start + 1, end, group.paths.len()));
    }
    for (i, path) in group.paths.iter().enumerate().take(end).skip(start) {
        ui.push_id((&graph.artifact, &group.stage, i), |ui| {
            ui.collapsing(format!("Path {} · {} traversed edges · state {}", i + 1, path.edges.len(), path.state), |ui| {
                ui.small("Traversal order; exact record and edge revisions");
                // Vertical structured alternative fits narrow native panels.
                for (j, r) in path.records.iter().enumerate() {
                    ui.label(format!("Step {}", j + 1));
                    ui.monospace(format!("Record: {}", r.id)); ui.monospace(format!("Revision: {}", r.revision));
                    if let Some(e) = path.edges.get(j) {
                        ui.monospace(format!("Edge to next step: {}", e.id)); ui.monospace(format!("Edge revision: {}", e.revision));
                    } else { ui.label("End of path"); }
                }
            });
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn fixture() -> Value {
        crate::codec::parse(include_str!("../../../fixtures/synthetic/graph-paths.json")).unwrap()
    }
    #[test]
    fn shared_vectors_reject_substitutions_and_preserve_distinct_revisions() {
        let f=fixture();
        for c in f["cases"].as_array().unwrap() {
            let before=c.clone();let result=prepare(&c["result"],&c["artifact"]);
            assert_eq!(result.is_ok(),c["accepted"]==true,"{}: {:?}",c["name"],result);assert_eq!(c,&before);
        }
        let c=&f["cases"][0];let g=prepare(&c["result"],&c["artifact"]).unwrap().unwrap();
        assert_eq!(g.total,2);assert_eq!(g.groups[1].status,"partial");
        assert_eq!(g.groups[1].paths[1].records[0].id,g.groups[1].paths[1].records[1].id);
        assert_ne!(g.groups[1].paths[1].records[0].revision,g.groups[1].paths[1].records[1].revision);
        let page=f["cases"].as_array().unwrap().last().unwrap();assert_eq!(prepare(&page["result"],&page["artifact"]).unwrap(),None);
    }
    #[test]
    fn maximum_paths_are_preserved_and_larger_profiles_refuse() {
        let mut c=fixture()["cases"][0].clone();let path=c["artifact"]["value"]["plan"]["stages"][1]["evidence_paths"][0].clone();
        let stages=(0..16).map(|i|json!({"node_id":format!("stage:{i}"),"status":"partial","evidence_paths":vec![path.clone();256]})).collect::<Vec<_>>();
        c["artifact"]["value"]["plan"]["stages"]=json!(stages);
        assert_eq!(prepare(&c["result"],&c["artifact"]).unwrap().unwrap().total,4096);
        c["artifact"]["value"]["plan"]["stages"][0]["evidence_paths"].as_array_mut().unwrap().push(path.clone());
        assert!(prepare(&c["result"],&c["artifact"]).is_err());
        c["artifact"]["value"]["plan"]["stages"][0]["evidence_paths"].as_array_mut().unwrap().pop();
        c["artifact"]["value"]["plan"]["stages"].as_array_mut().unwrap().push(json!({"node_id":"extra","status":"partial","evidence_paths":[]}));
        assert!(prepare(&c["result"],&c["artifact"]).is_err());
    }
    fn labels(shape:&egui::epaint::Shape,text:&mut String) {
        match shape { egui::epaint::Shape::Text(t)=>{text.push_str(&t.galley.job.text);text.push('\n');},
            egui::epaint::Shape::Vec(v)=>for s in v{labels(s,text)},_=>{} }
    }
    #[test]
    fn actual_cpu_ui_reports_partial_scope_and_bounded_page_without_claiming_absence() {
        let c=&fixture()["cases"][0];let mut g=prepare(&c["result"],&c["artifact"]).unwrap().unwrap();
        g.groups[1].paths=vec![g.groups[1].paths[0].clone();33];g.total=33;
        let ctx=egui::Context::default();let mut nav=Navigation{group:1,page:1};
        let output=ctx.run(egui::RawInput{screen_rect:Some(egui::Rect::from_min_size(egui::Pos2::ZERO,egui::vec2(1200.0,1200.0))),..Default::default()},|ctx|{
            egui::CentralPanel::default().show(ctx,|ui|draw(ui,Some(&g),&mut nav));
        });let mut text=String::new();for s in output.shapes{labels(&s.shape,&mut text);}
        for expected in ["partial","Paths 17–32 of 33","Snapshot: snapshot:graph","inferred/adjudicated status are not included"] {assert!(text.contains(expected),"{expected}: {text}");}
        assert!(!text.contains("Path 33 ·"));
        nav.group=0;nav.page=999;
        let output=ctx.run(Default::default(),|ctx|{egui::CentralPanel::default().show(ctx,|ui|draw(ui,Some(&g),&mut nav));});
        let mut text=String::new();for s in output.shapes{labels(&s.shape,&mut text);}
        assert_eq!(nav.page,0);assert!(text.contains("does not establish absence of relationships"));
    }
}
