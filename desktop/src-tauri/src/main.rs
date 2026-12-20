// A small native window around the live Lift Log web app.
// It loads https://mrh808.github.io/Personal-Fitness/, so app updates arrive without reinstalling.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Lift Log");
}
