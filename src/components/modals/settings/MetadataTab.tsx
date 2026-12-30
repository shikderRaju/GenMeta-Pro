import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AppSettings, KeywordFormat } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function MetadataTab({ draft, onChange }: Props) {
  const m = draft.metadata;
  const [incText, setIncText] = useState("");
  const [incScope, setIncScope] = useState<"keywords_only" | "file_types">("keywords_only");
  const [excText, setExcText] = useState("");

  const patchMeta = (patch: Partial<AppSettings["metadata"]>) => {
    onChange({ ...draft, metadata: { ...m, ...patch } });
  };

  const addIncluded = () => {
    const val = incText.trim().toLowerCase();
    if (!val) return;
    if (!m.includedKeywords.some((k) => k.keyword === val && k.scope === incScope)) {
      patchMeta({ includedKeywords: [...m.includedKeywords, { keyword: val, scope: incScope }] });
    }
    setIncText("");
  };

  const addExcluded = () => {
    const val = excText.trim().toLowerCase();
    if (!val) return;
    if (!m.excludedKeywords.includes(val)) {
      patchMeta({ excludedKeywords: [...m.excludedKeywords, val] });
    }
    setExcText("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold text-foreground">Metadata Generation</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure length limits, keyword style, marketplace categories, and inclusion/exclusion rules.
        </p>
      </div>

      {/* Length & Keywords */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Length &amp; Keywords
        </h4>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Title Length</span>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                {(["fixed", "auto"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => patchMeta({ titleLengthMode: mode })}
                    className={cn(
                      "px-2 py-0.5 rounded text-[11px] capitalize font-medium",
                      m.titleLengthMode === mode
                        ? "bg-primary text-white"
                        : "text-muted-foreground"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <span className="font-mono text-xs font-bold text-primary w-8 text-right">
                {m.titleLength}
              </span>
            </div>
          </div>
          <Slider
            min={30}
            max={200}
            step={1}
            value={[m.titleLength]}
            onValueChange={([v]) => patchMeta({ titleLength: v })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Description Length</span>
            <span className="font-mono text-xs font-bold text-primary">{m.descriptionLength}</span>
          </div>
          <Slider
            min={40}
            max={500}
            step={5}
            value={[m.descriptionLength]}
            onValueChange={([v]) => patchMeta({ descriptionLength: v })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Keyword Count</span>
            <span className="font-mono text-xs font-bold text-primary">{m.keywordCount}</span>
          </div>
          <Slider
            min={5}
            max={50}
            step={1}
            value={[m.keywordCount]}
            onValueChange={([v]) => patchMeta({ keywordCount: v })}
          />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold">Keyword Format</span>
          <div className="grid grid-cols-4 gap-2">
            {(["single", "double", "mixed", "auto"] as KeywordFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => patchMeta({ keywordFormat: fmt })}
                className={cn(
                  "py-1.5 rounded-lg border text-xs font-medium capitalize transition-colors",
                  m.keywordFormat === fmt
                    ? "bg-primary/15 border-primary text-primary"
                    : "bg-background border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Text Formatting & Marketplace Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Text Formatting
          </h4>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>End title with a period (.)</span>
            <Switch
              checked={m.endTitleWithPeriod}
              onCheckedChange={(v) => patchMeta({ endTitleWithPeriod: v })}
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>End description with a period (.)</span>
            <Switch
              checked={m.endDescriptionWithPeriod}
              onCheckedChange={(v) => patchMeta({ endDescriptionWithPeriod: v })}
            />
          </label>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Marketplace Categories
          </h4>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Shutterstock Categories</span>
            <Switch
              checked={m.shutterstockCategories}
              onCheckedChange={(v) => patchMeta({ shutterstockCategories: v })}
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Adobe Stock Categories</span>
            <Switch
              checked={m.adobeStockCategories}
              onCheckedChange={(v) => patchMeta({ adobeStockCategories: v })}
            />
          </label>
        </div>
      </div>

      {/* Keyword Rules */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Keyword Rules
        </h4>

        {/* Included */}
        <div className="space-y-2">
          <label className="text-xs font-semibold">Included Keywords</label>
          <div className="flex gap-2">
            <Input
              value={incText}
              onChange={(e) => setIncText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addIncluded()}
              placeholder="e.g. minimalist, vector, eps"
              className="h-8 text-xs"
            />
            <select
              value={incScope}
              onChange={(e) => setIncScope(e.target.value as typeof incScope)}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs shrink-0"
            >
              <option value="keywords_only">Keywords only</option>
              <option value="file_types">File Types</option>
            </select>
            <Button type="button" size="sm" className="h-8 px-3 text-xs gap-1" onClick={addIncluded}>
              <Plus className="w-3.5 h-3.5" />
              Add
            </Button>
          </div>
          {m.includedKeywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {m.includedKeywords.map((rule, i) => (
                <span
                  key={`${rule.keyword}-${i}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2.5 py-0.5 text-[11px]"
                >
                  {rule.keyword}
                  <span className="text-[9px] opacity-75 uppercase">
                    {rule.scope === "keywords_only" ? "kw" : "type"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchMeta({
                        includedKeywords: m.includedKeywords.filter((_, idx) => idx !== i),
                      })
                    }
                    className="hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Excluded */}
        <div className="space-y-2 pt-2 border-t border-border/60">
          <label className="text-xs font-semibold">Excluded Keywords</label>
          <div className="flex gap-2">
            <Input
              value={excText}
              onChange={(e) => setExcText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addExcluded()}
              placeholder="e.g. brand, logo, ai generated"
              className="h-8 text-xs"
            />
            <Button type="button" size="sm" variant="secondary" className="h-8 px-3 text-xs gap-1" onClick={addExcluded}>
              <Plus className="w-3.5 h-3.5" />
              Add
            </Button>
          </div>
          {m.excludedKeywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {m.excludedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-300 px-2.5 py-0.5 text-[11px]"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() =>
                      patchMeta({
                        excludedKeywords: m.excludedKeywords.filter((k) => k !== kw),
                      })
                    }
                    className="hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
