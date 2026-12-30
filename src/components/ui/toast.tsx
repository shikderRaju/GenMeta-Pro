import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-12 right-4 z-[90] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map((t) => {
        const Icon =
          t.variant === "success"
            ? CheckCircle2
            : t.variant === "warning"
            ? AlertTriangle
            : t.variant === "error"
            ? XCircle
            : Info;
        return (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex items-start gap-2.5 rounded-lg border bg-card/95 backdrop-blur px-3 py-2.5 shadow-xl animate-modal-in",
              t.variant === "success" && "border-emerald-500/40",
              t.variant === "warning" && "border-amber-500/40",
              t.variant === "error" && "border-red-500/40",
              t.variant === "info" && "border-border"
            )}
          >
            <Icon
              className={cn(
                "w-4 h-4 mt-0.5 shrink-0",
                t.variant === "success" && "text-emerald-400",
                t.variant === "warning" && "text-amber-400",
                t.variant === "error" && "text-red-400",
                t.variant === "info" && "text-primary"
              )}
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground">{t.title}</p>
              {t.description && (
                <p className="text-[11px] text-muted-foreground mt-0.5 break-words">
                  {t.description}
                </p>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="text-muted-foreground hover:text-foreground shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
