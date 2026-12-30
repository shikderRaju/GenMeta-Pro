import { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  X,
  Check,
  SlidersHorizontal,
  Settings,
  Download,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { MarketplaceColumnModal } from "@/components/modals/MarketplaceColumnModal";
import { useAppStore } from "@/store/useAppStore";
import { api, pickFolderDialog } from "@/lib/tauri";
import {
  MARKETPLACE_ACCENT,
  MARKETPLACE_SHORT_CODE,
  TOP_3_MARKETPLACE_IDS,
} from "@/constants/marketplaces";
import { cn } from "@/lib/utils";
import type { MarketplaceConfig } from "@/types";

export function ExportCsvModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const settings = useAppStore((s) => s.settings);
  const generatedItems = useAppStore((s) => s.generatedItems);
  const activeJobId = useAppStore((s) => s.activeJobId);
  const selectedFolderPath = useAppStore((s) => s.selectedFolderPath);

  const closeModal = useAppStore((s) => s.closeModal);
  const openModal = useAppStore((s) => s.openModal);
  const saveSettings = useAppStore((s) => s.saveSettings);
  const setLastExportResult = useAppStore((s) => s.setLastExportResult);
  const pushToast = useAppStore((s) => s.pushToast);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [extMode, setExtMode] = useState(settings.csvExport.defaultExtensionMode);
  const [customExt, setCustomExt] = useState(settings.csvExport.customExtension);
  const [editingMp, setEditingMp] = useState<MarketplaceConfig | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (activeModal === "export_csv") {
      setSelectedIds(
        settings.csvExport.marketplaces.filter((m) => m.enabled).map((m) => m.id)
      );
      setExtMode(settings.csvExport.defaultExtensionMode);
      setCustomExt(settings.csvExport.customExtension);
    }
  }, [activeModal, settings.csvExport]);

  const toggleMp = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveMpConfig = async (updated: MarketplaceConfig) => {
    const nextMarketplaces = settings.csvExport.marketplaces.map((m) =>
      m.id === updated.id ? updated : m
    );
    await saveSettings(
      { ...settings, csvExport: { ...settings.csvExport, marketplaces: nextMarketplaces } },
      true
    );
  };

  const handleExport = async () => {
    if (selectedIds.length === 0) {
      pushToast("Select at least one marketplace", undefined, "warning");
      return;
    }
    const itemsToExport = generatedItems.filter((i) => i.status === "success");
    const finalItems = itemsToExport.length > 0 ? itemsToExport : generatedItems;
    if (finalItems.length === 0) {
      pushToast("No generated metadata available", "Run Generate first or open a job from History.", "warning");
      return;
    }

    let destinationOverride: string | null = null;
    if (settings.csvExport.askDestination) {
      destinationOverride = await pickFolderDialog();
      if (!destinationOverride) return;
    }

    setExporting(true);
    try {
      const res = await api.exportCsvBatch({
        jobId: activeJobId,
        items: finalItems,
        marketplaceIds: selectedIds,
        extensionMode: extMode,
        customExtension: customExt,
        destinationOverride,
        sourceFolder: selectedFolderPath,
        utf8Bom: settings.csvExport.utf8Bom,
      });
      setLastExportResult(res);
      openModal("export_complete");
    } catch (err) {
      pushToast("CSV export failed", String(err), "error");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Dialog open={activeModal === "export_csv"} onOpenChange={(o) => !o && closeModal()}>
        <DialogContent className="max-w-3xl">
          {/* Header */}
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                <FileSpreadsheet className="w-4 h-4 text-primary" />
              </div>
              <h2 className="text-base font-bold">Export CSV</h2>
              <Badge variant="default" className="font-mono">
                {generatedItems.length} files
              </Badge>
            </div>
            <Button variant="ghost" size="icon" onClick={closeModal}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="p-5 space-y-4">
            {/* Subheader */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Choose Marketplaces
                </span>
                <Badge variant="success" className="font-mono">
                  {selectedIds.length} selected
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    setSelectedIds(settings.csvExport.marketplaces.map((m) => m.id))
                  }
                >
                  Select All
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => setSelectedIds(TOP_3_MARKETPLACE_IDS)}
                >
                  Top 3
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>

            {/* 3x3 Marketplace Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {settings.csvExport.marketplaces.map((mp) => {
                const checked = selectedIds.includes(mp.id);
                const color = MARKETPLACE_ACCENT[mp.id] || "#3B82F6";
                const code = MARKETPLACE_SHORT_CODE[mp.id] || "CS";
                return (
                  <div
                    key={mp.id}
                    onClick={() => toggleMp(mp.id)}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3 transition-all flex items-start justify-between gap-2 select-none",
                      checked
                        ? "bg-primary/10 border-primary shadow-sm"
                        : "bg-card border-border hover:border-border/80"
                    )}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                        style={{ backgroundColor: color }}
                      >
                        {code}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {mp.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-mono truncate">
                          {mp.fileName}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div
                        className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                          checked
                            ? "bg-primary border-primary text-white"
                            : "border-muted-foreground/50"
                        )}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingMp(mp);
                        }}
                        className="text-muted-foreground hover:text-foreground p-0.5 rounded"
                        title={`Configure ${mp.name} columns`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* File Extension Override Row */}
            <div className="rounded-xl border border-border bg-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  File Extension in CSV
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Override the filename extension written into the Filename column
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={extMode}
                  onChange={(e) => setExtMode(e.target.value as typeof extMode)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="original">Original (preserve)</option>
                  <option value="eps">Original (.eps)</option>
                  <option value="jpg_png">Original (.jpg/.png)</option>
                  <option value="custom">Custom Extension Override</option>
                </select>
                {extMode === "custom" && (
                  <Input
                    value={customExt}
                    onChange={(e) => setCustomExt(e.target.value)}
                    placeholder=".eps"
                    className="h-8 w-20 text-xs font-mono"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-border bg-card/40 flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => openModal("settings", "csv_export")}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={closeModal}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleExport}
                disabled={exporting || selectedIds.length === 0}
                className="gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting ? "Exporting..." : `Export ${selectedIds.length} CSVs`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MarketplaceColumnModal
        marketplace={editingMp}
        onClose={() => setEditingMp(null)}
        onSave={handleSaveMpConfig}
      />
    </>
  );
}
