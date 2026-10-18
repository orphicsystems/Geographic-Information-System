use bevy::prelude::*;
use bevy_egui::{EguiContexts, EguiPlugin, EguiPrimaryContextPass, egui};
use wls_dashboard::view::{Bridge, Investigation, text};

#[derive(Resource)]
struct Controls {
    product: String,
    hour: i32,
    saved: Option<wls_dashboard::view::SavedView>,
    high_contrast: bool,
}
impl Default for Controls {
    fn default() -> Self {
        Self {
            product: "corridor".into(),
            hour: 17,
            saved: None,
            high_contrast: false,
        }
    }
}
fn main() {
    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "World Logistics Systems · synthetic investigation".into(),
                resolution: (1440, 900).into(),
                ..default()
            }),
            ..default()
        }))
        .add_plugins(EguiPlugin::default())
        .init_resource::<Investigation>()
        .init_resource::<Controls>()
        .init_resource::<Bridge>()
        .add_systems(Startup, setup)
        .add_systems(Update, (poll, smoke))
        .add_systems(EguiPrimaryContextPass, ui)
        .run();
}
fn setup(mut commands: Commands, bridge: Res<Bridge>, mut state: ResMut<Investigation>) {
    commands.spawn(Camera2d);
    bridge.request(&mut state, "corridor", "2026-10-18T17:00:00Z");
}
fn poll(bridge: Res<Bridge>, mut state: ResMut<Investigation>) {
    bridge.poll(&mut state);
}
// Explicit bounded development smoke mode, CPU software rendering used in qualification.
fn smoke(
    mut commands: Commands,
    mut frame: Local<u32>,
    mut stage: Local<usize>,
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
    let products = ["corridor", "materials", "procurement"];
    if *stage >= products.len() {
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
            controls.product = products[*stage].into();
            bridge.request(&mut state, products[*stage], "2026-10-18T17:00:00Z");
        }
    }
}
fn ui(
    mut contexts: EguiContexts,
    mut state: ResMut<Investigation>,
    mut controls: ResMut<Controls>,
    bridge: Res<Bridge>,
) -> Result {
    let ctx = contexts.ctx_mut()?;
    draw(ctx, &mut state, &mut controls, &bridge);
    Ok(())
}
fn draw(
    ctx: &egui::Context,
    mut state: &mut Investigation,
    controls: &mut Controls,
    bridge: &Bridge,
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
            ui.strong("SYNTHETIC · NO CANONICAL ADMISSION");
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
        });
        ui.add_space(4.0);
    });
    egui::TopBottomPanel::bottom("timeline").min_height(108.0).show(ctx,|ui|{
        ui.horizontal(|ui|{ui.strong("SYSTEM AVAILABLE AS OF");if ui.add(egui::Slider::new(&mut controls.hour,1..=17).text("UTC hour · 18 Oct 2026")).changed(){request=true;}
            if ui.button("Pin view").clicked(){match state.saved(){Ok(v)=>controls.saved=Some(v),Err(e)=>state.error=Some(e)}}
            if ui.add_enabled(controls.saved.is_some(),egui::Button::new("Restore selection")).clicked(){if let Some(v)=controls.saved.clone(){if let Err(e)=state.restore(v){state.error=Some(e);}}}
        });
        ui.label("A source received before a cutoff can still be excluded if it was not usable. This slider never claims what the world knew.");
        if state.loading {ui.horizontal(|ui|{ui.spinner();ui.label("Loading requested revision; panels retain the previous pinned revision.");});}
        if let Some(error)=&state.error {ui.colored_label(egui::Color32::LIGHT_RED,format!("UNAVAILABLE / {error} · Last valid view retained; explicit refresh required."));}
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
            let index = rows
                .iter()
                .position(|r| r["id"].as_str() == state.selected_id.as_deref())
                .unwrap_or(0);
            let next = if ctx.input(|i| i.key_pressed(egui::Key::ArrowDown)) {
                (index + 1).min(rows.len() - 1)
            } else {
                index.saturating_sub(1)
            };
            state.selected_id = rows[next]["id"].as_str().map(str::to_owned);
        }
    }
    egui::SidePanel::right("evidence").min_width(360.0).default_width(420.0).show(ctx,|ui|{
        ui.heading("Evidence inspector");ui.small("Exact support · clocks · limitations");ui.separator();
        egui::ScrollArea::vertical().show(ui,|ui|{
            let row=rows.and_then(|rs|rs.iter().find(|r|r["id"].as_str()==state.selected_id.as_deref()));
            if let Some(row)=row {
                ui.strong(text(row,"title"));ui.label(format!("{}  /  {}",text(row,"id"),text(row,"status")));
                ui.separator();ui.label(text(row,"summary"));
                ui.add_space(8.0);ui.strong("Independent clock fields");
                egui::Grid::new("clocks").striped(true).show(ui,|ui|{for key in ["event","publication","received","usable","effectiveStart","effectiveEnd","correctionLearned","trustedTimestamp"]{ui.label(key);ui.label(row["assertion"]["clocks"][key]["value"].as_str().unwrap_or("unknown"));ui.end_row();}});
                ui.separator();
                if let Some(items)=row["details"].as_array(){for d in items{ui.strong(text(d,"name"));ui.label(text(d,"value"));}}
                ui.separator();ui.strong("Exact synthetic evidence");
                if let Some(supports)=row["assertion"]["support"].as_array(){for s in supports{ui.small(text(s,"artifactRef"));ui.label(text(s,"exactText"));ui.small(text(s,"digest"));ui.small(text(s,"locator"));}}
                ui.separator();ui.label("Integrity: byte binding checked. Attribution / trusted time / corroboration / decision acceptance: unverified. No source collection or numerical execution is implied.");
            }else{ui.label("Select a row or map marker. Tab navigates controls; arrow keys select results when no text control has focus.");}
        });
    });
    egui::CentralPanel::default().show(ctx,|ui|{
        let shown_product=projection.as_ref().and_then(|p|p["parameters"][0]["value"].as_str()).unwrap_or(&controls.product);
        let title=match shown_product{"materials"=>"MATERIALS / polypropylene investigation","procurement"=>"PROCUREMENT / requirement revision history",_=>"CORRIDOR / Detroit to Windsor to Brampton"};
        ui.heading(title);
        if let Some(p)=&projection {if let Some(warnings)=p["coverageWarnings"].as_array(){for w in warnings{ui.small(format!("COVERAGE GAP · {}",w.as_str().unwrap_or("unknown")));}}}
        ui.separator();ui.label("Schematic EPSG:4326 map · author-created positions · not navigational geometry");
        let (rect,_)=ui.allocate_exact_size(egui::vec2(ui.available_width(),240.0),egui::Sense::hover());
        ui.painter().rect_filled(rect,4.0,egui::Color32::from_rgb(12,18,25));
        let point=|lon:f64,lat:f64|egui::pos2(rect.left()+((lon+84.0)/5.0) as f32*rect.width(),rect.bottom()-((lat-41.0)/4.0) as f32*rect.height());
        for lat in [42.0,43.0,44.0]{ui.painter().line_segment([point(-84.0,lat),point(-79.0,lat)],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}
        for lon in [-83.0,-82.0,-81.0,-80.0]{ui.painter().line_segment([point(lon,41.0),point(lon,45.0)],egui::Stroke::new(1.0,egui::Color32::from_gray(40)));}
        let path=[point(-83.05,42.33),point(-83.04,42.31),point(-81.22,42.95),point(-79.76,43.73)];
        for p in path.windows(2){ui.painter().line_segment([p[0],p[1]],egui::Stroke::new(2.0,egui::Color32::from_rgb(47,100,111)));}
        if let Some(rows)=rows {
            for (i,row) in rows.iter().enumerate(){let p=point(row["longitude"].as_f64().unwrap_or(0.0),row["latitude"].as_f64().unwrap_or(0.0));let selected=row["id"].as_str()==state.selected_id.as_deref();
                ui.painter().circle_filled(p,if selected{7.0}else{5.0},if selected{egui::Color32::WHITE}else{egui::Color32::from_rgb(85,183,185)});
                if ui.interact(egui::Rect::from_center_size(p,egui::vec2(18.0,18.0)),egui::Id::new(("map",i)),egui::Sense::click()).clicked(){state.selected_id=row["id"].as_str().map(str::to_owned);}
            }
            ui.add_space(8.0);ui.strong(format!("{} available records · selection links map, table and evidence",rows.len()));
            egui::ScrollArea::vertical().max_height(300.0).show(ui,|ui|{
                egui::Grid::new("results").striped(true).num_columns(3).show(ui,|ui|{
                    ui.strong("Record / version");ui.strong("Status");ui.strong("Usable UTC");ui.end_row();
                    for row in rows{if ui.selectable_label(row["id"].as_str()==state.selected_id.as_deref(),text(row,"title")).clicked(){state.selected_id=row["id"].as_str().map(str::to_owned);}ui.label(text(row,"status"));ui.label(text(row,"availableAt"));ui.end_row();}
                });
            });
            if rows.is_empty(){ui.label("EMPTY AT THIS CUTOFF · This is not evidence that conditions were normal or demand was absent.");}
        }else{ui.label("No projection loaded. Start the local fixture service, then choose Refresh. A disconnected service is never replaced with invented live data.");}
    });
    if request {
        let cutoff = format!("2026-10-18T{:02}:00:00Z", controls.hour);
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
        let output = ctx.run(input, |ctx| draw(ctx, s, c, b));
        assert!(!output.shapes.is_empty());
    }
    #[test]
    fn keyboard_selection_changes_all_panel_identity() {
        let ctx = egui::Context::default();
        let mut s = state();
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
