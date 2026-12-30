import {
  Square,
  History,
  Settings,
  HelpCircle,
  User,
  Bell,
  AlertTriangle,
  FileStack,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/useAppStore";

export function TopBar() {
  const queuedFiles = useAppStore((s) => s.queuedFiles);
  const selectedFolderPath = useAppStore((s) => s.selectedFolderPath);
  const isGenerating = useAppStore((s) => s.isGenerating);
  const progress = useAppStore((s) => s.progress);
  const openModal = useAppStore((s) => s.openModal);
  const cancelGeneration = useAppStore((s) => s.cancelGeneration);

  const nonAsciiCount = queuedFiles.filter((f) => f.hasNonAscii).length;
  const folderLabel = selectedFolderPath
    ? selectedFolderPath.split(/[\\/]/).filter(Boolean).pop() || selectedFolderPath
    : "No Selection";

  return (
    <header className="h-12 shrink-0 border-b border-border bg-surface px-4 flex items-center justify-between gap-3">
      {/* Left: File count badge + selection status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5 mr-1">
          <div className="w-6 h-6 rounded-md bg-primary/15 border border-primary/40 flex items-center justify-center">
            <FileStack className="w-3.5 h-3.5 text-primary" />
          </div>
          <span className="text-sm font-bold tracking-tight text-foreground hidden sm:inline">
            GenMeta <span className="text-primary">Pro</span>
          </span>
        </div>

        <Badge variant={queuedFiles.length > 0 ? "default" : "secondary"} className="font-mono">
          {queuedFiles.length} {queuedFiles.length === 1 ? "File" : "Files"}
        </Badge>

        <span
          className="text-xs text-muted-foreground truncate max-w-[200px] md:max-w-[280px]"
          title={selectedFolderPath || "No folder or files selected"}
        >
          {isGenerating && progress
            ? `Processing ${progress.completed}/${progress.total}...`
            : folderLabel}
        </span>

        {nonAsciiCount > 0 && (
          <Badge variant="warning" className="hidden md:inline-flex">
            <AlertTriangle className="w-3 h-3" />
            {nonAsciiCount} non-ASCII
          </Badge>
        )}
      </div>

      {/* Right: Stop + Navigation Controls */}
      <div className="flex items-center gap-1.5">
        <Button
          variant="destructive"
          size="icon"
          onClick={() => cancelGeneration()}
          disabled={!isGenerating}
          title={isGenerating ? "Stop active generation batch" : "No active generation"}
          className="h-8 w-8"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
        </Button>

        <div className="w-px h-5 bg-border mx-1" />

        <Button
          variant="ghost"
          size="sm"
          onClick={() => openModal("history")}
          className="gap-1.5 text-xs"
        >
          <History className="w-3.5 h-3.5" />
          <span className="hidden md:inline">History</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => openModal("settings", "metadata")}
          className="gap-1.5 text-xs"
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Settings</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => openModal("help")}
          className="gap-1.5 text-xs"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Help</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => openModal("account")}
          className="gap-1.5 text-xs"
        >
          <User className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Account</span>
        </Button>

        <Button
          variant="pink"
          size="sm"
          onClick={() => openModal("notice")}
          className="gap-1.5 text-xs ml-0.5"
        >
          <Bell className="w-3.5 h-3.5" />
          Notice
        </Button>
      </div>
    </header>
  );
}
