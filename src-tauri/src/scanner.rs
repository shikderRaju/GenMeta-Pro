use crate::models::{MediaKind, QueuedFile};
use std::path::Path;
use uuid::Uuid;
use walkdir::WalkDir;

pub const RASTER_EXTS: &[&str] = &["jpg", "jpeg", "png", "tiff", "tif", "bmp", "webp", "psd", "psb", "heic"];
pub const VECTOR_EXTS: &[&str] = &["eps", "ai", "svg", "ps"];
pub const DOC_EXTS: &[&str] = &["pdf"];
pub const VIDEO_EXTS: &[&str] = &["mp4", "mov", "mkv", "avi", "wmv", "flv", "mpeg", "mpg", "webm", "gif"];
pub const AUDIO_EXTS: &[&str] = &["mp3", "wav", "aac", "flac", "ogg"];

pub fn classify_extension(ext: &str) -> MediaKind {
    let lower = ext.trim_start_matches('.').to_lowercase();
    if RASTER_EXTS.contains(&lower.as_str()) {
        MediaKind::Image
    } else if VECTOR_EXTS.contains(&lower.as_str()) {
        MediaKind::Vector
    } else if DOC_EXTS.contains(&lower.as_str()) {
        MediaKind::Document
    } else if VIDEO_EXTS.contains(&lower.as_str()) {
        MediaKind::Video
    } else if AUDIO_EXTS.contains(&lower.as_str()) {
        MediaKind::Audio
    } else {
        MediaKind::Unsupported
    }
}

pub fn build_queued_file(path: &Path) -> Option<QueuedFile> {
    if !path.is_file() {
        return None;
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let media_kind = classify_extension(&ext);
    if media_kind == MediaKind::Unsupported {
        return None;
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string();
    let parent_dir = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let size_bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let has_non_ascii = !file_name.is_ascii();

    Some(QueuedFile {
        id: Uuid::new_v4().to_string(),
        path: path.to_string_lossy().to_string(),
        file_name,
        parent_dir,
        extension: format!(".{}", ext),
        media_kind,
        size_bytes,
        has_non_ascii,
        status: "queued".into(),
        error: None,
    })
}

pub fn scan_paths(paths: &[String], recursive: bool) -> Vec<QueuedFile> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();

    for raw in paths {
        let p = Path::new(raw);
        if p.is_file() {
            if seen.insert(p.to_string_lossy().to_string()) {
                if let Some(q) = build_queued_file(p) {
                    out.push(q);
                }
            }
        } else if p.is_dir() {
            let walker = if recursive {
                WalkDir::new(p).follow_links(false)
            } else {
                WalkDir::new(p).max_depth(1).follow_links(false)
            };
            for entry in walker.into_iter().filter_map(|e| e.ok()) {
                let ep = entry.path();
                if ep.is_file() {
                    // Skip previous GenMeta output folders
                    let s = ep.to_string_lossy();
                    if s.contains("GenMeta_Result_") {
                        continue;
                    }
                    if seen.insert(s.to_string()) {
                        if let Some(q) = build_queued_file(ep) {
                            out.push(q);
                        }
                    }
                }
            }
        }
    }

    out.sort_by(|a, b| a.file_name.to_lowercase().cmp(&b.file_name.to_lowercase()));
    out
}

pub fn all_supported_extensions() -> Vec<&'static str> {
    let mut v = Vec::new();
    v.extend_from_slice(RASTER_EXTS);
    v.extend_from_slice(VECTOR_EXTS);
    v.extend_from_slice(DOC_EXTS);
    v.extend_from_slice(VIDEO_EXTS);
    v.extend_from_slice(AUDIO_EXTS);
    v
}
