import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { browserStorage } from "@/lib/browserFallback";
import { SUPPORTED_EXTENSIONS } from "@/constants/marketplaces";
import type {
  AllSidecarsStatus,
  ApiKeyRecord,
  AppSettings,
  ExportCsvRequest,
  ExportResult,
  GeneratedItem,
  HistoryJob,
  ProgressEvent,
  QueuedFile,
  SidecarToolStatus,
} from "@/types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function pickFilesDialog(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const res = await open({
    multiple: true,
    directory: false,
    filters: [{ name: "Supported Media", extensions: SUPPORTED_EXTENSIONS }],
  });
  if (!res) return [];
  return Array.isArray(res) ? res : [res];
}

export async function pickFolderDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const res = await open({ multiple: false, directory: true });
  return typeof res === "string" ? res : null;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export async function notifyDesktop(title: string, body: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      granted = (await requestPermission()) === "granted";
    }
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {
    // Non-fatal
  }
}

export async function listenGenerationProgress(
  handler: (event: ProgressEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<ProgressEvent>("generation:progress", (e) => handler(e.payload));
}

export const api = {
  async scanFiles(paths: string[], recursive = true): Promise<QueuedFile[]> {
    if (!isTauriRuntime()) return [];
    return invoke<QueuedFile[]>("scan_files", { paths, recursive });
  },
  async getSettings(): Promise<AppSettings> {
    if (!isTauriRuntime()) return browserStorage.getSettings();
    return invoke<AppSettings>("get_settings");
  },
  async saveSettings(settings: AppSettings): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.saveSettings(settings);
    return invoke<void>("save_settings", { settings });
  },
  async listApiKeys(provider?: string): Promise<ApiKeyRecord[]> {
    if (!isTauriRuntime()) return browserStorage.listKeys(provider);
    return invoke<ApiKeyRecord[]>("list_api_keys", { provider: provider ?? null });
  },
  async revealApiKey(id: string): Promise<string> {
    if (!isTauriRuntime()) return browserStorage.revealKey(id);
    return invoke<string>("reveal_api_key", { id });
  },
  async addApiKey(provider: string, label: string, keyValue: string): Promise<ApiKeyRecord> {
    if (!isTauriRuntime()) return browserStorage.addKey(provider, label, keyValue);
    return invoke<ApiKeyRecord>("add_api_key", { provider, label, keyValue });
  },
  async updateApiKey(
    id: string,
    label: string,
    keyValue: string | null,
    isActive: boolean
  ): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.updateKey(id, label, keyValue, isActive);
    return invoke<void>("update_api_key", { id, label, keyValue, isActive });
  },
  async deleteApiKey(id: string): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.deleteKey(id);
    return invoke<void>("delete_api_key", { id });
  },
  async testApiKey(
    provider: string,
    keyValue: string,
    model: string,
    ollamaBaseUrl: string
  ): Promise<string> {
    if (!isTauriRuntime()) {
      return "OK (Browser preview — live API probes execute in Tauri desktop app)";
    }
    return invoke<string>("test_api_key", { provider, keyValue, model, ollamaBaseUrl });
  },
  async fetchOllamaModels(baseUrl: string): Promise<string[]> {
    if (!isTauriRuntime()) return ["llava:latest", "llama3.2-vision:latest"];
    return invoke<string[]>("fetch_ollama_models", { baseUrl });
  },
  async getSidecarsStatus(): Promise<AllSidecarsStatus> {
    if (!isTauriRuntime()) return browserStorage.mockSidecars();
    return invoke<AllSidecarsStatus>("get_sidecars_status");
  },
  async testGhostscript(customPath?: string | null): Promise<SidecarToolStatus> {
    if (!isTauriRuntime()) return browserStorage.mockSidecars().ghostscript;
    return invoke<SidecarToolStatus>("test_ghostscript", { customPath: customPath ?? null });
  },
  async testExiftool(): Promise<SidecarToolStatus> {
    if (!isTauriRuntime()) return browserStorage.mockSidecars().exiftool;
    return invoke<SidecarToolStatus>("test_exiftool");
  },
  async testFfmpeg(): Promise<SidecarToolStatus> {
    if (!isTauriRuntime()) return browserStorage.mockSidecars().ffmpeg;
    return invoke<SidecarToolStatus>("test_ffmpeg");
  },
  async repairBundledTools(): Promise<AllSidecarsStatus> {
    if (!isTauriRuntime()) return browserStorage.mockSidecars();
    return invoke<AllSidecarsStatus>("repair_bundled_tools");
  },
  async startGeneration(
    files: QueuedFile[],
    folderPath: string
  ): Promise<[HistoryJob, GeneratedItem[]]> {
    if (!isTauriRuntime()) {
      throw new Error(
        "Batch AI metadata generation requires the native Tauri desktop runtime (run `npm run tauri:dev`)."
      );
    }
    return invoke<[HistoryJob, GeneratedItem[]]>("start_generation", { files, folderPath });
  },
  async cancelGeneration(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>("cancel_generation");
  },
  async updateGeneratedItem(item: GeneratedItem): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.saveItem(item);
    return invoke<void>("update_generated_item", { item });
  },
  async embedItemsExiftool(items: GeneratedItem[]): Promise<[number, number]> {
    if (!isTauriRuntime()) return [0, items.length];
    return invoke<[number, number]>("embed_items_exiftool", { items });
  },
  async exportCsvBatch(req: ExportCsvRequest): Promise<ExportResult> {
    if (!isTauriRuntime()) {
      return browserStorage.exportPreview(req, browserStorage.getSettings());
    }
    return invoke<ExportResult>("export_csv_batch", { req });
  },
  async listHistoryJobs(): Promise<HistoryJob[]> {
    if (!isTauriRuntime()) return browserStorage.getHistory();
    return invoke<HistoryJob[]>("list_history_jobs");
  },
  async getJobItems(jobId: string): Promise<GeneratedItem[]> {
    if (!isTauriRuntime()) return browserStorage.getItems(jobId);
    return invoke<GeneratedItem[]>("get_job_items", { jobId });
  },
  async deleteHistoryJob(jobId: string): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.deleteJob(jobId);
    return invoke<void>("delete_history_job", { jobId });
  },
  async clearHistory(): Promise<void> {
    if (!isTauriRuntime()) return browserStorage.clearHistory();
    return invoke<void>("clear_history");
  },
  async openFolderInExplorer(path: string): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>("open_folder_in_explorer", { path });
  },
};
