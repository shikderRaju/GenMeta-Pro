import { useState } from "react";
import {
  Plus,
  ExternalLink,
  Eye,
  EyeOff,
  Trash2,
  Pencil,
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { AI_PROVIDERS } from "@/constants/marketplaces";
import { api, openExternalUrl } from "@/lib/tauri";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import type { AiProviderId, AppSettings } from "@/types";

interface Props {
  draft: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function ApiConfigTab({ draft, onChange }: Props) {
  const apiKeys = useAppStore((s) => s.apiKeys);
  const refreshApiKeys = useAppStore((s) => s.refreshApiKeys);
  const pushToast = useAppStore((s) => s.pushToast);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newKey, setNewKey] = useState("");
  const [revealedMap, setRevealedMap] = useState<Record<string, string>>({});
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editKeyValue, setEditKeyValue] = useState("");
  const [loadingOllama, setLoadingOllama] = useState(false);

  const activeProvider = draft.api.activeProvider;
  const providerMeta =
    AI_PROVIDERS.find((p) => p.id === activeProvider) || AI_PROVIDERS[0];
  const providerKeys = apiKeys.filter((k) => k.provider === activeProvider);
  const currentModel =
    draft.api.models[activeProvider] || providerMeta.defaultModels[0] || "";

  const setProvider = (id: AiProviderId) => {
    onChange({
      ...draft,
      api: { ...draft.api, activeProvider: id },
    });
    setShowAddForm(false);
  };

  const setModel = (model: string) => {
    onChange({
      ...draft,
      api: {
        ...draft.api,
        models: { ...draft.api.models, [activeProvider]: model },
      },
    });
  };

  const handleAddKey = async () => {
    if (!newKey.trim()) {
      pushToast("API key required", "Paste a valid key string.", "warning");
      return;
    }
    try {
      await api.addApiKey(activeProvider, newLabel || `${providerMeta.name} Key`, newKey.trim());
      await refreshApiKeys();
      setNewLabel("");
      setNewKey("");
      setShowAddForm(false);
      pushToast("API key added", `Stored securely in SQLite for ${providerMeta.name}.`, "success");
    } catch (e) {
      pushToast("Failed to save key", String(e), "error");
    }
  };

  const toggleReveal = async (id: string) => {
    if (revealedMap[id]) {
      setRevealedMap((m) => {
        const copy = { ...m };
        delete copy[id];
        return copy;
      });
      return;
    }
    try {
      const raw = await api.revealApiKey(id);
      setRevealedMap((m) => ({ ...m, [id]: raw }));
    } catch (e) {
      pushToast("Could not reveal key", String(e), "error");
    }
  };

  const handleStartEdit = (id: string, label: string) => {
    setEditingKeyId(id);
    setEditLabel(label);
    setEditKeyValue("");
  };

  const handleSaveEdit = async (id: string, isActive: boolean) => {
    try {
      await api.updateApiKey(id, editLabel.trim() || "API Key", editKeyValue.trim() || null, isActive);
      await refreshApiKeys();
      setEditingKeyId(null);
      setEditKeyValue("");
      pushToast("API key updated", "Changes persisted to SQLite.", "success");
    } catch (e) {
      pushToast("Update failed", String(e), "error");
    }
  };

  const handleTestKey = async (id: string) => {
    setTestingId(id);
    try {
      const raw = id === "ollama-local" ? "" : await api.revealApiKey(id);
      await api.testApiKey(activeProvider, raw, currentModel, draft.api.ollamaBaseUrl);
      pushToast("Key verified", `${providerMeta.name} (${currentModel}) responded OK.`, "success");
    } catch (e) {
      pushToast("Key probe failed", String(e), "error");
    } finally {
      setTestingId(null);
    }
  };

  const handleRefreshOllama = async () => {
    setLoadingOllama(true);
    try {
      const models = await api.fetchOllamaModels(draft.api.ollamaBaseUrl);
      setOllamaModels(models);
      if (models.length > 0 && !models.includes(currentModel)) {
        setModel(models[0]);
      }
      pushToast("Ollama models loaded", `Found ${models.length} local model(s).`, "success");
    } catch (e) {
      pushToast("Ollama unreachable", String(e), "warning");
    } finally {
      setLoadingOllama(false);
    }
  };

  const availableModels =
    activeProvider === "ollama" && ollamaModels.length > 0
      ? ollamaModels
      : providerMeta.defaultModels;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">API Configuration</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Multi-provider vision &amp; SEO engine with automatic key rotation and failover on rate limits.
        </p>
      </div>

      {/* Provider selector pills */}
      <div className="flex flex-wrap gap-1.5">
        {AI_PROVIDERS.map((p) => {
          const count = apiKeys.filter((k) => k.provider === p.id && k.isActive).length;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setProvider(p.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5",
                activeProvider === p.id
                  ? "bg-primary/15 border-primary text-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {p.name}
              {p.requiresKey && count > 0 && (
                <span className="px-1.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-mono">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Keys Manager */}
      {providerMeta.requiresKey ? (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="text-xs font-bold text-foreground">
                {providerMeta.name} API Keys ({providerKeys.length})
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Automatic failover rotates to the next healthy key on HTTP 429, 401/403, or quota errors.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() => openExternalUrl(providerMeta.keyUrl)}
              >
                <ExternalLink className="w-3 h-3" />
                Get API Key
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() => setShowAddForm(!showAddForm)}
              >
                <Plus className="w-3.5 h-3.5" />
                Add API Key
              </Button>
            </div>
          </div>

          {showAddForm && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Label (e.g. Work Key 1)"
                  className="h-8 text-xs"
                />
                <Input
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder={providerMeta.keyPlaceholder}
                  className="h-8 text-xs font-mono sm:col-span-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
                <Button type="button" size="sm" className="h-7 text-xs" onClick={handleAddKey}>
                  Save Key
                </Button>
              </div>
            </div>
          )}

          {providerKeys.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No {providerMeta.name} API keys added yet. Click <strong>+ Add API Key</strong> to configure.
            </div>
          ) : (
            <div className="space-y-2">
              {providerKeys.map((k) => {
                const isCooling =
                  k.cooldownUntil && k.cooldownUntil > Math.floor(Date.now() / 1000);
                return (
                  <div
                    key={k.id}
                    className="rounded-lg border border-border bg-background/60 px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-foreground">{k.label}</span>
                        <Badge variant={isCooling ? "warning" : k.isActive ? "success" : "secondary"} className="text-[10px]">
                          {isCooling ? "Cooldown" : k.isActive ? "Active" : "Paused"}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {k.usageCount} calls
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-muted-foreground mt-0.5 truncate select-text">
                        {revealedMap[k.id] || k.maskedKey}
                      </p>
                      {k.lastError && (
                        <p className="text-[10px] text-red-400 truncate mt-0.5">{k.lastError}</p>
                      )}
                      {editingKeyId === k.id && (
                        <div className="mt-2 flex flex-col sm:flex-row gap-1.5">
                          <Input
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            placeholder="Label"
                            className="h-7 text-[11px] sm:w-36"
                          />
                          <Input
                            value={editKeyValue}
                            onChange={(e) => setEditKeyValue(e.target.value)}
                            placeholder="New key value (leave blank to keep)"
                            className="h-7 text-[11px] font-mono flex-1"
                          />
                          <Button type="button" size="sm" className="h-7 text-[11px] px-2.5" onClick={() => handleSaveEdit(k.id, k.isActive)}>
                            Save
                          </Button>
                          <Button type="button" variant="ghost" size="sm" className="h-7 text-[11px] px-2" onClick={() => setEditingKeyId(null)}>
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Switch
                        checked={k.isActive}
                        onCheckedChange={async (checked) => {
                          await api.updateApiKey(k.id, k.label, null, checked);
                          await refreshApiKeys();
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => toggleReveal(k.id)}
                        title={revealedMap[k.id] ? "Hide key" : "Reveal key"}
                      >
                        {revealedMap[k.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleStartEdit(k.id, k.label)}
                        title="Edit API key label or value"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={testingId === k.id}
                        onClick={() => handleTestKey(k.id)}
                        title="Test API key"
                      >
                        <CheckCircle2 className={cn("w-3.5 h-3.5", testingId === k.id && "animate-pulse text-primary")} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 hover:text-red-400"
                        onClick={async () => {
                          await api.deleteApiKey(k.id);
                          await refreshApiKeys();
                        }}
                        title="Delete key"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold">Ollama Local Endpoint</h4>
              <p className="text-[11px] text-muted-foreground">
                No API key required — connects directly to your local Ollama server.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={handleRefreshOllama}
              disabled={loadingOllama}
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loadingOllama && "animate-spin")} />
              Refresh Models
            </Button>
          </div>
          <div className="flex gap-2">
            <Input
              value={draft.api.ollamaBaseUrl}
              onChange={(e) =>
                onChange({ ...draft, api: { ...draft.api, ollamaBaseUrl: e.target.value } })
              }
              className="font-mono text-xs h-8"
              placeholder="http://127.0.0.1:11434"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 text-xs"
              onClick={() => handleTestKey("ollama-local")}
            >
              Test Local
            </Button>
          </div>
        </div>
      )}

      {/* Model / Version & Processing Speed */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Model / Version
            </h4>
            {activeProvider === "gemini" && (
              <div className="inline-flex rounded border border-border bg-background p-0.5">
                {(["v2", "v3"] as const).map((ver) => (
                  <button
                    key={ver}
                    type="button"
                    onClick={() => {
                      onChange({
                        ...draft,
                        api: {
                          ...draft.api,
                          geminiVersion: ver,
                          models: {
                            ...draft.api.models,
                            gemini: ver === "v3" ? "gemini-3-flash-preview" : "gemini-2.5-flash",
                          },
                        },
                      });
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-mono uppercase",
                      draft.api.geminiVersion === ver
                        ? "bg-primary text-white"
                        : "text-muted-foreground"
                    )}
                  >
                    {ver}
                  </button>
                ))}
              </div>
            )}
          </div>
          <select
            value={availableModels.includes(currentModel) ? currentModel : "__custom__"}
            onChange={(e) => {
              if (e.target.value !== "__custom__") setModel(e.target.value);
            }}
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-mono"
          >
            {availableModels.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
            {!availableModels.includes(currentModel) && (
              <option value="__custom__">Custom: {currentModel}</option>
            )}
          </select>
          <Input
            value={currentModel}
            onChange={(e) => setModel(e.target.value)}
            placeholder="Custom model ID..."
            className="h-8 text-xs font-mono"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Processing Speed
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {[
              { val: 1, title: "1x Standard", desc: "1 worker (safe rate limits)" },
              { val: 2, title: "2x Parallel", desc: "2 concurrent workers" },
            ].map((sp) => (
              <button
                key={sp.val}
                type="button"
                onClick={() =>
                  onChange({ ...draft, api: { ...draft.api, parallelSpeed: sp.val } })
                }
                className={cn(
                  "rounded-lg border p-2.5 text-left transition-colors",
                  draft.api.parallelSpeed === sp.val
                    ? "bg-primary/15 border-primary"
                    : "bg-background border-border"
                )}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Zap className="w-3.5 h-3.5 text-primary" />
                  {sp.title}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">{sp.desc}</p>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Keys remain local inside SQLite and are never transmitted to any telemetry server.
          </div>
        </div>
      </div>
    </div>
  );
}
