export type MediaKind = "image" | "vector" | "document" | "video" | "audio" | "unsupported";

export type KeywordFormat = "single" | "double" | "mixed" | "auto";
export type TitleLengthMode = "fixed" | "auto";
export type AiProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "openrouter"
  | "deepseek"
  | "ollama";

export type SettingsTabId =
  | "metadata"
  | "custom_prompts"
  | "api_config"
  | "vector_output"
  | "csv_export"
  | "preferences";

export interface QueuedFile {
  id: string;
  path: string;
  fileName: string;
  parentDir: string;
  extension: string;
  mediaKind: MediaKind;
  sizeBytes: number;
  hasNonAscii: boolean;
  status: "queued" | "processing" | "success" | "error" | "cancelled";
  error?: string | null;
}

export interface KeywordRule {
  keyword: string;
  scope: "keywords_only" | "file_types";
}

export interface MetadataSettings {
  titleLengthMode: TitleLengthMode;
  titleLength: number;
  descriptionLength: number;
  keywordCount: number;
  keywordFormat: KeywordFormat;
  endTitleWithPeriod: boolean;
  endDescriptionWithPeriod: boolean;
  shutterstockCategories: boolean;
  adobeStockCategories: boolean;
  includedKeywords: KeywordRule[];
  excludedKeywords: string[];
}

export interface CustomPrompts {
  jpg: string;
  png: string;
  vector: string;
  video: string;
  psdTiff: string;
  audio: string;
  pdfAi: string;
}

export interface ApiConfig {
  activeProvider: AiProviderId;
  geminiVersion: "v2" | "v3";
  models: Record<string, string>;
  ollamaBaseUrl: string;
  openrouterSiteUrl: string;
  parallelSpeed: number;
  requestTimeoutSecs: number;
  maxRetriesPerFile: number;
}

export interface ApiKeyRecord {
  id: string;
  provider: AiProviderId;
  label: string;
  keyValue?: string | null;
  maskedKey: string;
  isActive: boolean;
  usageCount: number;
  lastError?: string | null;
  cooldownUntil?: number | null;
  createdAt: string;
}

export interface VectorOutputSettings {
  rasterDpi: number;
  maxPreviewEdge: number;
  convertCmykToRgb: boolean;
  vectorExtensionMode: "preserve" | "force_eps" | "force_jpg" | "force_svg";
  embedExiftoolMetadata: boolean;
  ghostscriptCustomPath?: string | null;
}

export interface MarketplaceConfig {
  id: string;
  name: string;
  subtitle: string;
  fileName: string;
  enabled: boolean;
  editorialDefault: boolean;
  includeBom: boolean;
  delimiter: "," | ";";
  copyrightHolder: string;
  defaultCountry: string;
  defaultPrice: string;
  customColumns: string[];
}

export interface CsvExportSettings {
  askDestination: boolean;
  defaultExtensionMode: "original" | "eps" | "jpg_png" | "custom";
  customExtension: string;
  utf8Bom: boolean;
  marketplaces: MarketplaceConfig[];
}

export interface PreferenceSettings {
  darkMode: boolean;
  completionNotifications: boolean;
}

export interface LicenseInfo {
  status: "Active" | "Trial" | "Expired";
  plan: "Subscription" | "Lifetime" | "Free";
  expiresDays: number;
  licenseKey: string;
  email: string;
}

export interface AppSettings {
  metadata: MetadataSettings;
  customPrompts: CustomPrompts;
  api: ApiConfig;
  vectorOutput: VectorOutputSettings;
  csvExport: CsvExportSettings;
  preferences: PreferenceSettings;
  license: LicenseInfo;
}

export interface GeneratedItem {
  id: string;
  jobId: string;
  sourcePath: string;
  fileName: string;
  extension: string;
  mediaKind: string;
  width?: number | null;
  height?: number | null;
  colorSpace?: string | null;
  durationSecs?: number | null;
  fps?: number | null;
  codec?: string | null;
  title: string;
  description: string;
  keywords: string[];
  adobeCategoryId: number;
  adobeCategoryName: string;
  shutterstockCategories: string[];
  isEditorial: boolean;
  isIllustration: boolean;
  isMature: boolean;
  status: "success" | "error";
  error?: string | null;
  providerUsed: string;
  modelUsed: string;
  createdAt: string;
}

export interface HistoryJob {
  id: string;
  folderName: string;
  folderPath: string;
  totalFiles: number;
  successCount: number;
  errorCount: number;
  csvOutputDir?: string | null;
  createdAt: string;
}

export interface SidecarToolStatus {
  name: string;
  bundled: boolean;
  available: boolean;
  source: string;
  path?: string | null;
  version?: string | null;
  latencyMs?: number | null;
  message: string;
}

export interface AllSidecarsStatus {
  ghostscript: SidecarToolStatus;
  exiftool: SidecarToolStatus;
  ffmpeg: SidecarToolStatus;
  ffprobe: SidecarToolStatus;
  resourceDir: string;
}

export interface ExportCsvRequest {
  jobId: string;
  items: GeneratedItem[];
  marketplaceIds: string[];
  extensionMode: string;
  customExtension: string;
  destinationOverride?: string | null;
  sourceFolder: string;
  utf8Bom: boolean;
}

export interface ExportedCsvFile {
  marketplaceId: string;
  marketplaceName: string;
  fileName: string;
  fullPath: string;
  rowCount: number;
}

export interface ExportResult {
  outputDir: string;
  files: ExportedCsvFile[];
  totalCsvs: number;
}

export interface ProgressEvent {
  jobId: string;
  total: number;
  completed: number;
  success: number;
  failed: number;
  currentFile: string;
  phase: "scanning" | "extracting" | "generating" | "embedding" | "done" | "cancelled";
  item?: GeneratedItem | null;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "info" | "success" | "warning" | "error";
}
