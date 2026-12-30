import { useState, useEffect } from "react";
import { User, X, Save, Shield } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/useAppStore";

export function AccountModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const settings = useAppStore((s) => s.settings);
  const history = useAppStore((s) => s.history);
  const closeModal = useAppStore((s) => s.closeModal);
  const saveSettings = useAppStore((s) => s.saveSettings);

  const [email, setEmail] = useState(settings.license.email);
  const [licenseKey, setLicenseKey] = useState(settings.license.licenseKey);
  const [plan, setPlan] = useState(settings.license.plan);
  const [expiresDays, setExpiresDays] = useState(settings.license.expiresDays);

  useEffect(() => {
    if (activeModal === "account") {
      setEmail(settings.license.email);
      setLicenseKey(settings.license.licenseKey);
      setPlan(settings.license.plan);
      setExpiresDays(settings.license.expiresDays);
    }
  }, [activeModal, settings.license]);

  const totalProcessed = history.reduce((sum, h) => sum + h.successCount, 0);

  const handleSave = async () => {
    await saveSettings({
      ...settings,
      license: {
        ...settings.license,
        email,
        licenseKey,
        plan,
        expiresDays: Number(expiresDays) || 0,
        status: plan === "Lifetime" || expiresDays > 0 ? "Active" : "Expired",
      },
    });
    closeModal();
  };

  return (
    <Dialog open={activeModal === "account"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-lg">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold">Account &amp; License</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-foreground flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                {settings.license.plan}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {history.length} batch jobs · {totalProcessed} files processed locally
              </p>
            </div>
            <Badge variant={settings.license.status === "Active" ? "success" : "destructive"}>
              {settings.license.status}
            </Badge>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Contributor Email</label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} className="text-xs" />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">License Key (Local Config)</label>
            <Input
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              placeholder="GMP-XXXX-XXXX-XXXX"
              className="text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Plan Type</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as typeof plan)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="Subscription">Subscription</option>
                <option value="Lifetime">Lifetime</option>
                <option value="Free">Free</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Days Remaining</label>
              <Input
                type="number"
                min={0}
                value={expiresDays}
                onChange={(e) => setExpiresDays(Number(e.target.value))}
                disabled={plan === "Lifetime"}
                className="text-xs font-mono"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-border bg-card/40 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={closeModal}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} className="gap-1.5">
            <Save className="w-3.5 h-3.5" />
            Save Account
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
