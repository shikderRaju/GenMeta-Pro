import { Crown, Gift, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";

export function StatusBar() {
  const license = useAppStore((s) => s.settings.license);
  const openModal = useAppStore((s) => s.openModal);

  const statusColor =
    license.status === "Active"
      ? "text-emerald-400"
      : license.status === "Trial"
      ? "text-amber-400"
      : "text-red-400";

  return (
    <footer className="h-9 shrink-0 border-t border-border bg-surface px-4 flex items-center justify-between text-[11px] text-muted-foreground">
      <div className="flex items-center gap-4">
        <span className="inline-flex items-center gap-1.5">
          <CircleDot className={`w-3 h-3 ${statusColor}`} />
          Status: <strong className={statusColor}>{license.status}</strong>
        </span>
        <span className="hidden sm:inline">
          Plan: <strong className="text-foreground">{license.plan}</strong>
        </span>
        <span>
          Expires:{" "}
          <strong className={license.expiresDays <= 3 ? "text-amber-400" : "text-foreground"}>
            {license.plan === "Lifetime" ? "Never" : `${license.expiresDays} days`}
          </strong>
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="font-mono text-muted-foreground">Version: 6.9.1 Pro</span>
        <Button
          variant="outline"
          size="sm"
          className="h-6 px-2.5 text-[11px] gap-1"
          onClick={() => openModal("upgrade")}
        >
          <Crown className="w-3 h-3 text-amber-400" />
          Upgrade
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="h-6 px-2.5 text-[11px] gap-1"
          onClick={() => openModal("refer")}
        >
          <Gift className="w-3 h-3 text-primary" />
          Refer
        </Button>
      </div>
    </footer>
  );
}
