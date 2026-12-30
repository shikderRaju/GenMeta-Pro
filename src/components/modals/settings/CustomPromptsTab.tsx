import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import type { AppSettings, CustomPrompts } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
}

const PRIMARY_FIELDS: { key: keyof CustomPrompts; label: string; placeholder: string }[] = [
  {
    key: "jpg",
    label: "JPG Images",
    placeholder: "e.g. Emphasize photographic lighting, camera angle, depth of field, and mood...",
  },
  {
    key: "png",
    label: "PNG Images",
    placeholder: "e.g. Mention isolated subject, transparent cutout usability, and clean edges...",
  },
  {
    key: "vector",
    label: "Vectors (EPS / SVG)",
    placeholder: "e.g. Include scalable illustration, flat icon, editable vector art descriptors...",
  },
  {
    key: "video",
    label: "Videos",
    placeholder: "e.g. Describe camera motion, pacing, stock footage usage, and resolution feel...",
  },
];

const EXTRA_FIELDS: { key: keyof CustomPrompts; label: string; placeholder: string }[] = [
  {
    key: "psdTiff",
    label: "PSD / TIFF Images",
    placeholder: "e.g. Mention layered mockup, high-resolution print quality, smart object usage...",
  },
  {
    key: "audio",
    label: "Audio",
    placeholder: "e.g. Focus on tempo, genre, mood, instrumentation, and commercial license fit...",
  },
  {
    key: "pdfAi",
    label: "PDF / AI Documents",
    placeholder: "e.g. Describe print-ready template layout, typography, brochure or vector art...",
  },
];

export function CustomPromptsTab({ draft, onChange }: Props) {
  const [expanded, setExpanded] = useState(false);
  const cp = draft.customPrompts;

  const update = (key: keyof CustomPrompts, val: string) => {
    onChange({
      ...draft,
      customPrompts: {
        ...cp,
        [key]: val.slice(0, 200),
      },
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">Custom Prompts</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Add specific instructions for each file type. Leave empty for default AI behavior.
        </p>
      </div>

      <div className="space-y-3.5">
        {PRIMARY_FIELDS.map((f) => (
          <div key={f.key} className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">{f.label}</label>
              <span
                className={`text-[10px] font-mono ${
                  cp[f.key].length >= 190 ? "text-amber-400" : "text-muted-foreground"
                }`}
              >
                {cp[f.key].length}/200
              </span>
            </div>
            <Textarea
              value={cp[f.key]}
              maxLength={200}
              onChange={(e) => update(f.key, e.target.value)}
              placeholder={f.placeholder}
              className="min-h-[62px] text-xs"
            />
          </div>
        ))}
      </div>

      {/* Expandable accordion for additional formats */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-foreground hover:bg-secondary/40 transition-colors"
        >
          <span>Additional Formats (PSD/TIFF Images, Audio, PDF/AI)</span>
          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {expanded && (
          <div className="p-4 pt-1 space-y-3 border-t border-border/60">
            {EXTRA_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">{f.label}</label>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {cp[f.key].length}/200
                  </span>
                </div>
                <Textarea
                  value={cp[f.key]}
                  maxLength={200}
                  onChange={(e) => update(f.key, e.target.value)}
                  placeholder={f.placeholder}
                  className="min-h-[58px] text-xs"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
