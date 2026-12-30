import { Crown, X, Check } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";

export function UpgradeModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const closeModal = useAppStore((s) => s.closeModal);
  const openModal = useAppStore((s) => s.openModal);

  const plans = [
    {
      name: "Starter",
      price: "$0",
      period: "Forever",
      features: ["1 worker (1x speed)", "Top 3 CSV marketplaces", "Single API key per provider"],
    },
    {
      name: "Pro Subscription",
      price: "$12",
      period: "/ month",
      highlight: true,
      features: ["2x Parallel batch engine", "All 9 CSV marketplaces", "Unlimited key rotation & ExifTool embed"],
    },
    {
      name: "Lifetime Pro",
      price: "$99",
      period: "one-time",
      features: ["Everything in Pro", "Offline Ollama local models", "Priority sidecar updates"],
    },
  ];

  return (
    <Dialog open={activeModal === "upgrade"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-3xl">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold">Upgrade GenMeta Pro</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                p.highlight
                  ? "border-primary bg-primary/10"
                  : "border-border bg-card"
              }`}
            >
              <div>
                <h3 className="text-sm font-bold text-foreground">{p.name}</h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold font-mono">{p.price}</span>
                  <span className="text-xs text-muted-foreground">{p.period}</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                variant={p.highlight ? "default" : "outline"}
                size="sm"
                className="w-full"
                onClick={() => openModal("account")}
              >
                Manage License
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
