use crate::models::{CsvExportSettings, ExportCsvRequest, ExportResult, ExportedCsvFile, GeneratedItem, MarketplaceConfig};
use anyhow::{anyhow, Result};
use chrono::Utc;
use std::path::{Path, PathBuf};

/// RFC 4180 CSV field escaping with delimiter awareness.
pub fn escape_csv_field(value: &str, delimiter: &str) -> String {
    let needs_quotes = value.contains(delimiter)
        || value.contains('"')
        || value.contains('\n')
        || value.contains('\r');
    if needs_quotes {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

pub fn format_filename_with_ext(file_name: &str, mode: &str, custom_ext: &str) -> String {
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(file_name);

    match mode {
        "eps" => format!("{}.eps", stem),
        "jpg_png" => {
            let lower = file_name.to_lowercase();
            if lower.ends_with(".png") {
                format!("{}.png", stem)
            } else {
                format!("{}.jpg", stem)
            }
        }
        "custom" => {
            let ext = custom_ext.trim().trim_start_matches('.');
            if ext.is_empty() {
                file_name.to_string()
            } else {
                format!("{}.{}", stem, ext)
            }
        }
        _ => file_name.to_string(),
    }
}

fn sanitize_single_line(s: &str) -> String {
    s.replace(['\r', '\n'], " ").trim().to_string()
}

fn build_row_for_column(
    col: &str,
    mp: &MarketplaceConfig,
    item: &GeneratedItem,
    final_filename: &str,
    max_keywords: usize,
) -> String {
    let kw_joined = item
        .keywords
        .iter()
        .take(max_keywords)
        .cloned()
        .collect::<Vec<_>>()
        .join(", ");
    let editorial = item.is_editorial || mp.editorial_default;
    let ext_only = Path::new(final_filename)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_else(|| item.extension.clone());

    match col.to_lowercase().as_str() {
        "filename" | "file name" | "originalfilename" | "oldfilename" | "123rf_filename" => {
            final_filename.to_string()
        }
        "title" | "image name" => sanitize_single_line(&item.title),
        "description" | "prompt" => sanitize_single_line(&item.description),
        "keywords" => kw_joined,
        "category" => {
            if mp.id == "adobestock" {
                item.adobe_category_id.to_string()
            } else {
                item.adobe_category_name.clone()
            }
        }
        "categories" => item.shutterstock_categories.join(","),
        "category 1" => item.shutterstock_categories.first().cloned().unwrap_or_else(|| item.adobe_category_name.clone()),
        "category 2" => item.shutterstock_categories.get(1).cloned().unwrap_or_default(),
        "category 3" => String::new(),
        "editorial" => {
            if editorial { "yes".into() } else { "no".into() }
        }
        "mature content" => {
            if item.is_mature { "yes".into() } else { "no".into() }
        }
        "illustration" => {
            if item.is_illustration { "yes".into() } else { "no".into() }
        }
        "releases" | "mr doc ids" | "pr docs" | "brief code" | "city" => String::new(),
        "country" => mp.default_country.clone(),
        "copyright" => mp.copyright_holder.clone(),
        "price" | "sr-price" => mp.default_price.clone(),
        "free" | "w-el" | "p-el" | "sr-el" => "0".into(),
        "license" => "free".into(),
        "model" => "AI Generated".into(),
        "date created" => item.created_at.chars().take(10).collect(),
        "extension" => ext_only,
        _ => String::new(),
    }
}

pub fn render_marketplace_csv(
    mp: &MarketplaceConfig,
    items: &[GeneratedItem],
    ext_mode: &str,
    custom_ext: &str,
    global_bom: bool,
) -> String {
    let delimiter = if mp.delimiter == ";" { ";" } else { "," };
    let max_kw = match mp.id.as_str() {
        "adobestock" => 49,
        "shutterstock" => 50,
        "dreamstime" => 50,
        "123rf" => 50,
        "vecteezy" => 50,
        _ => 50,
    };

    let cols = &mp.custom_columns;
    let mut out = String::new();
    if global_bom || mp.include_bom {
        out.push('\u{FEFF}');
    }

    // Header row
    let header_line = cols
        .iter()
        .map(|c| escape_csv_field(c, delimiter))
        .collect::<Vec<_>>()
        .join(delimiter);
    out.push_str(&header_line);
    out.push_str("\r\n");

    // Data rows (only successful items unless none succeeded)
    for item in items {
        let final_filename = format_filename_with_ext(&item.file_name, ext_mode, custom_ext);
        let row_line = cols
            .iter()
            .map(|c| {
                let val = build_row_for_column(c, mp, item, &final_filename, max_kw);
                escape_csv_field(&val, delimiter)
            })
            .collect::<Vec<_>>()
            .join(delimiter);
        out.push_str(&row_line);
        out.push_str("\r\n");
    }

    out
}

/// Builds output path: <SourceFolder>/GenMeta_Result_<YYYY-MM-DDTHH-mm-ss-SSSZ>/csv/
pub fn build_output_dir(source_folder: &str, destination_override: Option<&str>) -> PathBuf {
    let now = Utc::now();
    let stamp = now.format("%Y-%m-%dT%H-%M-%S-%3fZ").to_string();
    let base = match destination_override {
        Some(d) if !d.trim().is_empty() => PathBuf::from(d.trim()),
        _ if !source_folder.trim().is_empty() => PathBuf::from(source_folder.trim()),
        _ => std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")),
    };
    base.join(format!("GenMeta_Result_{}", stamp)).join("csv")
}

pub fn export_csvs(req: &ExportCsvRequest, settings: &CsvExportSettings) -> Result<ExportResult> {
    if req.marketplace_ids.is_empty() {
        return Err(anyhow!("No marketplaces selected for CSV export."));
    }
    if req.items.is_empty() {
        return Err(anyhow!("No metadata items available to export."));
    }

    let output_dir = build_output_dir(&req.source_folder, req.destination_override.as_deref());
    std::fs::create_dir_all(&output_dir)?;

    let mut exported = Vec::new();
    for mp_id in &req.marketplace_ids {
        let Some(mp) = settings.marketplaces.iter().find(|m| &m.id == mp_id) else {
            continue;
        };
        let content = render_marketplace_csv(
            mp,
            &req.items,
            &req.extension_mode,
            &req.custom_extension,
            req.utf8_bom || settings.utf8_bom,
        );
        let full_path = output_dir.join(&mp.file_name);
        std::fs::write(&full_path, content.as_bytes())?;
        exported.push(ExportedCsvFile {
            marketplace_id: mp.id.clone(),
            marketplace_name: mp.name.clone(),
            file_name: mp.file_name.clone(),
            full_path: full_path.to_string_lossy().to_string(),
            row_count: req.items.len(),
        });
    }

    Ok(ExportResult {
        output_dir: output_dir.to_string_lossy().to_string(),
        total_csvs: exported.len(),
        files: exported,
    })
}
