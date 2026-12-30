import { useState, useEffect } from "react";
import {
  X,
  Tags,
  MessageSquareText,
  KeyRound,
  Layers,
  FileSpreadsheet,
  Sliders,
  Save,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MetadataTab } from "@/components/modals/settings/MetadataTab";
import { CustomPromptsTab } from "@/components/modals/settings/CustomPromptsTab";
import { ApiConfigTab } from "@/components/modals/settings/ApiConfigTab";
import { VectorOutputTab } from "@/components/modals/settings/VectorOutputTab";
import { CsvExportTab } from "@/components/modals/settings/CsvExportTab";
import { PreferencesTab } from "@/components/modals/settings/PreferencesTab";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import type { AppSettings, SettingsTabId } from "@/types";

const NAV_GROUPS: {
  group: string;
  items: { id: SettingsTabId; label: string; icon: typeof Tags }[];
}[] = [
  {
    group: "GENERATION",
    items: [
      { id: "metadata", label: "Metadata", icon: Tags },
      { id: "custom_prompts", label: "Custom Prompts", icon: MessageSquareText },
    ],
  },
  {
    group: "SYSTEM",
    items: [
      { id: "api_config", label: "API Configuration", icon: KeyRound },
      { id: "vector_output", label: "Vector & Output", icon: Layers },
      { id: "csv_export", label: "CSV Export", icon: FileSpreadsheet },
    ],
  },
  {
    group: "APPLICATION",
    items: [{ id: "preferences", label: "Preferences", icon: Sliders }],
  },
];

export function SettingsModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const settingsTab = useAppStore((s) => s.settingsTab);
  const settings = useAppStore((s) => s.settings);
  const setSettingsTab = useAppStore((s) => s.setSettingsTab);
  const closeModal = useAppStore((s) => s.closeModal);
  const saveSettings = useAppStore((s) => s.saveSettings);
  const toggleDarkMode = useAppStore((s) => s.toggleDarkMode);

  const [draft, setDraft] = useState<AppSettings>(settings);

  useEffect(() => {
    if (activeModal === "settings") {
      setDraft(structuredClone(settings));
    }
  }, [activeModal, settings]);

  const handleSave = async () => {
    await saveSettings(draft);
    closeModal();
  };

  return (
    <Dialog open={activeModal === "settings"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-5xl h-[82vh] flex flex-col">
        {/* Main split */}
        <div className="flex-1 flex min-h-0">
          {/* Left Sidebar */}
          <aside className="w-56 shrink-0 border-r border-border bg-background/60 p-4 flex flex-col justify-between">
            <div className="space-y-5">
              <h2 className="text-sm font-extrabold tracking-tight text-foreground px-2">
                Settings
              </h2>

              {NAV_GROUPS.map((g) => (
                <div key={g.group} className="space-y-1">
                  <p className="text-[10px] font-bold tracking-widest text-muted-foreground px-2 mb-1.5">
                    {g.group}
                  </p>
                  {g.items.map((it) => {
                    const Icon = it.icon;
                    const active = settingsTab === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setSettingsTab(it.id)}
                        className={cn(
                          "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors",
                          active
                            ? "bg-primary/15 text-primary border border-primary/30"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary/60 border border-transparent"
                        )}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {it.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <p className="text-[10px] text-muted-foreground font-mono px-2">
              GenMeta Pro v6.9.1
            </p>
          </aside>

          {/* Right Content Panel */}
          <div className="flex-1 flex flex-col min-w-0">
            <div className="flex justify-end px-4 pt-3 pb-1">
              <Button variant="ghost" size="icon" onClick={closeModal}>
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 pb-6">
              {settingsTab === "metadata" && (
                <MetadataTab draft={draft} onChange={setDraft} />
              )}
              {settingsTab === "custom_prompts" && (
                <CustomPromptsTab draft={draft} onChange={setDraft} />
              )}
              {settingsTab === "api_config" && (
                <ApiConfigTab draft={draft} onChange={setDraft} />
              )}
              {settingsTab === "vector_output" && (
                <VectorOutputTab draft={draft} onChange={setDraft} />
              )}
              {settingsTab === "csv_export" && (
                <CsvExportTab draft={draft} onChange={setDraft} />
              )}
              {settingsTab === "preferences" && (
                <PreferencesTab
                  draft={draft}
                  onChange={setDraft}
                  onImmediateThemeToggle={(dark) => toggleDarkMode(dark)}
                />
              )}
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="px-5 py-3 border-t border-border bg-card/40 flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={closeModal}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} className="gap-1.5">
            <Save className="w-3.5 h-3.5" />
            Save Changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
