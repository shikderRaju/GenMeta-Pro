import { Bell, X, Sparkles, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/useAppStore";

export function NoticeModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const closeModal = useAppStore((s) => s.closeModal);

  return (
    <Dialog open={activeModal === "notice"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-lg">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-rose-400" />
            <h2 className="text-base font-bold">Notices &amp; Changelog</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="font-bold text-foreground">GenMeta Pro v6.9.1</span>
              <Badge variant="default" className="text-[10px]">Latest</Badge>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Includes Tauri 2.0 native sidecar isolation (Ghostscript, ExifTool, FFmpeg/FFprobe), pure-Rust 9-marketplace CSV export engine, multi-provider AI key rotation, and inline metadata editing.
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1">
            <div className="flex items-center gap-2 text-amber-300 font-bold">
              <AlertTriangle className="w-4 h-4" />
              Important Filename Advisory
            </div>
            <p className="text-amber-200/90 leading-relaxed">
              Use strictly ASCII characters in filenames before exporting CSVs to Adobe Stock, Shutterstock, Getty/iStock, or Dreamstime to guarantee smooth ingestion.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              Tip: Free API Rate Limit Resilience
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Add 2–4 API keys under <em>Settings → API Configuration</em>. GenMeta Pro automatically rotates keys on HTTP 429 or quota errors so large batches finish uninterrupted.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
