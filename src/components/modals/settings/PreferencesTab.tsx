import { Moon, Bell } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { AppSettings } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
  onImmediateThemeToggle: (dark: boolean) => void;
}

export function PreferencesTab({ draft, onChange, onImmediateThemeToggle }: Props) {
  const pref = draft.preferences;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">Preferences</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Control application appearance and desktop notification alerts.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card divide-y divide-border/60">
        <label className="p-4 flex items-center justify-between gap-4 cursor-pointer">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">Dark Mode</p>
              <p className="text-[11px] text-muted-foreground">
                Use dark obsidian surfaces optimized for long studio editing sessions.
              </p>
            </div>
          </div>
          <Switch
            checked={pref.darkMode}
            onCheckedChange={(v) => {
              onImmediateThemeToggle(v);
              onChange({ ...draft, preferences: { ...pref, darkMode: v } });
            }}
          />
        </label>

        <label className="p-4 flex items-center justify-between gap-4 cursor-pointer">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">Completion Notifications</p>
              <p className="text-[11px] text-muted-foreground">
                Play an OS desktop alert when a batch generation finishes or completes export.
              </p>
            </div>
          </div>
          <Switch
            checked={pref.completionNotifications}
            onCheckedChange={(v) =>
              onChange({
                ...draft,
                preferences: { ...pref, completionNotifications: v },
              })
            }
          />
        </label>
      </div>
    </div>
  );
}
