use bevy::prelude::*;
use bevy_egui::{EguiContexts, EguiPlugin, EguiPrimaryContextPass, egui};
use wls_dashboard::view::{Bridge, Investigation, text};

#[derive(Resource)]
struct Controls {
    product: String,
    hour: i32,
    saved: Option<wls_dashboard::view::SavedView>,
    high_contrast: bool,
    globe: bool,
    center_lon: f64,
    center_lat: f64,
    search: String,
    science: bool,
    science_selected: usize,
    explicit_cutoff: String,
    map_status:String,
    inspector_findings:bool,
    results_sort:wls_dashboard::results::Sort,
    results_descending:bool,
}
impl Default for Controls {
    fn default() -> Self {
        Self {
            product: "corridor".into(),
            hour: 17,
            saved: None,
            high_contrast: false,
            globe: false,
            center_lon: -81.0,
            center_lat: 43.0,
            search: String::new(),
            science: false,
            science_selected: 0,
            explicit_cutoff: std::env::var("WLS_VIEW_CUTOFF").unwrap_or_default(),
            map_status:"disabled".into(),
            inspector_findings:false,
            results_sort:Default::default(),
            results_descending:false,
        }
    }
}
fn main() -> AppExit {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "World Logistics Systems · evidence investigation".into(),
                resolution: (1440, 900).into(),
                ..default()
            }),
            ..default()
        }))
        .add_plugins(EguiPlugin::default())
        .init_resource::<Investigation>()
        .init_resource::<Controls>()
        .init_resource::<wls_dashboard::findings::FindingsState>()
        .init_resource::<wls_dashboard::findings::FindingsBridge>()
        .init_resource::<wls_dashboard::retrieval_view::RetrievalView>()
        .init_resource::<wls_dashboard::retained_science::RetainedScience>()
        .init_resource::<wls_dashboard::retained_analysis::RetainedAnalysis>()
        .init_resource::<wls_dashboard::retained_graph::RetainedGraph>()
        .init_resource::<Bridge>()
        .init_resource::<wls_dashboard::map_bridge::MapBridge>()
        .init_resource::<wls_dashboard::saved_views::SavedViews>()
        .add_systems(Startup, setup)
        .add_systems(Update, (poll, poll_map, poll_saved, poll_findings, poll_retrieval, poll_scientific, poll_analysis, poll_graph, smoke, recorded_smoke))
        .add_systems(EguiPrimaryContextPass, ui)
        .run()
}
fn setup(mut commands: Commands, bridge: Res<Bridge>, mut state: ResMut<Investigation>) {
    commands.spawn(Camera2d);
    let cutoff=std::env::var("WLS_VIEW_CUTOFF").unwrap_or_else(|_|"2026-10-18T17:00:00Z".into());
    bridge.request(&mut state, "corridor", &cutoff);
}
fn poll(bridge: Res<Bridge>, mut state: ResMut<Investigation>) {
    bridge.poll(&mut state);
}
fn poll_retrieval(mut retrieval:ResMut<wls_dashboard::retrieval_view::RetrievalView>,mut view:ResMut<Investigation>){retrieval.poll(&mut view);}
fn poll_scientific(mut science:ResMut<wls_dashboard::retained_science::RetainedScience>,view:Res<Investigation>){science.poll(&view);}
fn poll_graph(mut graph:ResMut<wls_dashboard::retained_graph::RetainedGraph>,view:Res<Investigation>){graph.poll(&view);}
fn poll_analysis(mut analysis:ResMut<wls_dashboard::retained_analysis::RetainedAnalysis>,view:Res<Investigation>){analysis.poll(&view);}
fn poll_findings(mut bridge:ResMut<wls_dashboard::findings::FindingsBridge>,mut findings:ResMut<wls_dashboard::findings::FindingsState>,mut view:ResMut<Investigation>){bridge.poll(&mut view,&mut findings);}
fn poll_saved(store:Res<wls_dashboard::saved_views::SavedViews>,mut state:ResMut<Investigation>,mut controls:ResMut<Controls>,mut retrieval:ResMut<wls_dashboard::retrieval_view::RetrievalView>,mut science:ResMut<wls_dashboard::retained_science::RetainedScience>){
 if let Some(response)=store.poll(){
  if let Some(generation)=response.generation{
   if generation!=state.generation{return;}
   match response.result.and_then(|v|v.ok_or("saved_view_unavailable".into())).and_then(|v|v.commit(&mut state,&mut science,generation)){
    Ok(view)=>{
     retrieval.selection_changed();retrieval.query.clear();retrieval.selected_recipe=None;
     controls.product=view.product.clone();controls.explicit_cutoff=view.cutoff.clone();controls.saved=Some(view.clone());
     if let Some(read)=view.read{if let Err(error)=retrieval.restore_saved(read,&state){state.error=Some(error);}}
    },Err(error)=>state.accept(generation,Err(error)),
   }
  }else if let Err(error)=response.result{state.error=Some(error);}
 }
}
fn poll_map(
    link: Res<wls_dashboard::map_bridge::MapBridge>,
    bridge: Res<Bridge>,
    mut state: ResMut<Investigation>,
    mut controls: ResMut<Controls>,
    mut generation: Local<u64>,
) {
    if let Some(projection) = &state.projection {
        link.send(wls_dashboard::map_bridge::LocalSelection {
            projection_id: text(projection, "id").to_owned(),
            selected_id: state.selected_id.clone(),
        });
    }
    if !link.enabled(){controls.map_status="disabled".into();return;}
    let response=match link.poll(){Some(Ok(v))=>{controls.map_status="connected".into();v},Some(Err(e))=>{controls.map_status=e.clone();if e=="map_link_access_revoked"{state.projection=None;state.previous_projection=None;state.selected_id=None;state.error=Some("rights_blocked".into());}return},None=>return};
    {
        let remote = &response["state"];
        let Some(incoming) = wls_dashboard::codec::safe_u64(&remote["generation"]) else { return; };
        if incoming <= *generation {
            return;
        }
        *generation = incoming;
        if remote["lastEvent"]["origin"] == "web" {
            if remote["lastEvent"]["action"] == "camera" {
                if let (Some(lon),Some(lat))=(remote["camera"]["longitude"].as_f64(),remote["camera"]["latitude"].as_f64()){controls.center_lon=lon;controls.center_lat=lat;}
            }
            if state
                .projection
                .as_ref()
                .is_some_and(|p| p["id"] == remote["projectionId"])
            {
                state.selected_id = remote["selectedId"].as_str().map(str::to_owned);
                state.selection_stale=remote["staleSelection"]==true;
                if remote["staleSelection"] == true {
                    state.error = Some("map_selection_unavailable_at_cutoff".into());
                }
            } else if let Some(cutoff) = remote["cutoff"].as_str() {
                if let Some(product)=remote["product"].as_str(){if matches!(product,"corridor"|"materials"|"procurement"){controls.product=product.to_owned();}}
                controls.explicit_cutoff = cutoff.to_owned();
                bridge.request(&mut state, &controls.product, cutoff);
            }
        }
    }
}
// Explicit bounded development smoke mode, CPU software rendering used in qualification.
fn smoke(
    mut commands: Commands,
    mut frame: Local<u32>,
    mut stage: Local<usize>,
    mut samples: Local<Vec<f64>>,
    time: Res<Time<Real>>,
    mut waited: Local<u32>,
    bridge: Res<Bridge>,
    mut state: ResMut<Investigation>,
    mut controls: ResMut<Controls>,
    mut exit: MessageWriter<AppExit>,
) {
    if !std::env::args().any(|a| a == "--smoke") {
        return;
    }
    *frame += 1;
    if *frame > 600 {
        eprintln!("SMOKE_FAILED: frame ceiling");
        exit.write(AppExit::error());
        return;
    }
    if let Some(e) = &state.error {
        eprintln!("SMOKE_FAILED: {e}");
        exit.write(AppExit::error());
        return;
    }
    if state.loading || state.projection.is_none() {
        return;
    }
    *waited += 1;
    if *waited > 2 {
        samples.push(time.delta_secs_f64() * 1000.0);
    }
    let products = [
        "corridor",
        "materials",
        "procurement",
        "globe",
        "public",
        "supplier",
        "geoai",
        "geometry",
    ];
    if *stage >= products.len() {
        samples.sort_by(f64::total_cmp);
        if !samples.is_empty() {
            println!(
                "SOFTWARE_FRAME_TIMING samples={} p50_ms={:.3} p95_ms={:.3} max_ms={:.3}",
                samples.len(),
                samples[samples.len() / 2],
                samples[(samples.len() * 95 / 100).min(samples.len() - 1)],
                samples[samples.len() - 1]
            );
        }
        println!(
            "SMOKE_PASSED: three synthetic products loaded through HTTP; graphics only, not source or decision qualification"
        );
        exit.write(AppExit::Success);
        return;
    }
    if *waited == 10 {
        let product = products[*stage];
        let path = format!("local-results/{product}.png");
        commands
            .spawn(bevy::render::view::screenshot::Screenshot::primary_window())
            .observe(bevy::render::view::screenshot::save_to_disk(path));
        println!(
            "SMOKE_CAPTURE: {product} {}",
            state.saved().map(|v| v.projection_id).unwrap_or_default()
        );
    }
    if *waited == 30 {
        *stage += 1;
        *waited = 0;
        if *stage < products.len() {
            if *stage >= 4 {
                controls.science = true;
                controls.science_selected = *stage - 4;
            } else if products[*stage] == "globe" {
                controls.globe = true;
                controls.product = "corridor".into();
                bridge.request(&mut state, "corridor", "2026-10-18T17:00:00Z");
            } else {
                controls.product = products[*stage].into();
                bridge.request(&mut state, products[*stage], "2026-10-18T17:00:00Z");
            }
        }
    }
}
// A separate CPU fixture walkthrough exercises the actual recorded finding path.
fn recorded_smoke(mut commands:Commands,mut frame:Local<u32>,mut ready:Local<u32>,state:Res<Investigation>,findings:Res<wls_dashboard::findings::FindingsState>,mut controls:ResMut<Controls>,mut exit:MessageWriter<AppExit>){
 if !std::env::args().any(|a|a=="--smoke-recorded-findings"){return;}*frame+=1;controls.inspector_findings=true;
 if *frame>600{eprintln!("RECORDED_SMOKE_FAILED: no complete scoped finding response {:?}",findings.error);exit.write(AppExit::error());return;}
 if let Some(error)=&state.error{eprintln!("RECORDED_SMOKE_FAILED: {error}");exit.write(AppExit::error());return;}
 let Some(context)=&findings.context else{return;};
 if state.loading||findings.loading{return;}
 let failed=context["reports"].as_array().is_some_and(|rs|rs.iter().any(|r|r["document"]["findings"].as_array().is_some_and(|cs|cs.iter().any(|c|c["dimension"]=="semantics"&&c["outcome"]=="fail"))));
 if !failed{eprintln!("RECORDED_SMOKE_FAILED: expected scoped fixture failure missing");exit.write(AppExit::error());return;}*ready+=1;
 if *ready==10{commands.spawn(bevy::render::view::screenshot::Screenshot::primary_window()).observe(bevy::render::view::screenshot::save_to_disk("local-results/recorded-findings.png"));}
 if *ready==30{println!("RECORDED_SMOKE_PASSED: Ledger/NCP/projection/scoped-findings read; deliberately failed semantics and unknown checks retained. packet={}",context["packetRef"]);exit.write(AppExit::Success);}
}
fn ui(
    mut contexts: EguiContexts,
    mut state: ResMut<Investigation>,
    mut controls: ResMut<Controls>,
    bridge: Res<Bridge>,
    findings:Res<wls_dashboard::findings::FindingsState>,
    mut retrieval:ResMut<wls_dashboard::retrieval_view::RetrievalView>,
    mut science:ResMut<wls_dashboard::retained_science::RetainedScience>,
    mut analysis:ResMut<wls_dashboard::retained_analysis::RetainedAnalysis>,
    mut graph:ResMut<wls_dashboard::retained_graph::RetainedGraph>,
    saved_store: Res<wls_dashboard::saved_views::SavedViews>,
) -> Result {
    let ctx = contexts.ctx_mut()?;
    egui::TopBottomPanel::top("persistent_investigation").show(ctx,|ui|{ui.horizontal(|ui|{
        if ui.button("Save investigation to file").clicked(){match state.saved().and_then(|mut view|{if state.loading{return Err("saved_view_pending".into());}view.read=retrieval.saved_read(&state)?;view.scientific=science.saved_selection(&state)?;if view.scientific.is_some(){view.schema="wls.view.v3".into();}else if view.read.is_some(){view.schema="wls.view.v2".into();}Ok(view)}){Ok(view)=>{if let Err(error)=saved_store.request(wls_dashboard::saved_views::Request::Save(view)){state.error=Some(error);}},Err(error)=>state.error=Some(error)}}
        if ui.button("Open saved investigation").clicked(){let generation=state.generation.wrapping_add(1);match saved_store.request(wls_dashboard::saved_views::Request::Load{generation}){Ok(())=>{state.generation=generation;state.loading=true;state.error=None;},Err(error)=>state.error=Some(error)}}
        ui.small("Saved references reopen through the retained projection service; no analysis rerun.");ui.small(format!("Map link: {}",controls.map_status));
    });});
    egui::TopBottomPanel::top("retained_retrieval").show(ctx,|ui|{
        ui.collapsing("Search retained evidence / D1",|ui|{
            let enabled=retrieval.enabled();
            ui.small("This read uses the shown product/cutoff and an explicitly configured purpose. Coverage limits remain visible; no analytical operation runs.");
            let prior=retrieval.selected_recipe.clone();let product=retrieval.product().unwrap_or("").to_owned();
            let label=retrieval.recipes.iter().find(|r|r["id"].as_str()==retrieval.selected_recipe.as_deref()).and_then(|r|r["label"].as_str()).unwrap_or("Text search").to_owned();
            egui::ComboBox::from_id_salt("read-recipe").selected_text(label).show_ui(ui,|ui|{ui.selectable_value(&mut retrieval.selected_recipe,None,"Text search");let recipes=retrieval.recipes.clone();for r in recipes.iter().filter(|r|r["product"]==product){ui.selectable_value(&mut retrieval.selected_recipe,r["id"].as_str().map(str::to_owned),r["label"].as_str().unwrap_or("Read template"));}});
            if prior!=retrieval.selected_recipe{retrieval.selection_changed();}
            let typed=retrieval.selected_recipe.is_some();
            ui.horizontal(|ui|{if ui.add_enabled(enabled&&!typed,egui::TextEdit::singleline(&mut retrieval.query).char_limit(4096)).changed(){retrieval.selection_changed();}if ui.add_enabled(enabled&&!retrieval.loading,egui::Button::new("Search pinned evidence")).clicked(){retrieval.start();}});
            if let Some(error)=&retrieval.configuration_error{ui.label(format!("Read recipe config unavailable: {error}; text search remains separate."));}
            if typed{ui.small("Host request template only. Argument records and any original NCP occurrence are resolved independently; no preparation or replay is requested.");}
            if !enabled{ui.label("Unavailable until an admitted view and owner-configured WLS_RETRIEVAL_PURPOSE are present.");}
            if retrieval.loading{ui.label("Reading or refreshing current permission…");}
            if ui.add_enabled(retrieval.can_next_page(),egui::Button::new("Next evidence page")).clicked(){retrieval.next_page();}
            if let Some(error)=&retrieval.error{ui.label(format!("Unavailable: {error}"));}
            let mut navigation=std::mem::take(&mut retrieval.graph_navigation);
            if let Some(result)=&retrieval.result{
                // Parse/validate paths on the read worker. A frame renders only
                // a fixed sixteen-path page from the committed read response.
                egui::ScrollArea::vertical().id_salt("retrieval-detail").max_height(300.0).show(ui,|ui|{
                    wls_dashboard::retrieval_view::draw_result(ui,result);
                    wls_dashboard::graph_paths::draw(ui,retrieval.graph_paths.as_ref(),&mut navigation);
                });
            }
            retrieval.graph_navigation=navigation;
        });
    });
    egui::TopBottomPanel::top("retained_scientific_results").show(ctx,|ui|{
        ui.collapsing("Retained scientific results",|ui|science.draw(ui,&state));
        ui.collapsing("Retained domain graph",|ui|graph.draw(ui,&state));
        let selected=ui.collapsing("Retained product analysis",|ui|analysis.draw(ui,&state)).body_returned.flatten();
        if let Some(id)=selected{let _=state.select(&id);}
    });
    draw(ctx, &mut state, &mut controls, &bridge,&findings);
    Ok(())
}
fn draw(
    ctx: &egui::Context,
    mut state: &mut Investigation,
    controls: &mut Controls,
    bridge: &Bridge,
    findings:&wls_dashboard::findings::FindingsState,
) {
    let mut visuals = egui::Visuals::dark();
    visuals.override_text_color = Some(egui::Color32::from_rgb(210, 218, 228));
    visuals.panel_fill = egui::Color32::from_rgb(19, 24, 31);
    visuals.selection.bg_fill = egui::Color32::from_rgb(30, 90, 100);
    if controls.high_contrast {
        visuals.override_text_color = Some(egui::Color32::WHITE);
    }
    ctx.set_visuals(visuals);
    let mut request = ctx.input(|i| i.key_pressed(egui::Key::F5));
    egui::TopBottomPanel::top("header").show(ctx, |ui| {
        ui.add_space(8.0);
        ui.horizontal(|ui| {
            ui.heading("WORLD LOGISTICS SYSTEMS");
            ui.separator();
            ui.strong(
                if state
                    .projection
                    .as_ref()
                    .is_some_and(|p| p["dataMode"] == "recorded")
                {
                    "RECORDED · DOCUMENT ADMISSION · PARTIAL COVERAGE"
                } else {
                    "SYNTHETIC · NO CANONICAL ADMISSION"
                },
            );
        });
        ui.horizontal(|ui| {
            for (id, label) in [
                ("materials", "01  Materials exposure"),
                ("corridor", "02  Corridor evidence"),
                ("procurement", "03  Procurement revisions"),
            ] {
                if ui.selectable_label(controls.product == id, label).clicked() {
                    controls.product = id.into();
                    request = true;
                }
            }
            ui.separator();
            if ui.button("Refresh [F5]").clicked() {
                request = true;
            }
            if state.loading && ui.button("Cancel").clicked() {
                bridge.cancel(&mut state);
            }
            ui.checkbox(&mut controls.high_contrast, "High contrast");
            ui.checkbox(&mut controls.science, "Measurement fixtures");
        });
        ui.add_space(4.0);
    });
    if controls.science {
        match wls_dashboard::scientific::retained() {
            Ok(store) => {
                wls_dashboard::scientific::draw(ctx, store, &mut controls.science_selected)
            }
            Err(error) => {
                egui::CentralPanel::default().show(ctx, |ui| {
                    ui.label(format!("Scientific fixtures unavailable: {error}"));
                });
            }
        }
        return;
    }
    egui::TopBottomPanel::bottom("timeline").min_height(108.0).show(ctx,|ui|{
        ui.horizontal(|ui|{ui.strong("SYSTEM AVAILABLE AS OF");if ui.add(egui::Slider::new(&mut controls.hour,1..=17).text("Fixture UTC hour · 18 Oct 2026")).changed(){controls.explicit_cutoff.clear();request=true;}
            if ui.button("Pin view").clicked(){match state.saved(){Ok(v)=>controls.saved=Some(v),Err(e)=>state.error=Some(e)}}
            if ui.add_enabled(controls.saved.is_some(),egui::Button::new("Restore selection")).clicked(){if let Some(v)=controls.saved.clone(){if let Err(e)=state.restore(v){state.error=Some(e);}}}
        });
        ui.label("A source received before a cutoff can still be excluded if it was not usable. This slider never claims what the world knew.");
        ui.horizontal(|ui|{ui.label("Explicit UTC view cutoff");ui.text_edit_singleline(&mut controls.explicit_cutoff);if ui.button("Load cutoff").clicked(){request=true;}});
        if state.loading {ui.horizontal(|ui|{ui.spinner();ui.label("Loading requested revision; panels retain the previous pinned revision.");});}
        if let Some(error)=&state.error {ui.colored_label(egui::Color32::LIGHT_RED,format!("UNAVAILABLE / {error} · {}",if state.projection.is_some(){"Last valid view retained; explicit refresh required."}else{"Evidence unavailable."}));}
        if let Some(p)=&state.projection {ui.small(format!("Shown cutoff: {}  |  {}  |  {}",text(p,"cutoff"),text(p,"releaseRef"),text(p,"id")));}
    });
    let projection = state.projection.clone();
    let rows = projection.as_ref().and_then(|p| p["rows"].as_array());
    if let Some(rows) = rows {
        if !ctx.wants_keyboard_input()
            && ctx
                .input(|i| i.key_pressed(egui::Key::ArrowDown) || i.key_pressed(egui::Key::ArrowUp))
            && !rows.is_empty()
        {
            let cutoff=projection.as_ref().map(|p|text(p,"cutoff")).unwrap_or("");
            let order=wls_dashboard::results::row_order(rows,controls.results_sort,controls.results_descending,cutoff);
            let index=order.iter().position(|&i|rows[i]["id"].as_str()==state.selected_id.as_deref());
            let next=match index{None=>0,Some(i) if ctx.input(|i|i.key_pressed(egui::Key::ArrowDown))=>(i+1).min(order.len()-1),Some(i)=>i.saturating_sub(1)};
            let _=state.select(text(&rows[order[next]],"id"));
        }
    }
    egui::SidePanel::right("evidence").min_width(360.0).default_width(420.0).show(ctx,|ui|{
        ui.heading("Evidence inspector");ui.small("Exact support · clocks · limitations");ui.horizontal(|ui|{ui.selectable_value(&mut controls.inspector_findings,false,"Evidence");ui.selectable_value(&mut controls.inspector_findings,true,"Scoped findings");});ui.separator();
        egui::ScrollArea::vertical().show(ui,|ui|{
            let row=rows.and_then(|rs|rs.iter().find(|r|r["id"].as_str()==state.selected_id.as_deref()));
            if let Some(row)=row {
                if controls.inspector_findings{if let Some(p)=&projection{findings.draw(ui,p,row);}return;}
                ui.strong(text(row,"title"));ui.label(format!("{}  /  {}",text(row,"id"),text(row,"status")));
                ui.separator();ui.label(text(row,"summary"));
                ui.collapsing("Reported product fields / exact values",|ui|{
                    let product=projection.as_ref().and_then(|p|p["parameters"][0]["value"].as_str()).unwrap_or("");
                    egui::Grid::new("reported-product-fields").striped(true).show(ui,|ui|{
                        for key in wls_dashboard::product_details::fields(product){ui.label(*key);ui.label(wls_dashboard::product_details::reported(row,key));ui.end_row();}
                    });
                    ui.small("Missing fields remain unknown. These reported relationships are not supplier or route qualification.");
                });
                ui.collapsing("Compare two pinned revisions / original support",|ui|{
                    if let Some(old)=&state.previous_projection{
                        ui.label(format!("Previous {} / {}",text(old,"id"),text(old,"cutoff")));
                        if let Some(current)=&projection{ui.label(format!("Current {} / {}",text(current,"id"),text(current,"cutoff")));}
                        if let Some(prior)=wls_dashboard::product_details::predecessor(old,row){
                            let product=projection.as_ref().and_then(|p|p["parameters"][0]["value"].as_str()).unwrap_or("");
                            egui::Grid::new("revision-comparison").striped(true).show(ui,|ui|{
                                ui.strong("Field");ui.strong("Previous");ui.strong("Current");ui.end_row();
                                for key in wls_dashboard::product_details::fields(product){if prior[key]!=row[key]{ui.label(*key);ui.label(wls_dashboard::product_details::reported(prior,key));ui.label(wls_dashboard::product_details::reported(row,key));ui.end_row();}}
                            });
                            ui.label("Previous exact support");if let Some(s)=prior["assertion"]["support"].as_array(){for anchor in s{ui.small(text(anchor,"artifactRef"));ui.label(text(anchor,"exactText"));}}
                            ui.label("Current exact support remains below. A visual comparison does not establish scientific comparability.");
                        }else{ui.label("No exact ID or explicit predecessor link. No identity match is inferred from equal names.");}
                    }else{ui.label("Load a second revision of this product to compare. Each view retains its own cutoff and source mode.");}
                });
                if let Some(p)=&projection{ui.label(format!("Receipt age at shown cutoff: {}",wls_dashboard::results::receipt_age_label(row,text(p,"cutoff"))));ui.small("Age uses the received clock, not publisher age, freshness or source truth.");}
                ui.add_space(8.0);ui.strong("Independent clock fields");
                egui::Grid::new("clocks").striped(true).show(ui,|ui|{for key in ["event","publication","received","usable","effectiveStart","effectiveEnd","correctionLearned","trustedTimestamp"]{ui.label(key);ui.label(row["assertion"]["clocks"][key]["value"].as_str().unwrap_or("unknown"));ui.end_row();}});
                ui.separator();
                if let Some(items)=row["details"].as_array(){for d in items{ui.strong(text(d,"name"));ui.label(text(d,"value"));}}
                ui.separator();ui.strong("Exact retained support");
                if let Some(supports)=row["assertion"]["support"].as_array(){for s in supports{ui.small(text(s,"artifactRef"));ui.label(text(s,"exactText"));ui.small(text(s,"digest"));ui.small(text(s,"locator"));}}
                ui.separator();ui.label("Integrity: exact support checked. Document admission, source authenticity, trusted time, independent corroboration and decision acceptance are separate claims.");
                ui.collapsing("Measurement context v2 / legacy migration",|ui|{
                    ui.label(format!("Selection {} | View cutoff {}",text(row,"id"),projection.as_ref().map(|p|text(p,"cutoff")).unwrap_or("unknown")));
                    ui.label("Reported value: retained source text. Derived physical value: unavailable.");
                    ui.label("Quantity basis: insufficient legacy data. Acquisition quality: unknown. Timing: publisher-declared. Physical calibration: not applicable. Inference: not run.");
                    ui.label("Uncertainty: unknown; no covariance or sampling design declared. Missing correlation does not mean independence.");
                    ui.label("A separate v2 assertion can enrich this record. The original v1 evidence and saved cutoff remain unchanged.");
                });
            }else{if state.selection_stale{ui.colored_label(egui::Color32::YELLOW,format!("Selected record {} is unavailable at this cutoff. No replacement was selected.",state.selected_id.as_deref().unwrap_or("unknown")));}ui.label("Select a row or map marker. Tab navigates controls; arrow keys select results when no text control has focus.");}
        });
    });
    egui::CentralPanel::default().show(ctx,|ui|{
        let shown_product=projection.as_ref().and_then(|p|p["parameters"][0]["value"].as_str()).unwrap_or(&controls.product);
        let recorded=projection.as_ref().is_some_and(|p|p["dataMode"]=="recorded");
        let title=match (shown_product,recorded){("materials",true)=>"MATERIALS / retained source observations",("procurement",true)=>"PROCUREMENT / retained source notices",(_,true)=>"CORRIDOR / retained source observations",("materials",false)=>"MATERIALS / polypropylene investigation",("procurement",false)=>"PROCUREMENT / requirement revision history",_=>"CORRIDOR / Detroit to Windsor to Brampton"};
        ui.heading(title);
        if let Some(p)=&projection {if let Some(warnings)=p["coverageWarnings"].as_array(){for w in warnings{ui.small(format!("COVERAGE GAP · {}",w.as_str().unwrap_or("unknown")));}}}
        if recorded{if let Some(p)=&projection{ui.small(format!("Coverage: {} · {}",text(&p["coverage"],"state"),text(&p["coverage"],"reason")));}}
        ui.separator();
        ui.horizontal(|ui|{
            ui.checkbox(&mut controls.globe,"3D globe projection");
            ui.label("Find record");ui.text_edit_singleline(&mut controls.search);
            if ui.button("Select match").clicked(){
                if let Some(row)=rows.and_then(|rs|rs.iter().find(|r|text(r,"title").to_lowercase().contains(&controls.search.to_lowercase()))){let _=state.select(text(row,"id"));}
            }
        });
        if controls.globe{ui.horizontal(|ui|{ui.add(egui::Slider::new(&mut controls.center_lon,-180.0..=180.0).text("Center longitude"));ui.add(egui::Slider::new(&mut controls.center_lat,-90.0..=90.0).text("Center latitude"));});}
        ui.small(if recorded{"Retained source coordinates · qualified route geometry unavailable"}else{"Author-created schematic coordinates · EPSG:4326 · not navigational geometry"});
        let (rect,_)=ui.allocate_exact_size(egui::vec2(ui.available_width(),220.0),egui::Sense::hover());
        ui.painter().rect_filled(rect,4.0,egui::Color32::from_rgb(12,18,25));
        let radius=rect.height().min(rect.width())*0.46;
        let point=|lon:f64,lat:f64|{
            if controls.globe{
                wls_dashboard::geography::globe(lon,lat,controls.center_lon,controls.center_lat)
                    .map(|p|egui::pos2(rect.center().x+p[0] as f32*radius,rect.center().y-p[1] as f32*radius))
                    .unwrap_or(egui::pos2(-10000.0,-10000.0))
            }else{egui::pos2(rect.left()+((lon+84.0)/5.0) as f32*rect.width(),rect.bottom()-((lat-41.0)/4.0) as f32*rect.height())}
        };
        if controls.globe{
            ui.painter().circle_stroke(rect.center(),radius,egui::Stroke::new(1.0,egui::Color32::GRAY));
            for latitude in (-60..=60).step_by(30){
                let points:Vec<_>=(-180..=180).step_by(5).map(|lon|point(lon as f64,latitude as f64)).collect();
                for pair in points.windows(2){if rect.contains(pair[0])&&rect.contains(pair[1]){ui.painter().line_segment([pair[0],pair[1]],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}}
            }
            for longitude in (-180..180).step_by(30){
                let points:Vec<_>=(-90..=90).step_by(5).map(|lat|point(longitude as f64,lat as f64)).collect();
                for pair in points.windows(2){if rect.contains(pair[0])&&rect.contains(pair[1]){ui.painter().line_segment([pair[0],pair[1]],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}}
            }
        }else{
            for lat in [42.0,43.0,44.0]{ui.painter().line_segment([point(-84.0,lat),point(-79.0,lat)],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}
            for lon in [-83.0,-82.0,-81.0,-80.0]{ui.painter().line_segment([point(lon,41.0),point(lon,45.0)],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}
        }
        let path=[point(-83.05,42.33),point(-83.04,42.31),point(-81.22,42.95),point(-79.76,43.73)];
        if !recorded{for p in path.windows(2){if rect.contains(p[0])&&rect.contains(p[1]){ui.painter().line_segment([p[0],p[1]],egui::Stroke::new(2.0,egui::Color32::from_rgb(47,100,111)));}}}
        if let Some(rows)=rows {
            for (i,row) in rows.iter().enumerate(){let (Some(lon),Some(lat))=(row["longitude"].as_f64(),row["latitude"].as_f64()) else {continue;};let p=point(lon,lat);let selected=row["id"].as_str()==state.selected_id.as_deref();
                if !rect.contains(p){continue;}
                ui.painter().circle_filled(p,if selected{7.0}else{5.0},if selected{egui::Color32::WHITE}else{egui::Color32::from_rgb(85,183,185)});
                if ui.interact(egui::Rect::from_center_size(p,egui::vec2(18.0,18.0)),egui::Id::new(("map",i)),egui::Sense::click()).clicked(){let _=state.select(text(row,"id"));}
            }
            if let Some(selected)=rows.iter().find(|r|r["id"].as_str()==state.selected_id.as_deref()){
                ui.collapsing("Selected claim to evidence lineage",|ui|{
                    ui.strong(text(selected,"id"));
                    if let Some(support)=selected["assertion"]["support"].as_array(){for artifact in support{ui.label(format!("Supported by {} · exact text in inspector",text(artifact,"artifactRef")));}}
                    ui.label("Inspect the projection's document admission and execution references. Independent corroboration and decision acceptance require separate evidence.");
                });
            }
            ui.collapsing("Availability chart / structured alternative",|ui|{
                let cutoff=projection.as_ref().map(|p|text(p,"cutoff")).unwrap_or("");
                wls_dashboard::availability::draw(ui,rows,cutoff,state);
            });
            ui.add_space(8.0);ui.strong(format!("{} available records · selection links map, table and evidence",rows.len()));
            let cutoff=projection.as_ref().map(|p|text(p,"cutoff")).unwrap_or("");
            ui.horizontal(|ui|{ui.label("Sort results");for(sort,label)in wls_dashboard::results::Sort::ALL{ui.selectable_value(&mut controls.results_sort,sort,label);}ui.checkbox(&mut controls.results_descending,"Descending");});
            ui.small("Receipt age is measured from received UTC to shown cutoff. Unknown or after-cutoff clocks are not freshness claims and sort last.");
            let order=wls_dashboard::results::row_order(rows,controls.results_sort,controls.results_descending,cutoff);
            let width=ui.available_width();let column=[(width-400.0).max(80.0),70.0,180.0,120.0];
            ui.horizontal(|ui|{for(i,(_,label))in wls_dashboard::results::Sort::ALL.iter().enumerate(){ui.add_sized([column[i],20.0],egui::Label::new(*label));}});
            egui::ScrollArea::vertical().id_salt("results-scroll").max_height(300.0).show_rows(ui,20.0,order.len(),|ui,range|{
                for visible in range{let row=&rows[order[visible]];ui.push_id(text(row,"id"),|ui|{ui.horizontal(|ui|{
                    if ui.add_sized([column[0],20.0],egui::Button::selectable(row["id"].as_str()==state.selected_id.as_deref(),text(row,"title")).truncate()).on_hover_text(text(row,"title")).clicked(){let _=state.select(text(row,"id"));}
                    ui.add_sized([column[1],20.0],egui::Label::new(text(row,"status")).truncate());
                    ui.add_sized([column[2],20.0],egui::Label::new(text(row,"availableAt")).truncate());
                    ui.add_sized([column[3],20.0],egui::Label::new(wls_dashboard::results::receipt_age_label(row,cutoff)).truncate());
                });});}
            });
            if rows.is_empty(){ui.label("EMPTY AT THIS CUTOFF · This is not evidence that conditions were normal or demand was absent.");}
        }else{ui.label("No projection loaded. Start the local fixture service, then choose Refresh. A disconnected service is never replaced with invented live data.");}
    });
    if request {
        let cutoff = if controls.explicit_cutoff.is_empty() {
            format!("2026-10-18T{:02}:00:00Z", controls.hour)
        } else {
            controls.explicit_cutoff.clone()
        };
        bridge.request(&mut state, &controls.product, &cutoff);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn state() -> Investigation {
        let b = wls_dashboard::codec::parse(include_str!(
            "../../../fixtures/synthetic/investigations.json"
        ))
        .unwrap();
        let mut state = Investigation::default();
        state.accept(0, Ok(b["projection"].clone()));
        state
    }
    fn frame(
        ctx: &egui::Context,
        s: &mut Investigation,
        c: &mut Controls,
        b: &Bridge,
        events: Vec<egui::Event>,
    ) {
        let input = egui::RawInput {
            screen_rect: Some(egui::Rect::from_min_size(
                egui::Pos2::ZERO,
                egui::vec2(1440.0, 900.0),
            )),
            events,
            ..Default::default()
        };
        let output = ctx.run(input, |ctx| draw(ctx, s, c, b,&Default::default()));
        assert!(!output.shapes.is_empty());
    }
    #[test]
    fn keyboard_selection_changes_all_panel_identity() {
        let ctx = egui::Context::default();
        let mut s = state();
        s.select("fixture-row:weather").unwrap();
        let mut c = Controls::default();
        let b = Bridge::default();
        frame(&ctx, &mut s, &mut c, &b, vec![]);
        frame(
            &ctx,
            &mut s,
            &mut c,
            &b,
            vec![egui::Event::Key {
                key: egui::Key::ArrowDown,
                physical_key: None,
                pressed: true,
                repeat: false,
                modifiers: egui::Modifiers::NONE,
            }],
        );
        assert_eq!(
            s.selected_id.as_deref(),
            Some("fixture-row:401-restriction")
        );
    }
    #[test]
    fn inspector_click_does_not_select_map() {
        let ctx = egui::Context::default();
        let mut s = state();
        let selected = s.selected_id.clone();
        let mut c = Controls::default();
        let b = Bridge::default();
        frame(&ctx, &mut s, &mut c, &b, vec![]);
        let pos = egui::pos2(1200.0, 300.0);
        frame(
            &ctx,
            &mut s,
            &mut c,
            &b,
            vec![
                egui::Event::PointerMoved(pos),
                egui::Event::PointerButton {
                    pos,
                    button: egui::PointerButton::Primary,
                    pressed: true,
                    modifiers: egui::Modifiers::NONE,
                },
            ],
        );
        frame(
            &ctx,
            &mut s,
            &mut c,
            &b,
            vec![egui::Event::PointerButton {
                pos,
                button: egui::PointerButton::Primary,
                pressed: false,
                modifiers: egui::Modifiers::NONE,
            }],
        );
        assert_eq!(selected, s.selected_id);
    }
    #[test]
    fn empty_loading_and_failed_views_render_without_inventing_data() {
        let ctx = egui::Context::default();
        let mut s = Investigation::default();
        let mut c = Controls::default();
        let b = Bridge::default();
        s.loading = true;
        frame(&ctx, &mut s, &mut c, &b, vec![]);
        s.loading = false;
        s.error = Some("disconnected".into());
        frame(&ctx, &mut s, &mut c, &b, vec![]);
        assert!(s.projection.is_none());
    }
}
