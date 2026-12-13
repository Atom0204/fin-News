"use client";

import { useState } from "react";
import { X, Plus, RotateCcw, Download, Upload, Cloud, HardDrive, Loader2 } from "lucide-react";
import {
  DashboardPreferences,
  InvestmentTopic,
  MarketRegion,
  QuoteRefreshInterval,
} from "@/types/dashboard";
import {
  ALL_MARKETS,
  ALL_TOPICS,
  DEFAULT_PREFERENCES,
} from "@/lib/preferences";

interface PreferencesDrawerProps {
  isOpen: boolean;
  preferences: DashboardPreferences;
  geminiConfiguredOnServer: boolean;
  supabaseConfigured: boolean;
  customGeminiKey: string;
  onSaveCustomGeminiKey: (key: string) => void;
  onClose: () => void;
  onSave: (next: DashboardPreferences) => Promise<string | null>;
}

export function PreferencesDrawer({
  isOpen,
  preferences,
  geminiConfiguredOnServer,
  supabaseConfigured,
  customGeminiKey,
  onSaveCustomGeminiKey,
  onClose,
  onSave,
}: PreferencesDrawerProps) {
  const [draft, setDraft] = useState<DashboardPreferences>(preferences);
  const [keyDraft, setKeyDraft] = useState<string>(customGeminiKey);
  const [tickerInput, setTickerInput] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const toggleMarket = (market: MarketRegion) => {
    const exists = draft.markets.includes(market);
    if (exists && draft.markets.length === 1) return;
    setDraft({
      ...draft,
      markets: exists
        ? draft.markets.filter((m) => m !== market)
        : [...draft.markets, market],
    });
  };

  const toggleTopic = (topic: InvestmentTopic) => {
    const exists = draft.topics.includes(topic);
    if (exists && draft.topics.length === 1) return;
    setDraft({
      ...draft,
      topics: exists
        ? draft.topics.filter((t) => t !== topic)
        : [...draft.topics, topic],
    });
  };

  const addTicker = () => {
    const clean = tickerInput.trim().toUpperCase();
    if (!clean || draft.watchlist.includes(clean)) {
      setTickerInput("");
      return;
    }
    setDraft({
      ...draft,
      watchlist: [...draft.watchlist, clean],
    });
    setTickerInput("");
  };

  const removeTicker = (sym: string) => {
    setDraft({
      ...draft,
      watchlist: draft.watchlist.filter((s) => s !== sym),
    });
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kashys-ledger-preferences.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<DashboardPreferences>;
      setDraft({ ...DEFAULT_PREFERENCES, ...parsed });
    } catch {
      setImportError("Invalid preferences JSON file.");
    }
  };

  const handleApply = async () => {
    setSaveError(null);
    const pendingTicker = tickerInput.trim().toUpperCase();
    const finalDraft =
      pendingTicker && !draft.watchlist.includes(pendingTicker)
        ? { ...draft, watchlist: [...draft.watchlist, pendingTicker] }
        : draft;

    setIsSaving(true);
    onSaveCustomGeminiKey(keyDraft.trim());
    const err = await onSave(finalDraft);
    setIsSaving(false);

    if (err) {
      setSaveError(err);
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="flex h-full w-full max-w-md flex-col border-l border-sand bg-surface">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sand px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Dashboard Preferences
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate">
              {supabaseConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-gain" />
                  <span>Cloud sync active (Supabase)</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-accent-text" />
                  <span>Local browser storage only</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-sand p-1.5 text-slate hover:bg-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Markets */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate">
              Target Markets
            </h3>
            <div className="space-y-2">
              {ALL_MARKETS.map((m) => {
                const active = draft.markets.includes(m.value);
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => toggleMarket(m.value)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? "border-accent bg-accent-soft"
                        : "border-sand bg-canvas hover:border-slate"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-medium text-ink">{m.label}</div>
                      <div className="text-xs text-slate">{m.description}</div>
                    </div>
                    <span
                      className={`h-4 w-4 rounded-full border ${
                        active
                          ? "border-accent bg-accent"
                          : "border-sand bg-surface"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Investment Topics */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate">
              Investment Focus Topics
            </h3>
            <div className="flex flex-wrap gap-2">
              {ALL_TOPICS.map((topic) => {
                const active = draft.topics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-sand bg-canvas text-slate hover:text-ink"
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Watchlist */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate">
              Pinned Watchlist Tickers
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTicker();
                  }
                }}
                placeholder="e.g. INFY.NS or AMZN"
                className="flex-1 rounded-lg border border-sand bg-canvas px-3 py-1.5 font-mono text-xs text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={addTicker}
                className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {draft.watchlist.map((sym) => (
                <span
                  key={sym}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sand bg-canvas px-2.5 py-1 font-mono text-xs text-ink"
                >
                  {sym}
                  <button
                    type="button"
                    onClick={() => removeTicker(sym)}
                    className="text-slate hover:text-loss"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* AI & Refresh Settings */}
          <div className="space-y-4 rounded-xl border border-sand bg-canvas/70 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-ink">
                  Gemini News Curation
                </div>
                <div className="text-xs text-slate">
                  Rank, tag sentiment &amp; summarize stories
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.useAiNewsCuration}
                onChange={(e) =>
                  setDraft({ ...draft, useAiNewsCuration: e.target.checked })
                }
                className="h-4 w-4 accent-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                AI Summary Depth
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["concise", "detailed"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft({ ...draft, summaryDepth: mode })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold capitalize ${
                      draft.summaryDepth === mode
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-sand bg-surface text-slate"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Live Quote Auto-Refresh
              </label>
              <select
                value={draft.quoteRefreshSeconds}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    quoteRefreshSeconds: Number(e.target.value) as QuoteRefreshInterval,
                  })
                }
                className="w-full rounded-lg border border-sand bg-surface px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              >
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every 60 seconds</option>
                <option value={300}>Every 5 minutes</option>
                <option value={0}>Manual refresh only</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Google Gemini API Key{" "}
                <span className="font-normal text-slate">
                  {geminiConfiguredOnServer
                    ? "(Active on server via .env.local)"
                    : "(Session fallback if .env.local is empty)"}
                </span>
              </label>
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={
                  geminiConfiguredOnServer
                    ? "Using server GEMINI_API_KEY"
                    : "AIzaSy..."
                }
                className="w-full rounded-lg border border-sand bg-surface px-3 py-1.5 font-mono text-xs text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Max News Stories ({draft.newsLimit})
              </label>
              <input
                type="range"
                min={6}
                max={24}
                step={2}
                value={draft.newsLimit}
                onChange={(e) =>
                  setDraft({ ...draft, newsLimit: Number(e.target.value) })
                }
                className="w-full accent-accent"
              />
            </div>
          </div>

          {/* Portability */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-muted"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sand bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-muted">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                onChange={handleImport}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setDraft(DEFAULT_PREFERENCES)}
              className="ml-auto inline-flex items-center gap-1 text-xs text-slate hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
          {importError && <p className="text-xs text-loss">{importError}</p>}
        </div>

        {/* Footer */}
        <div className="border-t border-sand px-5 py-3.5">
          {saveError && (
            <p className="mb-2.5 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-xs text-loss">
              {saveError}
            </p>
          )}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-sand bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-muted disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isSaving ? "Saving..." : "Save & Apply"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
