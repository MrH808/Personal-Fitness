// A small native window around the live Lift Log web app.
// It loads https://mrh808.github.io/Personal-Fitness/, so app updates arrive without reinstalling.
// The first launch opens maximized; after that the window reopens the way it was closed
// (size, position, maximized), thanks to the window-state plugin.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .run(tauri::generate_context!())
        .expect("error while running Lift Log");
}
