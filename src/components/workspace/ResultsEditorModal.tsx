import { useState } from "react";
import {
  X,
  Search,
  FileSpreadsheet,
  Tags,
  Save,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useAppStore } from "@/store/useAppStore";
import { api } from "@/lib/tauri";
import { ADOBE_STOCK_CATEGORIES } from "@/constants/marketplaces";
import type { GeneratedItem } from "@/types";

export function ResultsEditorModal() {
  const activeModal = useAppStore((s) => s.activeModal);
  const generatedItems = useAppStore((s) => s.generatedItems);
  const closeModal = useAppStore((s) => s.closeModal);
  const openModal = useAppStore((s) => s.openModal);
  const updateItemInline = useAppStore((s) => s.updateItemInline);
  const pushToast = useAppStore((s) => s.pushToast);

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newKeyword, setNewKeyword] = useState("");
  const [embedding, setEmbedding] = useState(false);

  const filtered = generatedItems.filter((it) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      it.fileName.toLowerCase().includes(q) ||
      it.title.toLowerCase().includes(q) ||
      it.keywords.some((k) => k.toLowerCase().includes(q))
    );
  });

  const activeItem: GeneratedItem | undefined =
    filtered.find((x) => x.id === selectedId) || filtered[0];

  const handlePatch = async (patch: Partial<GeneratedItem>) => {
    if (!activeItem) return;
    await updateItemInline({ ...activeItem, ...patch });
  };

  const handleAddKeyword = async () => {
    if (!activeItem || !newKeyword.trim()) return;
    const kw = newKeyword.trim().toLowerCase();
    if (!activeItem.keywords.includes(kw)) {
      await handlePatch({ keywords: [...activeItem.keywords, kw] });
    }
    setNewKeyword("");
  };

  const handleRemoveKeyword = async (kw: string) => {
    if (!activeItem) return;
    await handlePatch({ keywords: activeItem.keywords.filter((k) => k !== kw) });
  };

  const handleEmbedAll = async () => {
    const okItems = generatedItems.filter((i) => i.status === "success");
    if (okItems.length === 0) return;
    setEmbedding(true);
    try {
      const [ok, fail] = await api.embedItemsExiftool(okItems);
      pushToast(
        "ExifTool embed complete",
        `Embedded into ${ok} file(s), ${fail} failed.`,
        fail > 0 ? "warning" : "success"
      );
    } catch (e) {
      pushToast("Embed failed", String(e), "error");
    } finally {
      setEmbedding(false);
    }
  };

  return (
    <Dialog open={activeModal === "results_editor"} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent className="max-w-5xl h-[82vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Tags className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-bold">Generated Metadata Editor</h2>
            <Badge variant="default">{generatedItems.length} files</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleEmbedAll}
              disabled={embedding}
              className="text-xs gap-1.5"
            >
              {embedding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Embed via ExifTool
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
            <Button variant="ghost" size="icon" onClick={closeModal}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Body split */}
        <div className="flex-1 flex min-h-0">
          {/* File list */}
          <div className="w-72 border-r border-border flex flex-col bg-background/40">
            <div className="p-2.5 border-b border-border relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search filenames or tags..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-border/50">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left px-3 py-2.5 transition-colors ${
                    activeItem?.id === item.id
                      ? "bg-primary/15 border-l-2 border-primary"
                      : "hover:bg-secondary/50"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {item.status === "success" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    )}
                    <span className="text-xs font-mono truncate text-foreground">
                      {item.fileName}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {item.title || item.error || "No title"}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Detail editor */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {!activeItem ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No matching items found.
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-mono font-bold text-foreground">
                      {activeItem.fileName}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                      {activeItem.mediaKind.toUpperCase()}
                      {activeItem.width && activeItem.height
                        ? ` · ${activeItem.width}×${activeItem.height}`
                        : ""}
                      {activeItem.colorSpace ? ` · ${activeItem.colorSpace}` : ""}
                      {activeItem.providerUsed
                        ? ` · ${activeItem.providerUsed}/${activeItem.modelUsed}`
                        : ""}
                    </p>
                  </div>
                  <Badge variant={activeItem.status === "success" ? "success" : "destructive"}>
                    {activeItem.status}
                  </Badge>
                </div>

                {activeItem.error && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                    {activeItem.error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="font-semibold">Title</label>
                    <span className="font-mono text-muted-foreground">
                      {activeItem.title.length} chars
                    </span>
                  </div>
                  <Input
                    value={activeItem.title}
                    onChange={(e) => handlePatch({ title: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="font-semibold">Description</label>
                    <span className="font-mono text-muted-foreground">
                      {activeItem.description.length} chars
                    </span>
                  </div>
                  <Textarea
                    value={activeItem.description}
                    onChange={(e) => handlePatch({ description: e.target.value })}
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">Adobe Stock Category</label>
                    <select
                      value={activeItem.adobeCategoryId}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        const name =
                          ADOBE_STOCK_CATEGORIES.find((c) => c.id === id)?.name ||
                          "Graphic Resources";
                        handlePatch({ adobeCategoryId: id, adobeCategoryName: name });
                      }}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      {ADOBE_STOCK_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-around rounded-lg border border-border bg-card px-3 py-2">
                    <label className="flex items-center gap-2 text-xs">
                      <Switch
                        checked={activeItem.isEditorial}
                        onCheckedChange={(c) => handlePatch({ isEditorial: c })}
                      />
                      Editorial
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <Switch
                        checked={activeItem.isIllustration}
                        onCheckedChange={(c) => handlePatch({ isIllustration: c })}
                      />
                      Illustration
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold">
                      Keywords ({activeItem.keywords.length})
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={newKeyword}
                        onChange={(e) => setNewKeyword(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddKeyword()}
                        placeholder="Add keyword..."
                        className="h-7 w-40 text-xs"
                      />
                      <Button size="sm" variant="secondary" className="h-7 px-2" onClick={handleAddKeyword}>
                        <Plus className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-background/60 p-3 min-h-[90px]">
                    {activeItem.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary border border-border px-2.5 py-0.5 text-[11px]"
                      >
                        {kw}
                        <button
                          onClick={() => handleRemoveKeyword(kw)}
                          className="text-muted-foreground hover:text-red-400"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
