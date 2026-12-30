use crate::models::SidecarToolStatus;
use crate::sidecars::SidecarManager;
use anyhow::{anyhow, Result};
use serde_json::Value;
use std::path::Path;
use std::time::Instant;
use tokio::process::Command;

pub async fn probe(manager: &SidecarManager) -> SidecarToolStatus {
    let (bin, source) = manager.exiftool_bin();
    let Some(path) = bin else {
        return SidecarToolStatus {
            name: "ExifTool".into(),
            bundled: false,
            available: false,
            source,
            path: None,
            version: None,
            latency_ms: None,
            message: "Binary not found in resources/bin/exiftool/ or PATH. Run `npm run fetch:sidecars` or click Repair.".into(),
        };
    };

    let t0 = Instant::now();
    let mut cmd = Command::new(&path);
    cmd.arg("-ver");
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    match cmd.output().await {
        Ok(out) if out.status.success() => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            SidecarToolStatus {
                name: "ExifTool".into(),
                bundled: source == "bundled" || source == "extracted",
                available: true,
                source,
                path: Some(path.to_string_lossy().to_string()),
                version: Some(ver.clone()),
                latency_ms: Some(t0.elapsed().as_millis() as u64),
                message: format!("ExifTool v{} ready for IPTC/EXIF/XMP read & embed", ver),
            }
        }
        Ok(out) => SidecarToolStatus {
            name: "ExifTool".into(),
            bundled: source == "bundled" || source == "extracted",
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: Some(t0.elapsed().as_millis() as u64),
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
        },
        Err(e) => SidecarToolStatus {
            name: "ExifTool".into(),
            bundled: false,
            available: false,
            source,
            path: Some(path.to_string_lossy().to_string()),
            version: None,
            latency_ms: None,
            message: format!("Failed to execute ExifTool: {}", e),
        },
    }
}

/// Reads existing IPTC/EXIF/XMP tags as structured JSON.
pub async fn read_metadata(manager: &SidecarManager, input_path: &Path) -> Option<Value> {
    let (bin, _) = manager.exiftool_bin();
    let path = bin?;
    let mut cmd = Command::new(path);
    cmd.args([
        "-j",
        "-charset",
        "filename=utf8",
        "-n",
        "-ImageWidth",
        "-ImageHeight",
        "-ColorSpace",
        "-ColorMode",
        "-Title",
        "-Description",
        "-Keywords",
        "-Subject",
        "-Artist",
        "-Copyright",
        "-MIMEtype",
    ])
    .arg(input_path);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let out = cmd.output().await.ok()?;
    if !out.status.success() {
        return None;
    }
    let val: Value = serde_json::from_slice(&out.stdout).ok()?;
    val.as_array().and_then(|arr| arr.first().cloned())
}

/// Embeds Title, Description, and Keywords directly back into the asset file via ExifTool.
pub async fn embed_metadata(
    manager: &SidecarManager,
    input_path: &Path,
    title: &str,
    description: &str,
    keywords: &[String],
) -> Result<()> {
    let (bin, _) = manager.exiftool_bin();
    let path = bin.ok_or_else(|| anyhow!("ExifTool not available for embedding metadata"))?;

    let mut cmd = Command::new(path);
    cmd.arg("-overwrite_original")
        .arg("-charset")
        .arg("utf8")
        .arg(format!("-Title={}", title))
        .arg(format!("-XMP:Title={}", title))
        .arg(format!("-IPTC:ObjectName={}", title.chars().take(64).collect::<String>()))
        .arg(format!("-Description={}", description))
        .arg(format!("-XMP:Description={}", description))
        .arg(format!("-IPTC:Caption-Abstract={}", description))
        .arg("-Keywords=")
        .arg("-IPTC:Keywords=")
        .arg("-XMP:Subject=");

    for kw in keywords {
        let clean = kw.trim();
        if !clean.is_empty() {
            cmd.arg(format!("-Keywords+={}", clean))
                .arg(format!("-IPTC:Keywords+={}", clean))
                .arg(format!("-XMP:Subject+={}", clean));
        }
    }
    cmd.arg(input_path);

    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let out = cmd.output().await?;
    if !out.status.success() {
        return Err(anyhow!(
            "ExifTool embed failed: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}
