import { useState } from "react";
import { CheckCircle2, AlertTriangle, RefreshCw, Wrench, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/store/useAppStore";
import { api } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import type { AppSettings, SidecarToolStatus } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function VectorOutputTab({ draft, onChange }: Props) {
  const sidecars = useAppStore((s) => s.sidecars);
  const repairSidecars = useAppStore((s) => s.repairSidecars);
  const pushToast = useAppStore((s) => s.pushToast);

  const [testingTool, setTestingTool] = useState<string | null>(null);
  const [repairing, setRepairing] = useState(false);

  const vo = draft.vectorOutput;
  const patchVo = (patch: Partial<AppSettings["vectorOutput"]>) => {
    onChange({ ...draft, vectorOutput: { ...vo, ...patch } });
  };

  const runProbe = async (name: "ghostscript" | "exiftool" | "ffmpeg") => {
    setTestingTool(name);
    try {
      let res: SidecarToolStatus;
      if (name === "ghostscript") {
        res = await api.testGhostscript(vo.ghostscriptCustomPath);
      } else if (name === "exiftool") {
        res = await api.testExiftool();
      } else {
        res = await api.testFfmpeg();
      }
      await useAppStore.getState().refreshSidecars();
      pushToast(
        `${res.name}: ${res.available ? "OK" : "Unavailable"}`,
        res.message,
        res.available ? "success" : "warning"
      );
    } catch (e) {
      pushToast(`${name} probe error`, String(e), "error");
    } finally {
      setTestingTool(null);
    }
  };

  const handleRepair = async () => {
    setRepairing(true);
    try {
      await repairSidecars();
    } finally {
      setRepairing(false);
    }
  };

  const renderToolCard = (
    title: string,
    status: SidecarToolStatus | undefined,
    probeKey: "ghostscript" | "exiftool" | "ffmpeg",
    desc: string
  ) => {
    const ok = Boolean(status?.available);
    const bundled = Boolean(status?.bundled);
    return (
      <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <div>
              <p className="text-xs font-bold text-foreground">
                {title}{" "}
                {ok && bundled && (
                  <span className="text-emerald-400 font-medium">• Bundled &amp; Active</span>
                )}
              </p>
              <p className="text-[10px] text-muted-foreground">{desc}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge variant={ok ? "success" : "warning"} className="text-[10px] font-mono">
              {status?.source || "checking"}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px] gap-1"
              disabled={testingTool === probeKey}
              onClick={() => runProbe(probeKey)}
            >
              <FlaskConical className={cn("w-3 h-3", testingTool === probeKey && "animate-pulse")} />
              Test
            </Button>
          </div>
        </div>
        {status?.path && (
          <code className="text-[10px] font-mono text-muted-foreground bg-background/60 rounded px-2 py-1 truncate">
            {status.path}
            {status.latencyMs != null ? ` (${status.latencyMs}ms)` : ""}
          </code>
        )}
        {!ok && status?.message && (
          <p className="text-[10px] text-amber-300/90">{status.message}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-bold text-foreground">Vector &amp; Output</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Internal bundled sidecars (Ghostscript, ExifTool, FFmpeg/FFprobe) require zero manual user installs.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 text-xs gap-1.5"
          disabled={repairing}
          onClick={handleRepair}
        >
          <Wrench className={cn("w-3.5 h-3.5", repairing && "animate-spin")} />
          {repairing ? "Verifying..." : "Repair / Re-extract Bundled Tools"}
        </Button>
      </div>

      {/* Bundled Sidecar Status Cards */}
      <div className="space-y-2.5">
        {renderToolCard(
          "Ghostscript",
          sidecars?.ghostscript,
          "ghostscript",
          "Rasterizes EPS, AI, PS, and PDF vectors for AI Vision & bounding box extraction"
        )}
        {renderToolCard(
          "ExifTool",
          sidecars?.exiftool,
          "exiftool",
          "Reads existing IPTC/EXIF/XMP metadata & embeds generated tags back into files"
        )}
        {renderToolCard(
          "FFmpeg / FFprobe",
          sidecars?.ffmpeg,
          "ffmpeg",
          "Extracts video keyframes, resolution, FPS, duration, codec & audio specs"
        )}
      </div>

      {/* Vector Rasterization Parameters */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Ghostscript Rasterization &amp; Output
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold">Rasterization DPI</span>
              <span className="font-mono font-bold text-primary">{vo.rasterDpi} DPI</span>
            </div>
            <Slider
              min={72}
              max={600}
              step={12}
              value={[vo.rasterDpi]}
              onValueChange={([v]) => patchVo({ rasterDpi: v })}
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold">AI Vision Preview Max Edge</span>
              <span className="font-mono font-bold text-primary">{vo.maxPreviewEdge}px</span>
            </div>
            <Slider
              min={512}
              max={2048}
              step={128}
              value={[vo.maxPreviewEdge]}
              onValueChange={([v]) => patchVo({ maxPreviewEdge: v })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold">Vector Extension Metadata Handling</label>
          <select
            value={vo.vectorExtensionMode}
            onChange={(e) =>
              patchVo({ vectorExtensionMode: e.target.value as typeof vo.vectorExtensionMode })
            }
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="preserve">Keep Original (.eps / .ai / .svg / .pdf)</option>
            <option value="force_eps">Map vector metadata to .eps</option>
            <option value="force_jpg">Map vector metadata to .jpg</option>
            <option value="force_svg">Map vector metadata to .svg</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold">Custom Ghostscript Override Path (optional)</label>
          <Input
            value={vo.ghostscriptCustomPath || ""}
            onChange={(e) => patchVo({ ghostscriptCustomPath: e.target.value || null })}
            placeholder="Leave empty to use internal bundled Ghostscript"
            className="h-8 text-xs font-mono"
          />
        </div>

        <div className="space-y-2.5 pt-2 border-t border-border/60">
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Convert CMYK vectors to RGB for AI preview</span>
            <Switch
              checked={vo.convertCmykToRgb}
              onCheckedChange={(v) => patchVo({ convertCmykToRgb: v })}
            />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Embed generated metadata into files via ExifTool after batch</span>
            <Switch
              checked={vo.embedExiftoolMetadata}
              onCheckedChange={(v) => patchVo({ embedExiftoolMetadata: v })}
            />
          </label>
        </div>

        <div className="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
          <RefreshCw className="w-3 h-3" />
          Resource bundle path: {sidecars?.resourceDir || "resources/bin/"}
        </div>
      </div>
    </div>
  );
}
