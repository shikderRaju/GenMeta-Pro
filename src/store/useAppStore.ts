import { create } from "zustand";
import { DEFAULT_APP_SETTINGS } from "@/constants/marketplaces";
import { api, listenGenerationProgress, notifyDesktop } from "@/lib/tauri";
import type {
  AllSidecarsStatus,
  ApiKeyRecord,
  AppSettings,
  ExportResult,
  GeneratedItem,
  HistoryJob,
  ProgressEvent,
  QueuedFile,
  SettingsTabId,
  ToastMessage,
} from "@/types";

export type ActiveModal =
  | null
  | "settings"
  | "history"
  | "export_csv"
  | "export_complete"
  | "results_editor"
  | "help"
  | "account"
  | "notice"
  | "upgrade"
  | "refer";

interface AppStore {
  initialized: boolean;
  settings: AppSettings;
  apiKeys: ApiKeyRecord[];
  sidecars: AllSidecarsStatus | null;
  history: HistoryJob[];

  // Queue & Active Batch
  queuedFiles: QueuedFile[];
  selectedFolderPath: string;
  activeJobId: string;
  generatedItems: GeneratedItem[];
  isGenerating: boolean;
  progress: ProgressEvent | null;

  // UI & Modals
  activeModal: ActiveModal;
  settingsTab: SettingsTabId;
  lastExportResult: ExportResult | null;
  toasts: ToastMessage[];

  // Actions
  init: () => Promise<void>;
  pushToast: (title: string, description?: string, variant?: ToastMessage["variant"]) => void;
  dismissToast: (id: string) => void;
  openModal: (modal: ActiveModal, tab?: SettingsTabId) => void;
  closeModal: () => void;
  setSettingsTab: (tab: SettingsTabId) => void;

  // File management
  setQueuedFiles: (files: QueuedFile[], folderPath?: string) => void;
  addScannedPaths: (paths: string[]) => Promise<void>;
  clearQueue: () => void;

  // Settings & theme
  saveSettings: (next: AppSettings, quiet?: boolean) => Promise<void>;
  updateMetadataQuick: (patch: Partial<AppSettings["metadata"]>) => Promise<void>;
  toggleDarkMode: (enabled: boolean) => Promise<void>;

  // API keys
  refreshApiKeys: (provider?: string) => Promise<void>;

  // Sidecars
  refreshSidecars: () => Promise<void>;
  repairSidecars: () => Promise<void>;

  // Generation
  startGeneration: () => Promise<void>;
  cancelGeneration: () => Promise<void>;
  updateItemInline: (item: GeneratedItem) => Promise<void>;

  // History
  refreshHistory: () => Promise<void>;
  loadHistoryJob: (job: HistoryJob) => Promise<void>;
  deleteHistoryJob: (jobId: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;

  // Export
  setLastExportResult: (res: ExportResult | null) => void;
}

function applyThemeClass(dark: boolean) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", dark);
}

let unlistenProgress: (() => void) | null = null;

