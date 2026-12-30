pub mod ai;
pub mod commands;
pub mod csv_engine;
pub mod db;
pub mod media_preview;
pub mod models;
pub mod processor;
pub mod scanner;
pub mod sidecars;

use commands::AppState;
use db::Database;
use sidecars::SidecarManager;
use std::sync::Arc;
use tauri::Manager;
use tokio::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let resource_dir = app.path().resource_dir().unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());
            let app_data_dir = app.path().app_local_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("genmeta-pro"));
            std::fs::create_dir_all(&app_data_dir)?;

            let db_path = app_data_dir.join("genmeta_pro.sqlite3");
            let db = Arc::new(Database::open(&db_path)?);

            let sidecars = Arc::new(SidecarManager::new(resource_dir, app_data_dir));
            let _ = sidecars.initialize_and_extract(false);

            app.manage(AppState {
                db,
                sidecars,
                active_cancel: Arc::new(Mutex::new(None)),
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::scan_files,
            commands::get_supported_extensions,
            commands::get_settings,
            commands::save_settings,
            commands::list_api_keys,
            commands::reveal_api_key,
            commands::add_api_key,
            commands::update_api_key,
            commands::delete_api_key,
            commands::test_api_key,
            commands::fetch_ollama_models,
            commands::get_sidecars_status,
            commands::test_ghostscript,
            commands::test_exiftool,
            commands::test_ffmpeg,
            commands::repair_bundled_tools,
            commands::start_generation,
            commands::cancel_generation,
            commands::update_generated_item,
            commands::embed_items_exiftool,
            commands::export_csv_batch,
            commands::list_history_jobs,
            commands::get_job_items,
            commands::delete_history_job,
            commands::clear_history,
            commands::open_folder_in_explorer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GenMeta Pro");
}
