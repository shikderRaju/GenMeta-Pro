use crate::models::{MediaKind, MediaTechnicalInfo, VectorOutputSettings};
use crate::sidecars::{exiftool, ffmpeg, ghostscript, SidecarManager};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::imageops::FilterType;
use image::ImageFormat;
use std::io::Cursor;
use std::path::Path;

pub fn resize_png_bytes(raw_bytes: &[u8], max_edge: u32) -> Option<(Vec<u8>, u32, u32)> {
    let img = image::load_from_memory(raw_bytes).ok()?;
    let (orig_w, orig_h) = (img.width(), img.height());
    let resized = if orig_w > max_edge || orig_h > max_edge {
        img.resize(max_edge, max_edge, FilterType::Lanczos3)
    } else {
        img
    };
    let mut out = Cursor::new(Vec::new());
    resized.write_to(&mut out, ImageFormat::Png).ok()?;
    Some((out.into_inner(), orig_w, orig_h))
}

/// Pure-Rust SVG rendering via resvg so SVG works even if Ghostscript is absent.
fn render_svg_to_png(path: &Path, max_edge: u32) -> Option<(Vec<u8>, u32, u32)> {
    let data = std::fs::read(path).ok()?;
    let opt = resvg::usvg::Options::default();
    let tree = resvg::usvg::Tree::from_data(&data, &opt).ok()?;
    let size = tree.size();
    let orig_w = size.width().max(1.0);
    let orig_h = size.height().max(1.0);
    let scale = (max_edge as f32 / orig_w.max(orig_h)).min(2.0).max(0.1);
    let target_w = (orig_w * scale).round().max(16.0) as u32;
    let target_h = (orig_h * scale).round().max(16.0) as u32;
    let mut pixmap = resvg::tiny_skia::Pixmap::new(target_w, target_h)?;
    pixmap.fill(resvg::tiny_skia::Color::WHITE);
    let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());
    let png = pixmap.encode_png().ok()?;
    Some((png, orig_w.round() as u32, orig_h.round() as u32))
}

pub async fn inspect_and_render_preview(
    manager: &SidecarManager,
    path: &Path,
    kind: &MediaKind,
    vec_opts: &VectorOutputSettings,
) -> MediaTechnicalInfo {
    let mut info = MediaTechnicalInfo {
        width: None,
        height: None,
        color_space: None,
        bounding_box: None,
        page_count: None,
        duration_secs: None,
        fps: None,
        codec: None,
        sample_rate: None,
        channels: None,
        existing_exif: exiftool::read_metadata(manager, path).await,
        preview_png_base64: None,
    };

    if let Some(ref exif) = info.existing_exif {
        info.width = exif.get("ImageWidth").and_then(|v| v.as_u64()).map(|n| n as u32);
        info.height = exif.get("ImageHeight").and_then(|v| v.as_u64()).map(|n| n as u32);
        info.color_space = exif
            .get("ColorMode")
            .or_else(|| exif.get("ColorSpace"))
            .and_then(|v| v.as_str())
            .map(String::from);
    }

    let max_edge = vec_opts.max_preview_edge.clamp(512, 2048);
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match kind {
        MediaKind::Image => {
            if let Ok(bytes) = std::fs::read(path) {
                if let Some((png, w, h)) = resize_png_bytes(&bytes, max_edge) {
                    info.width = info.width.or(Some(w));
                    info.height = info.height.or(Some(h));
                    info.preview_png_base64 = Some(STANDARD.encode(png));
                } else {
                    // Fallback via FFmpeg for HEIC/PSD/PSB if image crate cannot decode natively
                    if let Ok(ff_png) = ffmpeg::extract_keyframe_png(manager, path, None, max_edge).await {
                        info.preview_png_base64 = Some(STANDARD.encode(ff_png));
                    }
                }
            }
        }
        MediaKind::Vector | MediaKind::Document => {
            if ext == "svg" {
                if let Some((png, w, h)) = render_svg_to_png(path, max_edge) {
                    info.width = Some(w);
                    info.height = Some(h);
                    info.color_space = Some("RGB".into());
                    info.preview_png_base64 = Some(STANDARD.encode(png));
                }
            } else {
                let vmeta = ghostscript::extract_vector_metadata(
                    manager,
                    path,
                    vec_opts.ghostscript_custom_path.as_deref(),
                )
                .await;
                info.bounding_box = vmeta.bounding_box;
                info.color_space = info.color_space.or(vmeta.color_space);
                info.page_count = vmeta.page_count;
                if let (Some(wp), Some(hp)) = (vmeta.width_pt, vmeta.height_pt) {
                    info.width = Some(wp.round() as u32);
                    info.height = Some(hp.round() as u32);
                }

                if let Ok(raw_png) = ghostscript::rasterize_to_png(
                    manager,
                    path,
                    vec_opts.raster_dpi,
                    vec_opts.convert_cmyk_to_rgb,
                    vec_opts.ghostscript_custom_path.as_deref(),
                )
                .await
                {
                    if let Some((png, w, h)) = resize_png_bytes(&raw_png, max_edge) {
                        info.width = info.width.or(Some(w));
                        info.height = info.height.or(Some(h));
                        info.preview_png_base64 = Some(STANDARD.encode(png));
                    }
                }
            }
        }
        MediaKind::Video => {
            if let Some(probe) = ffmpeg::probe_media(manager, path).await {
                info.width = probe.width;
                info.height = probe.height;
                info.duration_secs = probe.duration_secs;
                info.fps = probe.fps;
                info.codec = probe.codec;
            }
            if let Ok(frame_png) =
                ffmpeg::extract_keyframe_png(manager, path, info.duration_secs, max_edge).await
            {
                info.preview_png_base64 = Some(STANDARD.encode(frame_png));
            }
        }
        MediaKind::Audio => {
            if let Some(probe) = ffmpeg::probe_media(manager, path).await {
                info.duration_secs = probe.duration_secs;
                info.codec = probe.codec;
                info.sample_rate = probe.sample_rate;
                info.channels = probe.channels;
            }
        }
        MediaKind::Unsupported => {}
    }

    info
}