export const useAppStore = create<AppStore>((set, get) => ({
  initialized: false,
  settings: DEFAULT_APP_SETTINGS,
  apiKeys: [],
  sidecars: null,
  history: [],
  queuedFiles: [],
  selectedFolderPath: "",
  activeJobId: "",
  generatedItems: [],
  isGenerating: false,
  progress: null,
  activeModal: null,
  settingsTab: "metadata",
  lastExportResult: null,
  toasts: [],

  async init() {
    if (get().initialized) return;
    try {
      const [settings, apiKeys, history, sidecars] = await Promise.all([
        api.getSettings(),
        api.listApiKeys(),
        api.listHistoryJobs(),
        api.getSidecarsStatus(),
      ]);
      // Merge marketplace defaults safely if schema expanded
      const mergedMarketplaces =
        settings.csvExport?.marketplaces?.length === 9
          ? settings.csvExport.marketplaces
          : DEFAULT_APP_SETTINGS.csvExport.marketplaces;

      const hydrated: AppSettings = {
        ...DEFAULT_APP_SETTINGS,
        ...settings,
        metadata: { ...DEFAULT_APP_SETTINGS.metadata, ...settings.metadata },
        customPrompts: { ...DEFAULT_APP_SETTINGS.customPrompts, ...settings.customPrompts },
        api: {
          ...DEFAULT_APP_SETTINGS.api,
          ...settings.api,
          models: { ...DEFAULT_APP_SETTINGS.api.models, ...settings.api?.models },
        },
        vectorOutput: { ...DEFAULT_APP_SETTINGS.vectorOutput, ...settings.vectorOutput },
        csvExport: {
          ...DEFAULT_APP_SETTINGS.csvExport,
          ...settings.csvExport,
          marketplaces: mergedMarketplaces,
        },
        preferences: { ...DEFAULT_APP_SETTINGS.preferences, ...settings.preferences },
        license: { ...DEFAULT_APP_SETTINGS.license, ...settings.license },
      };

      applyThemeClass(hydrated.preferences.darkMode);
      set({ settings: hydrated, apiKeys, history, sidecars, initialized: true });

      if (unlistenProgress) unlistenProgress();
      unlistenProgress = await listenGenerationProgress((ev) => {
        set((state) => {
          const updatedQueue = state.queuedFiles.map((qf) => {
            if (qf.fileName === ev.currentFile) {
              if (ev.item) {
                return {
                  ...qf,
                  status: ev.item.status === "success" ? ("success" as const) : ("error" as const),
                  error: ev.item.error,
                };
              }
              return { ...qf, status: "processing" as const };
            }
            return qf;
          });
          const nextItems = ev.item
            ? [...state.generatedItems.filter((x) => x.id !== ev.item!.id), ev.item]
            : state.generatedItems;
          return {
            progress: ev,
            queuedFiles: updatedQueue,
            generatedItems: nextItems,
          };
        });
      });
    } catch (err) {
      applyThemeClass(true);
      set({ initialized: true });
      get().pushToast("Initialization warning", String(err), "warning");
    }
  },

  pushToast(title, description, variant = "info") {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, title, description, variant }] }));
    setTimeout(() => get().dismissToast(id), 4500);
  },

  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  openModal(modal, tab) {
    set((s) => ({
      activeModal: modal,
      settingsTab: tab ?? s.settingsTab,
    }));
  },

  closeModal() {
    set({ activeModal: null });
  },

  setSettingsTab(tab) {
    set({ settingsTab: tab });
  },

  setQueuedFiles(files, folderPath) {
    const inferredFolder =
      folderPath ||
      (files.length > 0 ? files[0].parentDir : "");
    set({
      queuedFiles: files,
      selectedFolderPath: inferredFolder,
      generatedItems: [],
      progress: null,
      activeJobId: "",
    });
  },

  async addScannedPaths(paths) {
    if (!paths.length) return;
    const scanned = await api.scanFiles(paths, true);
    if (scanned.length === 0) {
      get().pushToast("No supported files found", "Check the supported formats list below.", "warning");
      return;
    }
    const existing = get().queuedFiles;
    const map = new Map(existing.map((f) => [f.path, f]));
    for (const f of scanned) {
      if (!map.has(f.path)) map.set(f.path, f);
    }
    const combined = Array.from(map.values());
    const nonAsciiCount = scanned.filter((f) => f.hasNonAscii).length;
    set({
      queuedFiles: combined,
      selectedFolderPath: paths.length === 1 && !paths[0].includes(".") ? paths[0] : scanned[0].parentDir,
    });
    if (nonAsciiCount > 0) {
      get().pushToast(
        `Non-ASCII filename warning (${nonAsciiCount})`,
        "Rename non-ASCII characters to avoid processing issues.",
        "warning"
      );
    } else {
      get().pushToast("Files queued", `${combined.length} supported file(s) ready.`, "success");
    }
  },

  clearQueue() {
    set({ queuedFiles: [], selectedFolderPath: "", generatedItems: [], progress: null, activeJobId: "" });
  },

  async saveSettings(next, quiet = false) {
    await api.saveSettings(next);
    applyThemeClass(next.preferences.darkMode);
    set({ settings: next });
    if (!quiet) {
      get().pushToast("Settings saved", "All preferences persisted to local SQLite.", "success");
    }
  },

  async updateMetadataQuick(patch) {
    const cur = get().settings;
    const next: AppSettings = {
      ...cur,
      metadata: { ...cur.metadata, ...patch },
    };
    set({ settings: next });
    await api.saveSettings(next);
  },

  async toggleDarkMode(enabled) {
    const cur = get().settings;
    const next: AppSettings = {
      ...cur,
      preferences: { ...cur.preferences, darkMode: enabled },
    };
    applyThemeClass(enabled);
    set({ settings: next });
    await api.saveSettings(next);
  },

  async refreshApiKeys() {
    const keys = await api.listApiKeys();
    set({ apiKeys: keys });
  },

  async refreshSidecars() {
    const status = await api.getSidecarsStatus();
    set({ sidecars: status });
  },

  async repairSidecars() {
    const status = await api.repairBundledTools();
    set({ sidecars: status });
    const okCount = [status.ghostscript, status.exiftool, status.ffmpeg, status.ffprobe].filter(
      (s) => s.available
    ).length;
    get().pushToast("Bundled tools verified", `${okCount}/4 sidecar binaries operational.`, okCount > 0 ? "success" : "warning");
  },

  async startGeneration() {
    const { queuedFiles, selectedFolderPath, settings } = get();
    if (queuedFiles.length === 0) {
      get().pushToast("No files selected", "Select files or a folder first.", "warning");
      return;
    }
    set({
      isGenerating: true,
      generatedItems: [],
      progress: {
        jobId: "",
        total: queuedFiles.length,
        completed: 0,
        success: 0,
        failed: 0,
        currentFile: queuedFiles[0].fileName,
        phase: "scanning",
      },
    });
    try {
      const [job, items] = await api.startGeneration(queuedFiles, selectedFolderPath);
      set({
        isGenerating: false,
        activeJobId: job.id,
        generatedItems: items,
      });
      await Promise.all([get().refreshHistory(), get().refreshApiKeys()]);
      const summary = `${job.successCount} succeeded, ${job.errorCount} failed.`;
      get().pushToast("Generation complete", summary, job.errorCount > 0 ? "warning" : "success");
      if (settings.preferences.completionNotifications) {
        await notifyDesktop("GenMeta Pro — Batch Complete", `${job.totalFiles} file(s): ${summary}`);
      }
      if (items.length > 0) {
        set({ activeModal: "export_csv" });
      }
    } catch (err) {
      set({ isGenerating: false });
      get().pushToast("Generation stopped", String(err), "error");
    }
  },

  async cancelGeneration() {
    await api.cancelGeneration();
    set({ isGenerating: false });
    get().pushToast("Generation cancelled", "Active workers stopped cleanly.", "warning");
  },

  async updateItemInline(item) {
    await api.updateGeneratedItem(item);
    set((s) => ({
      generatedItems: s.generatedItems.map((x) => (x.id === item.id ? item : x)),
    }));
  },

  async refreshHistory() {
    const history = await api.listHistoryJobs();
    set({ history });
  },

  async loadHistoryJob(job) {
    const items = await api.getJobItems(job.id);
    set({
      activeJobId: job.id,
      selectedFolderPath: job.folderPath,
      generatedItems: items,
      activeModal: "results_editor",
    });
  },

  async deleteHistoryJob(jobId) {
    await api.deleteHistoryJob(jobId);
    await get().refreshHistory();
    get().pushToast("Deleted", "History entry removed.", "info");
  },

  async clearAllHistory() {
    await api.clearHistory();
    set({ history: [] });
    get().pushToast("History cleared", "All past jobs removed from SQLite.", "info");
  },

  setLastExportResult(res) {
    set({ lastExportResult: res });
  },
}));
