import { DEFAULT_APP_SETTINGS } from "@/constants/marketplaces";
import { maskApiKeyClient } from "@/lib/utils";
import type {
  AllSidecarsStatus,
  ApiKeyRecord,
  AppSettings,
  ExportCsvRequest,
  ExportResult,
  GeneratedItem,
  HistoryJob,
} from "@/types";

const LS_SETTINGS = "genmeta_settings_v1";
const LS_KEYS = "genmeta_api_keys_v1";
const LS_HISTORY = "genmeta_history_v1";
const LS_ITEMS = "genmeta_items_v1";

export const browserStorage = {
  getSettings(): AppSettings {
    try {
      const raw = localStorage.getItem(LS_SETTINGS);
      if (!raw) return DEFAULT_APP_SETTINGS;
      return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  },
  saveSettings(s: AppSettings): void {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(s));
  },
  listKeys(provider?: string): ApiKeyRecord[] {
    try {
      const all: ApiKeyRecord[] = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
      return provider ? all.filter((k) => k.provider === provider) : all;
    } catch {
      return [];
    }
  },
  addKey(provider: string, label: string, keyValue: string): ApiKeyRecord {
    const all: (ApiKeyRecord & { _raw?: string })[] = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
    const rec = {
      id: crypto.randomUUID(),
      provider: provider as ApiKeyRecord["provider"],
      label: label.trim(),
      maskedKey: maskApiKeyClient(keyValue),
      isActive: true,
      usageCount: 0,
      createdAt: new Date().toISOString(),
      _raw: keyValue.trim(),
    };
    all.push(rec);
    localStorage.setItem(LS_KEYS, JSON.stringify(all));
    const { _raw, ...safe } = rec;
    return safe;
  },
  revealKey(id: string): string {
    const all: (ApiKeyRecord & { _raw?: string })[] = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
    return all.find((k) => k.id === id)?._raw || "";
  },
  updateKey(id: string, label: string, keyValue: string | null, isActive: boolean): void {
    const all: (ApiKeyRecord & { _raw?: string })[] = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
    const idx = all.findIndex((k) => k.id === id);
    if (idx >= 0) {
      all[idx].label = label;
      all[idx].isActive = isActive;
      if (keyValue && keyValue.trim()) {
        all[idx]._raw = keyValue.trim();
        all[idx].maskedKey = maskApiKeyClient(keyValue);
      }
      localStorage.setItem(LS_KEYS, JSON.stringify(all));
    }
  },
  deleteKey(id: string): void {
    const all: ApiKeyRecord[] = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
    localStorage.setItem(LS_KEYS, JSON.stringify(all.filter((k) => k.id !== id)));
  },
  getHistory(): HistoryJob[] {
    try {
      return JSON.parse(localStorage.getItem(LS_HISTORY) || "[]");
    } catch {
      return [];
    }
  },
  saveHistory(jobs: HistoryJob[]): void {
    localStorage.setItem(LS_HISTORY, JSON.stringify(jobs));
  },
  getItems(jobId: string): GeneratedItem[] {
    try {
      const map: Record<string, GeneratedItem[]> = JSON.parse(localStorage.getItem(LS_ITEMS) || "{}");
      return map[jobId] || [];
    } catch {
      return [];
    }
  },
  saveItem(item: GeneratedItem): void {
    const map: Record<string, GeneratedItem[]> = JSON.parse(localStorage.getItem(LS_ITEMS) || "{}");
    const arr = map[item.jobId] || [];
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) arr[idx] = item;
    else arr.push(item);
    map[item.jobId] = arr;
    localStorage.setItem(LS_ITEMS, JSON.stringify(map));
  },
  deleteJob(jobId: string): void {
    const jobs = browserStorage.getHistory().filter((j) => j.id !== jobId);
    browserStorage.saveHistory(jobs);
    const map: Record<string, GeneratedItem[]> = JSON.parse(localStorage.getItem(LS_ITEMS) || "{}");
    delete map[jobId];
    localStorage.setItem(LS_ITEMS, JSON.stringify(map));
  },
  clearHistory(): void {
    localStorage.removeItem(LS_HISTORY);
    localStorage.removeItem(LS_ITEMS);
  },
  mockSidecars(): AllSidecarsStatus {
    return {
      ghostscript: {
        name: "Ghostscript",
        bundled: false,
        available: false,
        source: "missing",
        message: "Running in browser preview mode — launch the Tauri desktop app for native bundled Ghostscript.",
      },
      exiftool: {
        name: "ExifTool",
        bundled: false,
        available: false,
        source: "missing",
        message: "Running in browser preview mode — launch the Tauri desktop app for native bundled ExifTool.",
      },
      ffmpeg: {
        name: "FFmpeg",
        bundled: false,
        available: false,
        source: "missing",
        message: "Running in browser preview mode — launch the Tauri desktop app for native bundled FFmpeg.",
      },
      ffprobe: {
        name: "FFprobe",
        bundled: false,
        available: false,
        source: "missing",
        message: "Running in browser preview mode — launch the Tauri desktop app for native bundled FFprobe.",
      },
      resourceDir: "src-tauri/resources/bin/",
    };
  },
  exportPreview(req: ExportCsvRequest, settings: AppSettings): ExportResult {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outDir = `${req.sourceFolder || "Exports"}/GenMeta_Result_${stamp}/csv`;
    const files = req.marketplaceIds
      .map((id) => settings.csvExport.marketplaces.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((mp) => ({
        marketplaceId: mp.id,
        marketplaceName: mp.name,
        fileName: mp.fileName,
        fullPath: `${outDir}/${mp.fileName}`,
        rowCount: req.items.length,
      }));
    return { outputDir: outDir, files, totalCsvs: files.length };
  },
};
