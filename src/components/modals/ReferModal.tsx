import { Gift, X, Copy } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";
import { copyToClipboard } from "@/lib/utils";

export function ReferModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const closeModal = useAppStore((s) => s.closeModal);
  const pushToast = useAppStore((s) => s.pushToast);

  const code = "GENMETA-PRO-691";

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) pushToast("Referral code copied", code, "success");
  };

  return (
    <Dialog open={activeModal === "refer"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-md">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold">Refer a Contributor</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4 text-center">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Share GenMeta Pro with fellow microstock contributors so they can automate SEO metadata &amp; CSV workflows across all 9 marketplaces.
          </p>
          <div className="rounded-lg border border-border bg-background px-3 py-2.5 flex items-center justify-between gap-2">
            <code className="font-mono text-sm font-bold text-primary tracking-wider">
              {code}
            </code>
            <Button size="sm" variant="secondary" className="gap-1.5" onClick={handleCopy}>
              <Copy className="w-3.5 h-3.5" />
              Copy
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
