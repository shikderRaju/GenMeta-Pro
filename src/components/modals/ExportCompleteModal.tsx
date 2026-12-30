import { CheckCircle2, Copy, FolderOpen, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";
import { api } from "@/lib/tauri";
import { copyToClipboard } from "@/lib/utils";

export function ExportCompleteModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const result = useAppStore((s) => s.lastExportResult);
  const closeModal = useAppStore((s) => s.closeModal);
  const pushToast = useAppStore((s) => s.pushToast);

  if (!result) return null;

  const handleCopy = async () => {
    const ok = await copyToClipboard(result.outputDir);
    if (ok) pushToast("Path copied", result.outputDir, "success");
  };

  const handleOpenFolder = async () => {
    try {
      await api.openFolderInExplorer(result.outputDir);
    } catch (e) {
      pushToast("Could not open folder", String(e), "error");
    }
  };

  return (
    <Dialog open={activeModal === "export_complete"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">Export Complete</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              Exported {result.totalCsvs} CSV {result.totalCsvs === 1 ? "file" : "files"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Marketplace-compliant UTF-8 CSV files have been written to:
            </p>
          </div>

          {/* Monospace path box */}
          <div className="rounded-lg border border-border bg-background px-3 py-2.5 flex items-center gap-2">
            <code className="flex-1 text-[11px] font-mono text-foreground break-all select-text">
              {result.outputDir}
            </code>
            <Button variant="ghost" size="icon" onClick={handleCopy} title="Copy path">
              <Copy className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Scrollable 2-column list */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
            {result.files.map((f) => (
              <div
                key={f.marketplaceId}
                className="rounded-lg border border-border bg-card px-3 py-2 flex items-center gap-2 text-xs"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate font-mono text-[11px] text-foreground">
                  {f.fileName}
                </span>
                <span className="text-muted-foreground text-[10px] shrink-0 ml-auto">
                  • {f.rowCount} files
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-border bg-card/40 flex items-center justify-between">
          <span className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Ready to upload
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={closeModal}>
              Done
            </Button>
            <Button size="sm" onClick={handleOpenFolder} className="gap-1.5">
              <FolderOpen className="w-3.5 h-3.5" />
              Open Folder
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
