//! CPU layout comparison: no claim about rendering, focus or assistive technology.
use bevy::prelude::*;
use bevy_egui::egui;
fn main() {
    let mut app = App::new();
    app.add_plugins(MinimalPlugins);
    app.world_mut().spawn((
        Node::default(),
        Text::new("Evidence · received / usable / unknown"),
    ));
    app.update();
    let context = egui::Context::default();
    let result = context.run(egui::RawInput::default(), |ctx| {
        egui::CentralPanel::default().show(ctx, |ui| {
            egui::Grid::new("evidence").show(ui, |ui| {
                for (k, v) in [
                    ("Received", "12:04 UTC"),
                    ("Usable", "13:10 UTC"),
                    ("Trusted time", "unknown"),
                ] {
                    ui.label(k);
                    ui.label(v);
                    ui.end_row();
                }
            });
        });
    });
    assert!(!result.shapes.is_empty());
    println!(
        "Native UI ECS text/node creation and egui evidence-grid CPU layout passed; rendering/focus/accessibility not established."
    );
}
