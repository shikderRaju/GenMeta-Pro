import { useState } from "react";
import {
  History,
  X,
  Folder,
  CheckCircle2,
  ExternalLink,
  Trash2,
  Clock,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/useAppStore";
import { api } from "@/lib/tauri";
import { formatTimestamp } from "@/lib/utils";

export function HistoryModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const history = useAppStore((s) => s.history);
  const closeModal = useAppStore((s) => s.closeModal);
  const loadHistoryJob = useAppStore((s) => s.loadHistoryJob);
  const deleteHistoryJob = useAppStore((s) => s.deleteHistoryJob);
  const clearAllHistory = useAppStore((s) => s.clearAllHistory);
  const pushToast = useAppStore((s) => s.pushToast);

  const [confirmClear, setConfirmClear] = useState(false);

  const handleOpenFolder = async (folder: string) => {
    try {
      await api.openFolderInExplorer(folder);
    } catch (e) {
      pushToast("Folder unavailable", String(e), "error");
    }
  };

  return (
    <Dialog open={activeModal === "history"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold">Generation History</h2>
            <Badge variant="secondary" className="font-mono">
              {history.length}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {history.length > 0 && !confirmClear && (
              <Button
                variant="outline"
                size="sm"
                className="text-xs text-red-400 hover:text-red-300 border-red-500/30"
                onClick={() => setConfirmClear(true)}
              >
                Clear All
              </Button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="destructive"
                  size="sm"
                  className="text-xs"
                  onClick={async () => {
                    await clearAllHistory();
                    setConfirmClear(false);
                  }}
                >
                  Confirm Clear
                </Button>
                <Button variant="ghost" size="sm" className="text-xs" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
              </div>
            )}
            <Button variant="ghost" size="icon" onClick={closeModal}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Scrollable job list */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {history.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No generation history yet. Process a batch to see completed jobs here.
            </div>
          ) : (
            history.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4 hover:border-border/90 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Folder className="w-4 h-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {job.folderName}
                      </span>
                      <Badge variant="success" className="text-[10px]">
                        <CheckCircle2 className="w-3 h-3" />
                        {job.totalFiles} files
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">
                      {job.folderPath || "Multiple selected files"}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(job.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {job.successCount} success files
                      </span>
                      {job.errorCount > 0 && (
                        <span className="text-red-400">{job.errorCount} failed</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="secondary" size="sm" onClick={() => loadHistoryJob(job)}>
                    Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Open folder in file explorer"
                    onClick={() => handleOpenFolder(job.csvOutputDir || job.folderPath)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hover:text-red-400"
                    title="Delete history job"
                    onClick={() => deleteHistoryJob(job.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
