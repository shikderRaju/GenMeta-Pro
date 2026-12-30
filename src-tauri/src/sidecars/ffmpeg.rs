use crate::models::SidecarToolStatus;
use crate::sidecars::SidecarManager;
use anyhow::{anyhow, Result};
use serde_json::Value;
use std::path::Path;
use std::time::Instant;
use tokio::process::Command;

pub async fn probe_ffmpeg(manager: &SidecarManager) -> SidecarToolStatus {
    let (bin, source) = manager.ffmpeg_bin();
    probe_generic("FFmpeg", bin, source).await
}

pub async fn probe_ffprobe(manager: &SidecarManager) -> SidecarToolStatus {
    let (bin, source) = manager.ffprobe_bin();
    probe_generic("FFprobe", bin, source).await
}

async fn probe_generic(name: &str, bin: Option<std::path::PathBuf>, source: String) -> SidecarToolStatus {
    let Some(path) = bin else {
        return SidecarToolStatus {
            name: name.into(),
            bundled: false,
            available: false,
            source,
            path: None,
            version: None,
            latency_ms: None,
            message: format!("{} not found in resources/bin/ffmpeg/ or PATH. Run `npm run fetch:sidecars` or click Repair.", name),
        };
    };

    let t0 = Instant::now();
    let mut cmd = Command::new(&path);
    cmd.arg("-version");
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    match cmd.output().await {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let first_line = stdout.lines().next().unwrap_or("ok").trim().to_string();
            SidecarToolStatus {
                name: name.into(),
                bundled: source == "bundled" || source == "extracted",
                available: true,
                source,
                path: Some(path.to_string_lossy().to_string()),
                version: Some(first_line.clone()),
                latency_ms: Some(t0.elapsed().as_millis() as u64),
                message: format!("{} ready", first_line),
            }
        }
        Ok(out) => SidecarToolStatus {
            name: name.into(),
            bundled: source == "bundled" || source == "extracted",
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: Some(t0.elapsed().as_millis() as u64),
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
        },
        Err(e) => SidecarToolStatus {
            name: name.into(),
            bundled: false,
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: None,
            message: format!("Failed to execute {}: {}", name, e),
        },
    }
}

#[derive(Debug, Default)]
pub struct ProbeMediaInfo {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub duration_secs: Option<f64>,
    pub fps: Option<f64>,
    pub codec: Option<String>,
    pub sample_rate: Option<u32>,
    pub channels: Option<u32>,
}

pub async fn probe_media(manager: &SidecarManager, input_path: &Path) -> Option<ProbeMediaInfo> {
    let (bin, _) = manager.ffprobe_bin();
    let path = bin?;
    let mut cmd = Command::new(path);
    cmd.args(["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams"])
        .arg(input_path);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let out = cmd.output().await.ok()?;
    if !out.status.success() {
        return None;
    }
    let json: Value = serde_json::from_slice(&out.stdout).ok()?;
    let mut info = ProbeMediaInfo::default();

    if let Some(dur_str) = json.pointer("/format/duration").and_then(|v| v.as_str()) {
        info.duration_secs = dur_str.parse::<f64>().ok();
    }

    if let Some(streams) = json.get("streams").and_then(|v| v.as_array()) {
        for s in streams {
            let stype = s.get("codec_type").and_then(|v| v.as_str()).unwrap_or("");
            if stype == "video" && info.width.is_none() {
                info.width = s.get("width").and_then(|v| v.as_u64()).map(|n| n as u32);
                info.height = s.get("height").and_then(|v| v.as_u64()).map(|n| n as u32);
                info.codec = s.get("codec_name").and_then(|v| v.as_str()).map(String::from);
                if let Some(rfr) = s.get("r_frame_rate").and_then(|v| v.as_str()) {
                    let parts: Vec<f64> = rfr.split('/').filter_map(|p| p.parse().ok()).collect();
                    if parts.len() == 2 && parts[1] > 0.0 {
                        info.fps = Some((parts[0] / parts[1] * 100.0).round() / 100.0);
                    }
                }
            } else if stype == "audio" && info.sample_rate.is_none() {
                info.sample_rate = s
                    .get("sample_rate")
                    .and_then(|v| v.as_str())
                    .and_then(|sr| sr.parse::<u32>().ok());
                info.channels = s.get("channels").and_then(|v| v.as_u64()).map(|n| n as u32);
                if info.codec.is_none() {
                    info.codec = s.get("codec_name").and_then(|v| v.as_str()).map(String::from);
                }
            }
        }
    }
    Some(info)
}

/// Extract a single representative PNG keyframe at ~25% duration (max edge scaled).
pub async fn extract_keyframe_png(
    manager: &SidecarManager,
    input_path: &Path,
    duration_secs: Option<f64>,
    max_edge: u32,
) -> Result<Vec<u8>> {
    let (bin, _) = manager.ffmpeg_bin();
    let ffmpeg_path = bin.ok_or_else(|| anyhow!("FFmpeg binary not available"))?;

    let seek_sec = duration_secs.map(|d| (d * 0.25).clamp(0.0, d.max(0.0))).unwrap_or(0.0);
    let tmp_png = std::env::temp_dir().join(format!("genmeta_ff_{}.png", uuid::Uuid::new_v4()));
    let scale_filter = format!(
        "scale='if(gte(iw,ih),min({},iw),-2)':'if(gte(iw,ih),-2,min({},ih))'",
        max_edge, max_edge
    );

    let mut cmd = Command::new(ffmpeg_path);
    cmd.args(["-y", "-ss", &format!("{:.2}", seek_sec), "-i"])
        .arg(input_path)
        .args(["-frames:v", "1", "-vf", &scale_filter, "-f", "image2"])
        .arg(&tmp_png);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let out = cmd.output().await?;
    if !out.status.success() || !tmp_png.exists() {
        let _ = std::fs::remove_file(&tmp_png);
        return Err(anyhow!(
            "FFmpeg keyframe extraction failed: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }

    let bytes = std::fs::read(&tmp_png)?;
    let _ = std::fs::remove_file(&tmp_png);
    Ok(bytes)
}
