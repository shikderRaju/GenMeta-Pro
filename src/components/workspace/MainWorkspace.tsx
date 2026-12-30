import { useEffect, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  UploadCloud,
  FolderOpen,
  FilePlus2,
  Zap,
  AlertTriangle,
  Trash2,
  FileSpreadsheet,
  PencilLine,
  Loader2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/useAppStore";
import { isTauriRuntime, pickFilesDialog, pickFolderDialog } from "@/lib/tauri";
import { cn, formatBytes } from "@/lib/utils";
import type { KeywordFormat } from "@/types";

export function MainWorkspace() {
  const queuedFiles = useAppStore((s) => s.queuedFiles);
  const generatedItems = useAppStore((s) => s.generatedItems);
  const isGenerating = useAppStore((s) => s.isGenerating);
  const progress = useAppStore((s) => s.progress);
  const settings = useAppStore((s) => s.settings);

  const addScannedPaths = useAppStore((s) => s.addScannedPaths);
  const clearQueue = useAppStore((s) => s.clearQueue);
  const startGeneration = useAppStore((s) => s.startGeneration);
  const updateMetadataQuick = useAppStore((s) => s.updateMetadataQuick);
  const openModal = useAppStore((s) => s.openModal);

  const [isDragging, setIsDragging] = useState(false);

  // Native Tauri 2.0 drag-and-drop listener
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        unlisten = await getCurrentWebview().onDragDropEvent(async (event) => {
          if (event.payload.type === "over") {
            setIsDragging(true);
          } else if (event.payload.type === "drop") {
            setIsDragging(false);
            if (event.payload.paths?.length) {
              await addScannedPaths(event.payload.paths);
            }
          } else {
            setIsDragging(false);
          }
        });
      } catch {
        // Ignore if running outside standard webview window
      }
    })();
    return () => {
      unlisten?.();
    };
  }, [addScannedPaths]);

  const handleSelectFiles = async () => {
    const paths = await pickFilesDialog();
    if (paths.length > 0) await addScannedPaths(paths);
  };

  const handleSelectFolder = async () => {
    const folder = await pickFolderDialog();
    if (folder) await addScannedPaths([folder]);
  };

  const meta = settings.metadata;
  const nonAsciiFiles = queuedFiles.filter((f) => f.hasNonAscii);
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  return (
    <main
      className={cn(
        "flex-1 overflow-y-auto px-6 py-6 flex flex-col items-center justify-between transition-colors",
        isDragging && "bg-primary/5"
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
    >
      {/* Top Hero */}
      <div className="w-full max-w-5xl flex flex-col items-center text-center mt-1 mb-5">
        <div
          className={cn(
            "w-14 h-14 rounded-2xl border flex items-center justify-center mb-3 transition-all",
            isDragging
              ? "bg-primary/20 border-primary scale-105"
              : "bg-card border-border"
          )}
        >
          <UploadCloud className={cn("w-7 h-7", isDragging ? "text-primary" : "text-primary/90")} />
        </div>
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
          Select Files or Folder &amp; Generate SEO-friendly Metadata
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Drag and drop images, EPS/AI/SVG vectors, PDFs, videos, or audio directly onto this workspace
        </p>
      </div>

      {/* Main Split Workspace Card */}
      <div
        className={cn(
          "w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-2xl border bg-surface/60 p-5 transition-all",
          isDragging ? "border-primary ring-2 ring-primary/30" : "border-border"
        )}
      >
        {/* LEFT PANEL: Selection & Generate */}
        <section className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border bg-card p-5 gap-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-3xl font-extrabold font-mono text-primary leading-none">
                  {queuedFiles.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {queuedFiles.length === 1 ? "file selected" : "files selected"}
                </p>
              </div>
              {queuedFiles.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearQueue}
                  disabled={isGenerating}
                  className="text-xs text-muted-foreground hover:text-red-400 gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                onClick={handleSelectFiles}
                disabled={isGenerating}
                className="h-10 gap-2 text-xs font-semibold"
              >
                <FilePlus2 className="w-4 h-4 text-primary" />
                Select Files
              </Button>
              <Button
                variant="outline"
                onClick={handleSelectFolder}
                disabled={isGenerating}
                className="h-10 gap-2 text-xs font-semibold"
              >
                <FolderOpen className="w-4 h-4 text-primary" />
                Select Folder
              </Button>
            </div>

            {/* Compact Queue Preview */}
            {queuedFiles.length > 0 && (
              <div className="rounded-lg border border-border bg-background/60 max-h-40 overflow-y-auto divide-y divide-border/60">
                {queuedFiles.slice(0, 60).map((f) => (
                  <div
                    key={f.id}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {f.status === "processing" && (
                        <Loader2 className="w-3 h-3 text-primary animate-spin shrink-0" />
                      )}
                      {f.status === "success" && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                      {f.status === "error" && (
                        <XCircle className="w-3 h-3 text-red-400 shrink-0" />
                      )}
                      <span
                        className={cn(
                          "truncate font-mono",
                          f.hasNonAscii ? "text-amber-400" : "text-foreground"
                        )}
                        title={f.path}
                      >
                        {f.fileName}
                      </span>
                    </div>
                    <span className="text-muted-foreground shrink-0 font-mono">
                      {formatBytes(f.sizeBytes)}
                    </span>
                  </div>
                ))}
                {queuedFiles.length > 60 && (
                  <div className="px-2.5 py-1.5 text-[10px] text-muted-foreground text-center">
                    + {queuedFiles.length - 60} more queued files
                  </div>
                )}
              </div>
            )}

            {/* Non-ASCII Alert */}
            {nonAsciiFiles.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11px] text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {nonAsciiFiles.length} file(s) contain non-ASCII characters in the filename.
                  Consider renaming them to standard ASCII before processing.
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {/* Live Progress Bar */}
            {isGenerating && progress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground truncate max-w-[200px]">
                    {progress.phase === "extracting"
                      ? `Extracting preview: ${progress.currentFile}`
                      : `Generating: ${progress.currentFile}`}
                  </span>
                  <span className="font-mono text-primary font-semibold">{pct}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                  <span>{progress.completed} / {progress.total} processed</span>
                  <span>
                    <span className="text-emerald-400">{progress.success} ok</span>
                    {" · "}
                    <span className="text-red-400">{progress.failed} err</span>
                  </span>
                </div>
              </div>
            )}

            <Button
              size="lg"
              onClick={() => startGeneration()}
              disabled={isGenerating || queuedFiles.length === 0}
              className="w-full h-12 text-base font-bold gap-2 shadow-lg shadow-primary/20"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Generating Metadata...
                </>
              ) : (
                <>
                  <Zap className="w-5 h-5 fill-current" />
                  Generate
                </>
              )}
            </Button>

            {/* Quick post-generation actions */}
            {generatedItems.length > 0 && !isGenerating && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openModal("results_editor")}
                  className="text-xs gap-1.5"
                >
                  <PencilLine className="w-3.5 h-3.5" />
                  Edit ({generatedItems.length})
                </Button>
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => openModal("export_csv")}
                  className="text-xs gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export CSV
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: Quick Metadata Sliders & Toggles */}
        <section className="lg:col-span-7 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-5">
          {/* Title Length */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Title Length</h3>
                <p className="text-[11px] text-muted-foreground">
                  Maximum character target for marketplace SEO titles
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                  {(["fixed", "auto"] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => updateMetadataQuick({ titleLengthMode: mode })}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors",
                        meta.titleLengthMode === mode
                          ? "bg-primary text-white"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-sm font-bold text-primary w-10 text-right">
                  {meta.titleLength}
                </span>
              </div>
            </div>
            <Slider
              min={30}
              max={200}
              step={1}
              value={[meta.titleLength]}
              onValueChange={([val]) => updateMetadataQuick({ titleLength: val })}
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>30</span>
              <span>98</span>
              <span>200</span>
            </div>
          </div>

          {/* Description Length */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Description Length</h3>
                <p className="text-[11px] text-muted-foreground">
                  Character target for factual asset descriptions
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-primary w-10 text-right">
                {meta.descriptionLength}
              </span>
            </div>
            <Slider
              min={40}
              max={500}
              step={5}
              value={[meta.descriptionLength]}
              onValueChange={([val]) => updateMetadataQuick({ descriptionLength: val })}
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>40</span>
              <span>120</span>
              <span>500</span>
            </div>
          </div>

          {/* Keyword Count */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Keyword Count</h3>
                <p className="text-[11px] text-muted-foreground">
                  Sorted by relevance (Adobe Stock caps CSV exports at 49)
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-primary w-10 text-right">
                {meta.keywordCount}
              </span>
            </div>
            <Slider
              min={5}
              max={50}
              step={1}
              value={[meta.keywordCount]}
              onValueChange={([val]) => updateMetadataQuick({ keywordCount: val })}
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>5</span>
              <span>25</span>
              <span>48</span>
              <span>50</span>
            </div>
          </div>

          {/* Keyword Format Segmented Control */}
          <div className="space-y-2 pt-1 border-t border-border/60">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Keyword Format</h3>
              <Badge variant="secondary" className="text-[10px] font-mono">
                Provider: {settings.api.activeProvider}
              </Badge>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: "single", label: "Single" },
                  { id: "double", label: "Double" },
                  { id: "mixed", label: "Mixed" },
                  { id: "auto", label: "Auto" },
                ] as { id: KeywordFormat; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => updateMetadataQuick({ keywordFormat: opt.id })}
                  className={cn(
                    "py-2 rounded-lg border text-xs font-semibold transition-all",
                    meta.keywordFormat === opt.id
                      ? "bg-primary/15 border-primary text-primary"
                      : "bg-background border-border text-muted-foreground hover:text-foreground hover:border-border/80"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Footer Notes */}
      <div className="w-full max-w-5xl mt-5 text-center space-y-1.5">
        <p className="text-[11px] text-muted-foreground">
          Supported formats: JPG, JPEG, PNG, PSD, TIFF, EPS, AI, SVG, PDF (images/vectors) and MP4, MOV, MKV, AVI, WEBM (videos).
        </p>
        <p className="text-[11px] text-amber-400/90 inline-flex items-center gap-1.5 justify-center">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Notes: Avoid using non-ASCII characters in file names, as it may cause the app to crash.
        </p>
      </div>
    </main>
  );
}
