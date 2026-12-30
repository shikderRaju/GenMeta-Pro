use crate::models::SidecarToolStatus;
use crate::sidecars::SidecarManager;
use anyhow::{anyhow, Result};
use regex::Regex;
use std::path::Path;
use std::time::Instant;
use tokio::process::Command;

pub async fn probe(manager: &SidecarManager, custom_override: Option<&str>) -> SidecarToolStatus {
    let (bin, source) = manager.ghostscript_bin(custom_override);
    let Some(path) = bin else {
        return SidecarToolStatus {
            name: "Ghostscript".into(),
            bundled: false,
            available: false,
            source,
            path: None,
            version: None,
            latency_ms: None,
            message: "Binary not found in resources/bin/ghostscript/ or PATH. Run `npm run fetch:sidecars` or click Repair.".into(),
        };
    };

    let t0 = Instant::now();
    let mut cmd = Command::new(&path);
    cmd.arg("--version");
    #[cfg(windows)]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW

    match cmd.output().await {
        Ok(out) if out.status.success() => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            let bundled = source == "bundled" || source == "extracted";
            SidecarToolStatus {
                name: "Ghostscript".into(),
                bundled,
                available: true,
                source,
                path: Some(path.to_string_lossy().to_string()),
                version: Some(ver.clone()),
                latency_ms: Some(t0.elapsed().as_millis() as u64),
                message: format!("Ghostscript v{} ready for EPS/AI/PS/PDF rasterization", ver),
            }
        }
        Ok(out) => SidecarToolStatus {
            name: "Ghostscript".into(),
            bundled: source == "bundled" || source == "extracted",
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: Some(t0.elapsed().as_millis() as u64),
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
        },
        Err(e) => SidecarToolStatus {
            name: "Ghostscript".into(),
            bundled: false,
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: None,
            message: format!("Failed to execute Ghostscript: {}", e),
        },
    }
}

#[derive(Debug, Default)]
pub struct VectorMeta {
    pub bounding_box: Option<String>,
    pub width_pt: Option<f64>,
    pub height_pt: Option<f64>,
    pub color_space: Option<String>,
    pub page_count: Option<u32>,
}

/// Inspect EPS / AI / PS / PDF headers + Ghostscript bbox device for metadata.
pub async fn extract_vector_metadata(
    manager: &SidecarManager,
    input_path: &Path,
    custom_override: Option<&str>,
) -> VectorMeta {
    let mut meta = VectorMeta::default();

    // Fast header scan (safe up to 64 KB) for DSC comments & color space tokens
    if let Ok(bytes) = std::fs::read(input_path) {
        let slice = &bytes[..bytes.len().min(65536)];
        let text = String::from_utf8_lossy(slice);
        if let Ok(re) = Regex::new(r"%%(HiRes)?BoundingBox:\s*([-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+)") {
            if let Some(cap) = re.captures(&text) {
                let bb = cap[2].trim().to_string();
                let parts: Vec<f64> = bb.split_whitespace().filter_map(|s| s.parse().ok()).collect();
                if parts.len() == 4 {
                    meta.width_pt = Some((parts[2] - parts[0]).abs());
                    meta.height_pt = Some((parts[3] - parts[1]).abs());
                }
                meta.bounding_box = Some(bb);
            }
        }
        if let Ok(re_pages) = Regex::new(r"%%Pages:\s*(\d+)") {
            if let Some(cap) = re_pages.captures(&text) {
                meta.page_count = cap[1].parse().ok();
            }
        }
        if text.contains("DeviceCMYK") || text.contains("CMYKCustomColor") || text.contains("setcmykcolor") {
            meta.color_space = Some("CMYK".into());
        } else if text.contains("DeviceRGB") || text.contains("setrgbcolor") {
            meta.color_space = Some("RGB".into());
        } else if text.contains("DeviceGray") || text.contains("setgray") {
            meta.color_space = Some("Grayscale".into());
        }
    }

    // Refine bounding box via Ghostscript bbox device if available
    if meta.bounding_box.is_none() {
        let (bin, _) = manager.ghostscript_bin(custom_override);
        if let Some(gs_path) = bin {
            let mut cmd = Command::new(gs_path);
            cmd.args(["-dSAFER", "-dBATCH", "-dNOPAUSE", "-dLastPage=1", "-sDEVICE=bbox"])
                .arg(input_path);
            #[cfg(windows)]
            cmd.creation_flags(0x08000000);
            if let Ok(out) = cmd.output().await {
                let stderr = String::from_utf8_lossy(&out.stderr);
                if let Ok(re) = Regex::new(r"%%HiResBoundingBox:\s*([-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+)") {
                    if let Some(cap) = re.captures(&stderr) {
                        let bb = cap[1].trim().to_string();
                        let parts: Vec<f64> = bb.split_whitespace().filter_map(|s| s.parse().ok()).collect();
                        if parts.len() == 4 {
                            meta.width_pt = Some((parts[2] - parts[0]).abs());
                            meta.height_pt = Some((parts[3] - parts[1]).abs());
                        }
                        meta.bounding_box = Some(bb);
                    }
                }
            }
        }
    }

    meta
}

/// Rasterize page 1 of an EPS/AI/PS/PDF file into PNG bytes using bundled Ghostscript.
pub async fn rasterize_to_png(
    manager: &SidecarManager,
    input_path: &Path,
    dpi: u32,
    cmyk_to_rgb: bool,
    custom_override: Option<&str>,
) -> Result<Vec<u8>> {
    let (bin, _) = manager.ghostscript_bin(custom_override);
    let gs_path = bin.ok_or_else(|| {
        anyhow!("Ghostscript binary is not available. Check Vector & Output settings or run Repair.")
    })?;

    let tmp_png = std::env::temp_dir().join(format!("genmeta_gs_{}.png", uuid::Uuid::new_v4()));
    let clamped_dpi = dpi.clamp(72, 600);
    let ext = input_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let mut cmd = Command::new(&gs_path);
    cmd.arg("-dSAFER")
        .arg("-dBATCH")
        .arg("-dNOPAUSE")
        .arg("-dQUIET")
        .arg("-dTextAlphaBits=4")
        .arg("-dGraphicsAlphaBits=4")
        .arg("-dFirstPage=1")
        .arg("-dLastPage=1")
        .arg(format!("-r{}", clamped_dpi))
        .arg("-sDEVICE=png16m");

    if ext == "eps" || ext == "ps" {
        cmd.arg("-dEPSCrop");
    } else if ext == "pdf" || ext == "ai" {
        cmd.arg("-dUseCropBox");
    }

    if cmyk_to_rgb {
        cmd.arg("-sColorConversionStrategy=RGB")
            .arg("-dOverrideICC=true");
    }

    cmd.arg(format!("-sOutputFile={}", tmp_png.display()))
        .arg(input_path);

    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let output = cmd.output().await?;
    if !output.status.success() {
        let _ = std::fs::remove_file(&tmp_png);
        return Err(anyhow!(
            "Ghostscript failed ({}): {}",
            output.status,
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }

    let bytes = std::fs::read(&tmp_png)?;
    let _ = std::fs::remove_file(&tmp_png);
    Ok(bytes)
}
