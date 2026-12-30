import { useState, useEffect } from "react";
import { X, SlidersHorizontal, Save } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { MarketplaceConfig } from "@/types";

interface Props {
  marketplace: MarketplaceConfig | null;
  onClose: () => void;
  onSave: (updated: MarketplaceConfig) => void;
}

export function MarketplaceColumnModal({ marketplace, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<MarketplaceConfig | null>(null);
  const [columnsText, setColumnsText] = useState("");

  useEffect(() => {
    if (marketplace) {
      setDraft({ ...marketplace });
      setColumnsText(marketplace.customColumns.join(", "));
    } else {
      setDraft(null);
    }
  }, [marketplace]);

  if (!draft) return null;

  const handleSave = () => {
    const parsedCols = columnsText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    onSave({
      ...draft,
      customColumns: parsedCols.length > 0 ? parsedCols : draft.customColumns,
    });
    onClose();
  };

  return (
    <Dialog open={Boolean(marketplace)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold">{draft.name} — CSV Options</h3>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Output Filename</label>
              <Input
                value={draft.fileName}
                onChange={(e) => setDraft({ ...draft, fileName: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Delimiter</label>
              <select
                value={draft.delimiter}
                onChange={(e) =>
                  setDraft({ ...draft, delimiter: e.target.value === ";" ? ";" : "," })
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs font-mono"
              >
                <option value=",">Comma (,)</option>
                <option value=";">Semicolon (;)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Column Header Mapping (comma-separated)</label>
            <Input
              value={columnsText}
              onChange={(e) => setColumnsText(e.target.value)}
              className="font-mono text-xs"
            />
            <p className="text-[10px] text-muted-foreground">
              Strict column order is enforced during CSV export.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Country</label>
              <Input
                value={draft.defaultCountry}
                onChange={(e) => setDraft({ ...draft, defaultCountry: e.target.value })}
                placeholder="e.g. USA"
                className="text-xs h-8"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Copyright</label>
              <Input
                value={draft.copyrightHolder}
                onChange={(e) => setDraft({ ...draft, copyrightHolder: e.target.value })}
                placeholder="Author name"
                className="text-xs h-8"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Price</label>
              <Input
                value={draft.defaultPrice}
                onChange={(e) => setDraft({ ...draft, defaultPrice: e.target.value })}
                placeholder="Optional"
                className="text-xs h-8"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/60">
            <label className="flex items-center gap-2 text-xs">
              <Switch
                checked={draft.editorialDefault}
                onCheckedChange={(c) => setDraft({ ...draft, editorialDefault: c })}
              />
              Mark as Editorial by default
            </label>
            <label className="flex items-center gap-2 text-xs">
              <Switch
                checked={draft.includeBom}
                onCheckedChange={(c) => setDraft({ ...draft, includeBom: c })}
              />
              UTF-8 BOM
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-border flex justify-end gap-2 bg-card/40">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} className="gap-1.5">
            <Save className="w-3.5 h-3.5" />
            Save Column Config
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
