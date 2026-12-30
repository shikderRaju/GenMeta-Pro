use crate::ai::providers::{list_ollama_models, test_single_key};
use crate::csv_engine;
use crate::db::Database;
use crate::models::{
    AllSidecarsStatus, ApiKeyRecord, AppSettings, ExportCsvRequest, ExportResult, GeneratedItem,
    HistoryJob, QueuedFile, SidecarToolStatus,
};
use crate::processor::run_generation_batch;
use crate::scanner;
use crate::sidecars::{exiftool, SidecarManager};
use std::path::Path;
use std::sync::Arc;
use tauri::{AppHandle, State};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

pub struct AppState {
    pub db: Arc<Database>,
    pub sidecars: Arc<SidecarManager>,
    pub active_cancel: Arc<Mutex<Option<CancellationToken>>>,
}

#[tauri::command]
pub fn scan_files(paths: Vec<String>, recursive: bool) -> Vec<QueuedFile> {
    scanner::scan_paths(&paths, recursive)
}

#[tauri::command]
pub fn get_supported_extensions() -> Vec<&'static str> {
    scanner::all_supported_extensions()
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    state.db.get_settings().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_settings(settings: AppSettings, state: State<'_, AppState>) -> Result<(), String> {
    state.db.save_settings(&settings).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_api_keys(
    provider: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<ApiKeyRecord>, String> {
    state
        .db
        .list_api_keys(provider.as_deref(), false)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reveal_api_key(id: String, state: State<'_, AppState>) -> Result<String, String> {
    state.db.reveal_api_key(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_api_key(
    provider: String,
    label: String,
    key_value: String,
    state: State<'_, AppState>,
) -> Result<ApiKeyRecord, String> {
    state
        .db
        .add_api_key(&provider, &label, &key_value)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_api_key(
    id: String,
    label: String,
    key_value: Option<String>,
    is_active: bool,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .db
        .update_api_key(&id, &label, key_value.as_deref(), is_active)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_api_key(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.db.delete_api_key(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn test_api_key(
    provider: String,
    key_value: String,
    model: String,
    ollama_base_url: String,
) -> Result<String, String> {
    test_single_key(&provider, &key_value, &model, &ollama_base_url)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fetch_ollama_models(base_url: String) -> Result<Vec<String>, String> {
    list_ollama_models(&base_url).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_sidecars_status(state: State<'_, AppState>) -> Result<AllSidecarsStatus, String> {
    let settings = state.db.get_settings().map_err(|e| e.to_string())?;
    Ok(state
        .sidecars
        .status_all(settings.vector_output.ghostscript_custom_path.as_deref())
        .await)
}

#[tauri::command]
pub async fn test_ghostscript(
    custom_path: Option<String>,
    state: State<'_, AppState>,
) -> Result<SidecarToolStatus, String> {
    Ok(state.sidecars.test_ghostscript(custom_path.as_deref()).await)
}

#[tauri::command]
pub async fn test_exiftool(state: State<'_, AppState>) -> Result<SidecarToolStatus, String> {
    Ok(state.sidecars.test_exiftool().await)
}

#[tauri::command]
pub async fn test_ffmpeg(state: State<'_, AppState>) -> Result<SidecarToolStatus, String> {
    Ok(state.sidecars.test_ffmpeg().await)
}

#[tauri::command]
pub async fn repair_bundled_tools(state: State<'_, AppState>) -> Result<AllSidecarsStatus, String> {
    state
        .sidecars
        .initialize_and_extract(true)
        .map_err(|e| e.to_string())?;
    let settings = state.db.get_settings().map_err(|e| e.to_string())?;
    Ok(state
        .sidecars
        .status_all(settings.vector_output.ghostscript_custom_path.as_deref())
        .await)
}

#[tauri::command]
pub async fn start_generation(
    app: AppHandle,
    files: Vec<QueuedFile>,
    folder_path: String,
    state: State<'_, AppState>,
) -> Result<(HistoryJob, Vec<GeneratedItem>), String> {
    if files.is_empty() {
        return Err("No files queued for generation.".into());
    }
    let settings = state.db.get_settings().map_err(|e| e.to_string())?;
    let cancel_token = CancellationToken::new();
    {
        let mut guard = state.active_cancel.lock().await;
        if let Some(prev) = guard.take() {
            prev.cancel();
        }
        *guard = Some(cancel_token.clone());
    }

    let result = run_generation_batch(
        app,
        state.db.clone(),
        state.sidecars.clone(),
        files,
        settings,
        folder_path,
        cancel_token,
    )
    .await;

    {
        let mut guard = state.active_cancel.lock().await;
        *guard = None;
    }

    result.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cancel_generation(state: State<'_, AppState>) -> Result<(), String> {
    let mut guard = state.active_cancel.lock().await;
    if let Some(token) = guard.take() {
        token.cancel();
    }
    Ok(())
}

#[tauri::command]
pub fn update_generated_item(
    item: GeneratedItem,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.db.upsert_generated_item(&item).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn embed_items_exiftool(
    items: Vec<GeneratedItem>,
    state: State<'_, AppState>,
) -> Result<(usize, usize), String> {
    let mut ok = 0usize;
    let mut fail = 0usize;
    for item in items {
        let res = exiftool::embed_metadata(
            &state.sidecars,
            Path::new(&item.source_path),
            &item.title,
            &item.description,
            &item.keywords,
        )
        .await;
        if res.is_ok() {
            ok += 1;
        } else {
            fail += 1;
        }
    }
    Ok((ok, fail))
}

#[tauri::command]
pub fn export_csv_batch(
    req: ExportCsvRequest,
    state: State<'_, AppState>,
) -> Result<ExportResult, String> {
    let settings = state.db.get_settings().map_err(|e| e.to_string())?;
    let res = csv_engine::export_csvs(&req, &settings.csv_export).map_err(|e| e.to_string())?;
    if !req.job_id.trim().is_empty() {
        let _ = state.db.update_job_csv_dir(&req.job_id, &res.output_dir);
    }
    Ok(res)
}

#[tauri::command]
pub fn list_history_jobs(state: State<'_, AppState>) -> Result<Vec<HistoryJob>, String> {
    state.db.list_history_jobs().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_job_items(job_id: String, state: State<'_, AppState>) -> Result<Vec<GeneratedItem>, String> {
    state.db.get_job_items(&job_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_history_job(job_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.db.delete_history_job(&job_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_history(state: State<'_, AppState>) -> Result<(), String> {
    state.db.clear_history().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_folder_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let cmd = "explorer";
    #[cfg(target_os = "macos")]
    let cmd = "open";
    #[cfg(all(unix, not(target_os = "macos")))]
    let cmd = "xdg-open";

    std::process::Command::new(cmd)
        .arg(&path)
        .spawn()
        .map_err(|e| format!("Failed to open folder '{}': {}", path, e))?;
    Ok(())
}
