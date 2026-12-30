use crate::models::{AllSidecarsStatus, SidecarToolStatus};
use crate::sidecars::{exiftool, ffmpeg, ghostscript};
use anyhow::Result;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

pub struct SidecarManager {
    resource_dir: PathBuf,
    extracted_dir: PathBuf,
}

impl SidecarManager {
    pub fn new(resource_dir: PathBuf, app_data_dir: PathBuf) -> Self {
        let extracted_dir = app_data_dir.join("sidecars");
        Self {
            resource_dir,
            extracted_dir,
        }
    }

    pub fn bin_root(&self) -> PathBuf {
        self.resource_dir.join("resources").join("bin")
    }

    /// Runs on app startup and on "Repair / Re-extract Bundled Tools".
    /// Automatically unpacks any zip/tar.gz archives inside resources/bin/<tool>/
    /// into app_local_data_dir/sidecars/<tool>/ and sets executable permissions on Unix.
    pub fn initialize_and_extract(&self, force: bool) -> Result<()> {
        let tools = ["ghostscript", "exiftool", "ffmpeg"];
        std::fs::create_dir_all(&self.extracted_dir)?;

        for tool in tools {
            let src_dir = self.bin_root().join(tool);
            let dst_dir = self.extracted_dir.join(tool);
            if force && dst_dir.exists() {
                let _ = std::fs::remove_dir_all(&dst_dir);
            }
            std::fs::create_dir_all(&dst_dir)?;

            if !src_dir.exists() {
                continue;
            }

            // Look for archive bundles first (e.g., ghostscript-win64.zip, exiftool.tar.gz)
            for entry in std::fs::read_dir(&src_dir)?.filter_map(|e| e.ok()) {
                let p = entry.path();
                let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("").to_lowercase();
                let marker = dst_dir.join(format!(".extracted_{}", name));
                if !force && marker.exists() {
                    continue;
                }
                if name.ends_with(".zip") {
                    if Self::extract_zip(&p, &dst_dir).is_ok() {
                        let _ = std::fs::write(&marker, b"ok");
                    }
                } else if name.ends_with(".tar.gz") || name.ends_with(".tgz") {
                    if Self::extract_tar_gz(&p, &dst_dir).is_ok() {
                        let _ = std::fs::write(&marker, b"ok");
                    }
                }
            }

            // Ensure Unix executable permissions on staged/extracted binaries
            #[cfg(unix)]
            {
                Self::ensure_posix_exec(&src_dir);
                Self::ensure_posix_exec(&dst_dir);
            }
        }
        Ok(())
    }

