import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { MarketplaceColumnModal } from "@/components/modals/MarketplaceColumnModal";
import {
  MARKETPLACE_ACCENT,
  MARKETPLACE_SHORT_CODE,
  TOP_3_MARKETPLACE_IDS,
} from "@/constants/marketplaces";
import type { AppSettings, MarketplaceConfig } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function CsvExportTab({ draft, onChange }: Props) {
  const [editingMp, setEditingMp] = useState<MarketplaceConfig | null>(null);
  const ce = draft.csvExport;
  const enabledCount = ce.marketplaces.filter((m) => m.enabled).length;

  const patchCsv = (patch: Partial<AppSettings["csvExport"]>) => {
    onChange({ ...draft, csvExport: { ...ce, ...patch } });
  };

  const toggleMarketplace = (id: string, enabled: boolean) => {
    patchCsv({
      marketplaces: ce.marketplaces.map((m) => (m.id === id ? { ...m, enabled } : m)),
    });
  };

  const handleSaveMp = (updated: MarketplaceConfig) => {
    patchCsv({
      marketplaces: ce.marketplaces.map((m) => (m.id === updated.id ? updated : m)),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">CSV Export</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Built-in pure-Rust RFC 4180 CSV exporter with marketplace column validation &amp; UTF-8 BOM support.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <label className="flex items-center justify-between text-xs cursor-pointer">
          <div>
            <p className="font-semibold">Ask where to save CSV files</p>
            <p className="text-[10px] text-muted-foreground">
              Otherwise writes automatically to &lt;SourceFolder&gt;/GenMeta_Result_&lt;timestamp&gt;/csv/
            </p>
          </div>
          <Switch
            checked={ce.askDestination}
            onCheckedChange={(v) => patchCsv({ askDestination: v })}
          />
        </label>
        <label className="flex items-center justify-between text-xs cursor-pointer pt-2 border-t border-border/60">
          <div>
            <p className="font-semibold">UTF-8 with BOM for Excel compatibility</p>
            <p className="text-[10px] text-muted-foreground">
              Ensures accented or special text renders properly when opened in Microsoft Excel
            </p>
          </div>
          <Switch checked={ce.utf8Bom} onCheckedChange={(v) => patchCsv({ utf8Bom: v })} />
        </label>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-foreground">
            Marketplaces ({enabledCount}/{ce.marketplaces.length})
          </h4>
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() =>
                patchCsv({ marketplaces: ce.marketplaces.map((m) => ({ ...m, enabled: true })) })
              }
            >
              Select All
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() =>
                patchCsv({
                  marketplaces: ce.marketplaces.map((m) => ({
                    ...m,
                    enabled: TOP_3_MARKETPLACE_IDS.includes(m.id),
                  })),
                })
              }
            >
              Top 3
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {ce.marketplaces.map((mp) => (
            <div
              key={mp.id}
              className="rounded-xl border border-border bg-card px-3 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-7 h-7 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: MARKETPLACE_ACCENT[mp.id] || "#3B82F6" }}
                >
                  {MARKETPLACE_SHORT_CODE[mp.id] || "CS"}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{mp.name}</p>
                  <p className="text-[10px] font-mono text-muted-foreground truncate">
                    {mp.fileName}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setEditingMp(mp)}
                  title={`Customize ${mp.name} columns`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </Button>
                <Switch
                  checked={mp.enabled}
                  onCheckedChange={(v) => toggleMarketplace(mp.id, v)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <MarketplaceColumnModal
        marketplace={editingMp}
        onClose={() => setEditingMp(null)}
        onSave={handleSaveMp}
      />
    </div>
  );
}
