use crate::ai::prompt::{build_system_prompt, build_user_prompt};
use crate::ai::providers::generate_with_failover;
use crate::ai::validator::{parse_raw_json, validate_and_normalize};
use crate::ai::KeyPool;
use crate::db::Database;
use crate::media_preview::inspect_and_render_preview;
use crate::models::{AppSettings, GeneratedItem, HistoryJob, ProgressEvent, QueuedFile};
use crate::sidecars::{exiftool, SidecarManager};
use anyhow::Result;
use chrono::Utc;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::Semaphore;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

pub async fn run_generation_batch(
    app: AppHandle,
    db: Arc<Database>,
    sidecars: Arc<SidecarManager>,
    files: Vec<QueuedFile>,
    settings: AppSettings,
    folder_path: String,
    cancel: CancellationToken,
) -> Result<(HistoryJob, Vec<GeneratedItem>)> {
    let job_id = Uuid::new_v4().to_string();
    let folder_name = Path::new(&folder_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Batch Selection")
        .to_string();

    let now = Utc::now().to_rfc3339();
    let job = HistoryJob {
        id: job_id.clone(),
        folder_name,
        folder_path: folder_path.clone(),
        total_files: files.len() as u32,
        success_count: 0,
        error_count: 0,
        csv_output_dir: None,
        created_at: now,
    };
    db.create_history_job(&job)?;

    let concurrency = if settings.api.parallel_speed >= 2 { 2 } else { 1 };
    let sem = Arc::new(Semaphore::new(concurrency));
    let pool = Arc::new(KeyPool::new(db.clone()));
    let completed = Arc::new(AtomicUsize::new(0));
    let success = Arc::new(AtomicUsize::new(0));
    let failed = Arc::new(AtomicUsize::new(0));
    let total = files.len();
    let sys_prompt = Arc::new(build_system_prompt());
    let results = Arc::new(tokio::sync::Mutex::new(Vec::<GeneratedItem>::with_capacity(total)));

    let mut handles = Vec::with_capacity(total);
    for file in files {
        let sem_c = sem.clone();
        let cancel_c = cancel.clone();
        let app_c = app.clone();
        let db_c = db.clone();
        let sc_c = sidecars.clone();
        let pool_c = pool.clone();
        let settings_c = settings.clone();
        let sys_c = sys_prompt.clone();
        let comp_c = completed.clone();
        let succ_c = success.clone();
        let fail_c = failed.clone();
        let job_id_c = job_id.clone();
        let res_c = results.clone();

        handles.push(tokio::spawn(async move {
            let _permit = tokio::select! {
                _ = cancel_c.cancelled() => return,
                p = sem_c.acquire_owned() => match p {
                    Ok(g) => g,
                    Err(_) => return,
                }
            };

            if cancel_c.is_cancelled() {
                return;
            }

            let _ = app_c.emit(
                "generation:progress",
                ProgressEvent {
                    job_id: job_id_c.clone(),
                    total,
                    completed: comp_c.load(Ordering::Relaxed),
                    success: succ_c.load(Ordering::Relaxed),
                    failed: fail_c.load(Ordering::Relaxed),
                    current_file: file.file_name.clone(),
                    phase: "extracting".into(),
                    item: None,
                },
            );

            let path_obj = Path::new(&file.path);
            let tech = inspect_and_render_preview(&sc_c, path_obj, &file.media_kind, &settings_c.vector_output).await;

            if cancel_c.is_cancelled() {
                return;
            }

            let _ = app_c.emit(
                "generation:progress",
                ProgressEvent {
                    job_id: job_id_c.clone(),
                    total,
                    completed: comp_c.load(Ordering::Relaxed),
                    success: succ_c.load(Ordering::Relaxed),
                    failed: fail_c.load(Ordering::Relaxed),
                    current_file: file.file_name.clone(),
                    phase: "generating".into(),
                    item: None,
                },
            );

            let user_prompt = build_user_prompt(&file, &tech, &settings_c.metadata, &settings_c.custom_prompts);
            let call_res = generate_with_failover(
                &pool_c,
                &settings_c.api,
                &sys_c,
                &user_prompt,
                tech.preview_png_base64.as_deref(),
            )
            .await;

            let item = match call_res {
                Ok(ai_out) => match parse_raw_json(&ai_out.raw_text) {
                    Ok(raw_meta) => {
                        let norm = validate_and_normalize(raw_meta, &file, &settings_c.metadata);
                        // Optional ExifTool metadata embed back into file
                        if settings_c.vector_output.embed_exiftool_metadata && !cancel_c.is_cancelled() {
                            let _ = exiftool::embed_metadata(
                                &sc_c,
                                path_obj,
                                &norm.title,
                                &norm.description,
                                &norm.keywords,
                            )
                            .await;
                        }
                        succ_c.fetch_add(1, Ordering::Relaxed);
                        GeneratedItem {
                            id: Uuid::new_v4().to_string(),
                            job_id: job_id_c.clone(),
                            source_path: file.path.clone(),
                            file_name: file.file_name.clone(),
                            extension: file.extension.clone(),
                            media_kind: format!("{:?}", file.media_kind).to_lowercase(),
                            width: tech.width,
                            height: tech.height,
                            color_space: tech.color_space.clone(),
                            duration_secs: tech.duration_secs,
                            fps: tech.fps,
                            codec: tech.codec.clone(),
                            title: norm.title,
                            description: norm.description,
                            keywords: norm.keywords,
                            adobe_category_id: norm.adobe_category_id,
                            adobe_category_name: norm.adobe_category_name,
                            shutterstock_categories: norm.shutterstock_categories,
                            is_editorial: norm.is_editorial,
                            is_illustration: norm.is_illustration,
                            is_mature: false,
                            status: "success".into(),
                            error: None,
                            provider_used: ai_out.provider,
                            model_used: ai_out.model,
                            created_at: Utc::now().to_rfc3339(),
                        }
                    }
                    Err(e) => {
                        fail_c.fetch_add(1, Ordering::Relaxed);
                        GeneratedItem {
                            id: Uuid::new_v4().to_string(),
                            job_id: job_id_c.clone(),
                            source_path: file.path.clone(),
                            file_name: file.file_name.clone(),
                            extension: file.extension.clone(),
                            media_kind: format!("{:?}", file.media_kind).to_lowercase(),
                            width: tech.width,
                            height: tech.height,
                            color_space: tech.color_space.clone(),
                            duration_secs: tech.duration_secs,
                            fps: tech.fps,
                            codec: tech.codec.clone(),
                            title: String::new(),
                            description: String::new(),
                            keywords: Vec::new(),
                            adobe_category_id: 8,
                            adobe_category_name: "Graphic Resources".into(),
                            shutterstock_categories: Vec::new(),
                            is_editorial: false,
                            is_illustration: false,
                            is_mature: false,
                            status: "error".into(),
                            error: Some(e.to_string()),
                            provider_used: ai_out.provider,
                            model_used: ai_out.model,
                            created_at: Utc::now().to_rfc3339(),
                        }
                    }
                },
                Err(e) => {
                    fail_c.fetch_add(1, Ordering::Relaxed);
                    GeneratedItem {
                        id: Uuid::new_v4().to_string(),
                        job_id: job_id_c.clone(),
                        source_path: file.path.clone(),
                        file_name: file.file_name.clone(),
                        extension: file.extension.clone(),
                        media_kind: format!("{:?}", file.media_kind).to_lowercase(),
                        width: tech.width,
                        height: tech.height,
                        color_space: tech.color_space.clone(),
                        duration_secs: tech.duration_secs,
                        fps: tech.fps,
                        codec: tech.codec.clone(),
                        title: String::new(),
                        description: String::new(),
                        keywords: Vec::new(),
                        adobe_category_id: 8,
                        adobe_category_name: "Graphic Resources".into(),
                        shutterstock_categories: Vec::new(),
                        is_editorial: false,
                        is_illustration: false,
                        is_mature: false,
                        status: "error".into(),
                        error: Some(e.to_string()),
                        provider_used: settings_c.api.active_provider.clone(),
                        model_used: String::new(),
                        created_at: Utc::now().to_rfc3339(),
                    }
                }
            };

            let _ = db_c.upsert_generated_item(&item);
            let done_now = comp_c.fetch_add(1, Ordering::Relaxed) + 1;
            let _ = app_c.emit(
                "generation:progress",
                ProgressEvent {
                    job_id: job_id_c.clone(),
                    total,
                    completed: done_now,
                    success: succ_c.load(Ordering::Relaxed),
                    failed: fail_c.load(Ordering::Relaxed),
                    current_file: file.file_name.clone(),
                    phase: "generating".into(),
                    item: Some(item.clone()),
                },
            );
            res_c.lock().await.push(item);
        }));
    }

    for h in handles {
        let _ = h.await;
    }

    let final_succ = success.load(Ordering::Relaxed) as u32;
    let final_fail = failed.load(Ordering::Relaxed) as u32;
    let _ = db.finalize_history_job(&job_id, final_succ, final_fail);

    let phase = if cancel.is_cancelled() { "cancelled" } else { "done" };
    let _ = app.emit(
        "generation:progress",
        ProgressEvent {
            job_id: job_id.clone(),
            total,
            completed: completed.load(Ordering::Relaxed),
            success: final_succ as usize,
            failed: final_fail as usize,
            current_file: String::new(),
            phase: phase.into(),
            item: None,
        },
    );

    let mut final_job = job;
    final_job.success_count = final_succ;
    final_job.error_count = final_fail;
    let final_items = results.lock().await.clone();
    Ok((final_job, final_items))
}
