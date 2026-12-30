use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MediaKind {
    Image,
    Vector,
    Document,
    Video,
    Audio,
    Unsupported,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedFile {
    pub id: String,
    pub path: String,
    pub file_name: String,
    pub parent_dir: String,
    pub extension: String,
    pub media_kind: MediaKind,
    pub size_bytes: u64,
    pub has_non_ascii: bool,
    pub status: String, // "queued" | "processing" | "success" | "error" | "cancelled"
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataSettings {
    pub title_length_mode: String, // "fixed" | "auto"
    pub title_length: u32,
    pub description_length: u32,
    pub keyword_count: u32,
    pub keyword_format: String, // "single" | "double" | "mixed" | "auto"
    pub end_title_with_period: bool,
    pub end_description_with_period: bool,
    pub shutterstock_categories: bool,
    pub adobe_stock_categories: bool,
    pub included_keywords: Vec<KeywordRule>,
    pub excluded_keywords: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeywordRule {
    pub keyword: String,
    pub scope: String, // "keywords_only" | "file_types"
}

impl Default for MetadataSettings {
    fn default() -> Self {
        Self {
            title_length_mode: "auto".into(),
            title_length: 98,
            description_length: 120,
            keyword_count: 48,
            keyword_format: "auto".into(),
            end_title_with_period: false,
            end_description_with_period: true,
            shutterstock_categories: true,
            adobe_stock_categories: true,
            included_keywords: Vec::new(),
            excluded_keywords: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CustomPrompts {
    pub jpg: String,
    pub png: String,
    pub vector: String,
    pub video: String,
    pub psd_tiff: String,
    pub audio: String,
    pub pdf_ai: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiConfig {
    pub active_provider: String, // "gemini" | "openai" | "anthropic" | "groq" | "openrouter" | "deepseek" | "ollama"
    pub gemini_version: String,  // "v2" | "v3"
    pub models: HashMap<String, String>,
    pub ollama_base_url: String,
    pub openrouter_site_url: String,
    pub parallel_speed: u32, // 1 | 2
    pub request_timeout_secs: u64,
    pub max_retries_per_file: u32,
}

impl Default for ApiConfig {
    fn default() -> Self {
        let mut models = HashMap::new();
        models.insert("gemini".into(), "gemini-2.5-flash".into());
        models.insert("openai".into(), "gpt-4o-mini".into());
        models.insert("anthropic".into(), "claude-3-7-sonnet-latest".into());
        models.insert("groq".into(), "llama-3.2-11b-vision-preview".into());
        models.insert("openrouter".into(), "google/gemini-2.0-flash-001".into());
        models.insert("deepseek".into(), "deepseek-chat".into());
        models.insert("ollama".into(), "llava:latest".into());
        Self {
            active_provider: "gemini".into(),
            gemini_version: "v2".into(),
            models,
            ollama_base_url: "http://127.0.0.1:11434".into(),
            openrouter_site_url: "https://genmetapro.local".into(),
            parallel_speed: 1,
            request_timeout_secs: 90,
            max_retries_per_file: 3,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeyRecord {
    pub id: String,
    pub provider: String,
    pub label: String,
    pub key_value: Option<String>, // Only populated when explicitly revealed or on insert
    pub masked_key: String,
    pub is_active: bool,
    pub usage_count: u64,
    pub last_error: Option<String>,
    pub cooldown_until: Option<i64>, // Unix epoch seconds
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VectorOutputSettings {
    pub raster_dpi: u32,
    pub max_preview_edge: u32,
    pub convert_cmyk_to_rgb: bool,
    pub vector_extension_mode: String, // "preserve" | "force_eps" | "force_jpg" | "force_svg"
    pub embed_exiftool_metadata: bool,
    pub ghostscript_custom_path: Option<String>,
}

impl Default for VectorOutputSettings {
    fn default() -> Self {
        Self {
            raster_dpi: 300,
            max_preview_edge: 1024,
            convert_cmyk_to_rgb: true,
            vector_extension_mode: "preserve".into(),
            embed_exiftool_metadata: false,
            ghostscript_custom_path: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketplaceConfig {
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub file_name: String,
    pub enabled: bool,
    pub editorial_default: bool,
    pub include_bom: bool,
    pub delimiter: String, // "," or ";"
    pub copyright_holder: String,
    pub default_country: String,
    pub default_price: String,
    pub custom_columns: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvExportSettings {
    pub ask_destination: bool,
    pub default_extension_mode: String, // "original" | "eps" | "jpg_png" | "custom"
    pub custom_extension: String,
    pub utf8_bom: bool,
    pub marketplaces: Vec<MarketplaceConfig>,
}

impl Default for CsvExportSettings {
    fn default() -> Self {
        Self {
            ask_destination: false,
            default_extension_mode: "original".into(),
            custom_extension: ".eps".into(),
            utf8_bom: true,
            marketplaces: default_marketplaces(),
        }
    }
}

pub fn default_marketplaces() -> Vec<MarketplaceConfig> {
    vec![
        MarketplaceConfig {
            id: "general".into(),
            name: "General".into(),
            subtitle: "Depositphotos, Alamy & others".into(),
            file_name: "metadata_general.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["Filename", "Title", "Description", "Keywords", "Category", "Editorial", "Extension"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "adobestock".into(),
            name: "Adobe Stock".into(),
            subtitle: "Adobe Stock Contributor".into(),
            file_name: "metadata_adobestock.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["Filename", "Title", "Keywords", "Category", "Releases"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "shutterstock".into(),
            name: "Shutterstock".into(),
            subtitle: "Shutterstock Contributor".into(),
            file_name: "metadata_shutterstock.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["Filename", "Description", "Keywords", "Categories", "Editorial", "Mature content", "illustration"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "magnific".into(),
            name: "Magnific (Freepik)".into(),
            subtitle: "Freepik & Magnific".into(),
            file_name: "metadata_magnific.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ";".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["File name", "Title", "Keywords", "Prompt", "Model"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "istock".into(),
            name: "iStock (Getty ESP)".into(),
            subtitle: "Getty Images / iStock ESP".into(),
            file_name: "metadata_istock.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["file name", "title", "description", "keywords", "country", "date created", "brief code"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "pond5".into(),
            name: "Pond5".into(),
            subtitle: "Pond5 Contributor".into(),
            file_name: "metadata_pond5.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["OriginalFilename", "Title", "Description", "Keywords", "Copyright", "Editorial", "City", "Country", "Price"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "123rf".into(),
            name: "123RF".into(),
            subtitle: "123RF Contributor".into(),
            file_name: "metadata_123rf.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["oldfilename", "123rf_filename", "description", "keywords", "country"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "dreamstime".into(),
            name: "Dreamstime".into(),
            subtitle: "Dreamstime Contributor".into(),
            file_name: "metadata_dreamstime.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["Filename", "Image Name", "Description", "Category 1", "Category 2", "Category 3", "Keywords", "Free", "W-EL", "P-EL", "SR-EL", "SR-Price", "Editorial", "MR doc Ids", "Pr Docs"].into_iter().map(String::from).collect(),
        },
        MarketplaceConfig {
            id: "vecteezy".into(),
            name: "Vecteezy".into(),
            subtitle: "Vecteezy Contributor".into(),
            file_name: "metadata_vecteezy.csv".into(),
            enabled: true,
            editorial_default: false,
            include_bom: true,
            delimiter: ",".into(),
            copyright_holder: String::new(),
            default_country: String::new(),
            default_price: String::new(),
            custom_columns: vec!["Filename", "Title", "Description", "Keywords", "License", "Editorial"].into_iter().map(String::from).collect(),
        },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreferenceSettings {
    pub dark_mode: bool,
    pub completion_notifications: bool,
}

impl Default for PreferenceSettings {
    fn default() -> Self {
        Self {
            dark_mode: true,
            completion_notifications: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseInfo {
    pub status: String,      // "Active" | "Trial" | "Expired"
    pub plan: String,        // "Subscription" | "Lifetime" | "Free"
    pub expires_days: i32,
    pub license_key: String,
    pub email: String,
}

impl Default for LicenseInfo {
    fn default() -> Self {
        Self {
            status: "Active".into(),
            plan: "Subscription".into(),
            expires_days: 1,
            license_key: String::new(),
            email: "contributor@genmetapro.local".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub metadata: MetadataSettings,
    pub custom_prompts: CustomPrompts,
    pub api: ApiConfig,
    pub vector_output: VectorOutputSettings,
    pub csv_export: CsvExportSettings,
    pub preferences: PreferenceSettings,
    pub license: LicenseInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedItem {
    pub id: String,
    pub job_id: String,
    pub source_path: String,
    pub file_name: String,
    pub extension: String,
    pub media_kind: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub color_space: Option<String>,
    pub duration_secs: Option<f64>,
    pub fps: Option<f64>,
    pub codec: Option<String>,
    pub title: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub adobe_category_id: u32,
    pub adobe_category_name: String,
    pub shutterstock_categories: Vec<String>,
    pub is_editorial: bool,
    pub is_illustration: bool,
    pub is_mature: bool,
    pub status: String, // "success" | "error"
    pub error: Option<String>,
    pub provider_used: String,
    pub model_used: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryJob {
    pub id: String,
    pub folder_name: String,
    pub folder_path: String,
    pub total_files: u32,
    pub success_count: u32,
    pub error_count: u32,
    pub csv_output_dir: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SidecarToolStatus {
    pub name: String,
    pub bundled: bool,
    pub available: bool,
    pub source: String, // "bundled" | "extracted" | "custom" | "system_path" | "missing"
    pub path: Option<String>,
    pub version: Option<String>,
    pub latency_ms: Option<u64>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AllSidecarsStatus {
    pub ghostscript: SidecarToolStatus,
    pub exiftool: SidecarToolStatus,
    pub ffmpeg: SidecarToolStatus,
    pub ffprobe: SidecarToolStatus,
    pub resource_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportCsvRequest {
    pub job_id: String,
    pub items: Vec<GeneratedItem>,
    pub marketplace_ids: Vec<String>,
    pub extension_mode: String, // "original" | "eps" | "jpg_png" | "custom"
    pub custom_extension: String,
    pub destination_override: Option<String>,
    pub source_folder: String,
    pub utf8_bom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedCsvFile {
    pub marketplace_id: String,
    pub marketplace_name: String,
    pub file_name: String,
    pub full_path: String,
    pub row_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub output_dir: String,
    pub files: Vec<ExportedCsvFile>,
    pub total_csvs: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub job_id: String,
    pub total: usize,
    pub completed: usize,
    pub success: usize,
    pub failed: usize,
    pub current_file: String,
    pub phase: String, // "scanning" | "extracting" | "generating" | "embedding" | "done" | "cancelled"
    pub item: Option<GeneratedItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaTechnicalInfo {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub color_space: Option<String>,
    pub bounding_box: Option<String>,
    pub page_count: Option<u32>,
    pub duration_secs: Option<f64>,
    pub fps: Option<f64>,
    pub codec: Option<String>,
    pub sample_rate: Option<u32>,
    pub channels: Option<u32>,
    pub existing_exif: Option<serde_json::Value>,
    pub preview_png_base64: Option<String>,
}
