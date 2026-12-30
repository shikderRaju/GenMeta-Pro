import { HelpCircle, X, FileCheck2, AlertTriangle, Terminal } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";

export function HelpModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const closeModal = useAppStore((s) => s.closeModal);

  return (
    <Dialog open={activeModal === "help"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-2xl">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold">Help &amp; Documentation</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={closeModal}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4 max-h-[68vh] overflow-y-auto text-xs">
          <div className="rounded-xl border border-border bg-card p-4 space-y-2">
            <h3 className="font-bold flex items-center gap-2 text-foreground">
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
              Supported File Formats
            </h3>
            <ul className="space-y-1 text-muted-foreground font-mono text-[11px]">
              <li><strong className="text-foreground">Raster Images:</strong> .jpg, .jpeg, .png, .tiff, .tif, .bmp, .webp, .psd, .psb, .heic</li>
              <li><strong className="text-foreground">Vectors &amp; Docs:</strong> .eps, .ai, .svg, .ps, .pdf (Ghostscript + resvg)</li>
              <li><strong className="text-foreground">Videos:</strong> .mp4, .mov, .mkv, .avi, .wmv, .flv, .mpeg, .mpg, .webm, .gif</li>
              <li><strong className="text-foreground">Audio:</strong> .mp3, .wav, .aac, .flac, .ogg</li>
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 space-y-2">
            <h3 className="font-bold flex items-center gap-2 text-foreground">
              <Terminal className="w-4 h-4 text-primary" />
              Internal Bundled Engines
            </h3>
            <p className="text-muted-foreground leading-relaxed">
              GenMeta Pro ships with sidecar integration for <strong>Ghostscript</strong> (vector rasterization &amp; DSC bounding box inspection), <strong>ExifTool</strong> (IPTC/EXIF/XMP reading &amp; optional write-back), and <strong>FFmpeg / FFprobe</strong> (keyframe extraction &amp; stream metadata). Open <em>Settings → Vector &amp; Output</em> to test or repair bundled tools.
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5">
            <h3 className="font-bold flex items-center gap-2 text-amber-300">
              <AlertTriangle className="w-4 h-4" />
              Non-ASCII Filename Safety
            </h3>
            <p className="text-amber-200/90 leading-relaxed">
              Avoid emojis, Cyrillic, CJK, or accented characters in source filenames. Microstock CSV ingest tools and legacy PostScript parsers perform most reliably with plain ASCII letters, digits, hyphens, and underscores.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