    fn extract_zip(zip_path: &Path, dst: &Path) -> Result<()> {
        let file = std::fs::File::open(zip_path)?;
        let mut archive = zip::ZipArchive::new(file)?;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i)?;
            let out_path = match entry.enclosed_name() {
                Some(p) => dst.join(p),
                None => continue,
            };
            if entry.is_dir() {
                std::fs::create_dir_all(&out_path)?;
            } else {
                if let Some(parent) = out_path.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                let mut out_file = std::fs::File::create(&out_path)?;
                std::io::copy(&mut entry, &mut out_file)?;
            }
        }
        Ok(())
    }

    fn extract_tar_gz(tar_path: &Path, dst: &Path) -> Result<()> {
        let file = std::fs::File::open(tar_path)?;
        let gz = flate2::read::GzDecoder::new(file);
        let mut archive = tar::Archive::new(gz);
        archive.unpack(dst)?;
        Ok(())
    }

    #[cfg(unix)]
    fn ensure_posix_exec(dir: &Path) {
        use std::os::unix::fs::PermissionsExt;
        if !dir.exists() {
            return;
        }
        let targets = ["gs", "exiftool", "ffmpeg", "ffprobe"];
        for entry in WalkDir::new(dir).max_depth(4).into_iter().filter_map(|e| e.ok()) {
            let p = entry.path();
            if p.is_file() {
                let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if targets.contains(&name) {
                    if let Ok(meta) = std::fs::metadata(p) {
                        let mut perms = meta.permissions();
                        perms.set_mode(0o755);
                        let _ = std::fs::set_permissions(p, perms);
                    }
                }
            }
        }
    }

    /// Search order:
    /// 1. User custom override path (if valid)
    /// 2. Bundled resource dir (resources/bin/<tool>/)
    /// 3. Auto-extracted app data dir (sidecars/<tool>/)
    /// 4. Host system PATH (last resort fallback)
    pub fn resolve_binary(
        &self,
        tool_folder: &str,
        candidate_names: &[&str],
        custom_override: Option<&str>,
    ) -> (Option<PathBuf>, String) {
        if let Some(custom) = custom_override {
            let cp = PathBuf::from(custom.trim());
            if !custom.trim().is_empty() && cp.is_file() {
                return (Some(cp), "custom".into());
            }
        }

        // 2. Bundled resource dir
        let bundled_dir = self.bin_root().join(tool_folder);
        if let Some(found) = Self::find_in_tree(&bundled_dir, candidate_names) {
            return (Some(found), "bundled".into());
        }

        // 3. Auto-extracted dir
        let ext_dir = self.extracted_dir.join(tool_folder);
        if let Some(found) = Self::find_in_tree(&ext_dir, candidate_names) {
            return (Some(found), "extracted".into());
        }

        // 4. Fallback: host PATH
        for name in candidate_names {
            if let Some(found) = Self::find_in_path(name) {
                return (Some(found), "system_path".into());
            }
        }

        (None, "missing".into())
    }

    fn find_in_tree(dir: &Path, names: &[&str]) -> Option<PathBuf> {
        if !dir.exists() {
            return None;
        }
        for entry in WalkDir::new(dir).max_depth(4).into_iter().filter_map(|e| e.ok()) {
            let p = entry.path();
            if p.is_file() {
                let fname = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if names.iter().any(|cand| fname.eq_ignore_ascii_case(cand)) {
                    return Some(p.to_path_buf());
                }
            }
        }
        None
    }

    fn find_in_path(name: &str) -> Option<PathBuf> {
        let path_var = std::env::var_os("PATH")?;
        for dir in std::env::split_paths(&path_var) {
            let full = dir.join(name);
            if full.is_file() {
                return Some(full);
            }
            #[cfg(windows)]
            {
                if !name.to_lowercase().ends_with(".exe") {
                    let exe = dir.join(format!("{}.exe", name));
                    if exe.is_file() {
                        return Some(exe);
                    }
                }
            }
        }
        None
    }

    pub fn ghostscript_bin(&self, custom_override: Option<&str>) -> (Option<PathBuf>, String) {
        #[cfg(windows)]
        let names = ["gswin64c.exe", "gswin32c.exe", "gs.exe"];
        #[cfg(not(windows))]
        let names = ["gs"];
        self.resolve_binary("ghostscript", &names, custom_override)
    }

    pub fn exiftool_bin(&self) -> (Option<PathBuf>, String) {
        #[cfg(windows)]
        let names = ["exiftool.exe", "exiftool(-k).exe"];
        #[cfg(not(windows))]
        let names = ["exiftool"];
        self.resolve_binary("exiftool", &names, None)
    }

    pub fn ffmpeg_bin(&self) -> (Option<PathBuf>, String) {
        #[cfg(windows)]
        let names = ["ffmpeg.exe"];
        #[cfg(not(windows))]
        let names = ["ffmpeg"];
        self.resolve_binary("ffmpeg", &names, None)
    }

    pub fn ffprobe_bin(&self) -> (Option<PathBuf>, String) {
        #[cfg(windows)]
        let names = ["ffprobe.exe"];
        #[cfg(not(windows))]
        let names = ["ffprobe"];
        self.resolve_binary("ffmpeg", &names, None)
    }

    pub async fn status_all(&self, gs_custom: Option<&str>) -> AllSidecarsStatus {
        let gs = self.test_ghostscript(gs_custom).await;
        let et = self.test_exiftool().await;
        let ff = self.test_ffmpeg().await;
        let fp = self.test_ffprobe().await;
        AllSidecarsStatus {
            ghostscript: gs,
            exiftool: et,
            ffmpeg: ff,
            ffprobe: fp,
            resource_dir: self.bin_root().to_string_lossy().to_string(),
        }
    }

    pub async fn test_ghostscript(&self, gs_custom: Option<&str>) -> SidecarToolStatus {
        ghostscript::probe(self, gs_custom).await
    }

    pub async fn test_exiftool(&self) -> SidecarToolStatus {
        exiftool::probe(self).await
    }

    pub async fn test_ffmpeg(&self) -> SidecarToolStatus {
        ffmpeg::probe_ffmpeg(self).await
    }

    pub async fn test_ffprobe(&self) -> SidecarToolStatus {
        ffmpeg::probe_ffprobe(self).await
    }
}
