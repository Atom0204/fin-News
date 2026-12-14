"use client";

import { useMemo, useState } from "react";
import {
  RefreshCw,
  ExternalLink,
  Sparkles,
  Search,
  AlertCircle,
} from "lucide-react";
import { FinancialNewsItem, InvestmentTopic } from "@/types/dashboard";
import { formatRelativeTime } from "@/lib/format";

interface NewsFeedProps {
  items: FinancialNewsItem[];
  preferredTopics: InvestmentTopic[];
  fetchedAt: string | null;
  aiEnhanced: boolean;
  warning?: string;
  statusNote?: string;
  sourcesSummary?: string;
  isLoading: boolean;
  onRefresh: () => void;
  onSelectTicker: (symbol: string) => void;
}

export function NewsFeed({
  items,
  preferredTopics,
  fetchedAt,
  aiEnhanced,
  warning,
  statusNote,
  sourcesSummary,
  isLoading,
  onRefresh,
  onSelectTicker,
}: NewsFeedProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [filterText, setFilterText] = useState<string>("");

  const categories = useMemo(() => {
    return ["All", ...preferredTopics];
  }, [preferredTopics]);

  const activeCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : "All";

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return items.filter((item) => {
      const catMatch =
        activeCategory === "All" || item.category === activeCategory;
      const textMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.aiSummary.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [items, activeCategory, filterText]);

  const sentimentBadge = (sentiment: FinancialNewsItem["sentiment"]) => {
    if (sentiment === "Bullish") {
      return "bg-gain-soft text-gain border-gain/30";
    }
    if (sentiment === "Bearish") {
      return "bg-loss-soft text-loss border-loss/30";
    }
    return "bg-muted text-slate border-sand";
  };

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-sand bg-surface">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-accent bg-header px-5 py-4 text-header-fg">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-xl font-semibold text-header-fg">
              Investment &amp; Market Briefs
            </h2>
            {aiEnhanced && (
              <span className="inline-flex items-center gap-1 rounded-full border border-header-border bg-header-control px-2 py-0.5 text-[11px] font-medium text-header-fg">
                <Sparkles className="h-3 w-3 text-accent" />
                Curated
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-header-fg/75">
            {fetchedAt
              ? `Last refreshed ${formatRelativeTime(fetchedAt)}`
              : "Pulling market headlines..."}
            {statusNote ? ` · ${statusNote}` : ""}
          </p>
          {sourcesSummary && (
            <p className="mt-0.5 font-mono text-[10px] text-header-fg/60">
              Sources: {sourcesSummary}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
          />
          <span>{isLoading ? "Refreshing..." : "Refresh News"}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 border-b border-sand bg-canvas/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                activeCategory === cat
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-sand bg-surface text-slate hover:border-slate hover:text-ink"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-52">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter headlines..."
            className="w-full rounded-lg border border-sand bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-slate/75 focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {warning && (
        <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-sand bg-muted px-3.5 py-2.5 text-xs text-ink">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" />
          <span>{warning}</span>
        </div>
      )}

      {/* News List */}
      <div className="divide-y divide-sand px-5">
        {isLoading && items.length === 0 ? (
          <div className="space-y-4 py-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="animate-pulse space-y-2">
                <div className="h-3 w-44 rounded bg-muted" />
                <div className="h-5 w-11/12 rounded bg-muted" />
                <div className="h-4 w-4/5 rounded bg-muted/80" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate">
            No stories match your current filters. Try clicking{" "}
            <button
              type="button"
              onClick={onRefresh}
              className="font-semibold text-accent-text underline"
            >
              Refresh News
            </button>{" "}
            or adjusting your Preferences.
          </div>
        ) : (
          filteredItems.map((item) => (
            <article key={item.id} className="group py-4">
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-semibold uppercase tracking-wide text-accent-text">
                  {item.source}
                </span>
                <span className="text-slate/50">•</span>
                <span className="rounded border border-sand bg-muted px-1.5 py-0.5 font-medium text-slate">
                  {item.region}
                </span>
                <span className="rounded border border-sand bg-muted px-1.5 py-0.5 font-medium text-ink">
                  {item.category}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-semibold ${sentimentBadge(
                    item.sentiment
                  )}`}
                >
                  {item.sentiment}
                </span>
                <span className="ml-auto font-mono text-slate">
                  {formatRelativeTime(item.publishedAt)}
                </span>
              </div>

              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 font-serif text-[17px] font-medium leading-snug text-ink transition-colors group-hover:text-accent-text"
              >
                <span>{item.title}</span>
                <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 opacity-50 transition-opacity group-hover:opacity-100" />
              </a>

              <p className="mt-1.5 text-sm leading-relaxed text-slate">
                {item.aiSummary}
              </p>

              {(item.investorTakeaway ||
                (item.relatedTickers && item.relatedTickers.length > 0)) && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  {item.investorTakeaway && (
                    <span className="rounded-md border border-sand bg-muted/70 px-2.5 py-1 text-xs font-medium text-ink">
                      Takeaway: {item.investorTakeaway}
                    </span>
                  )}
                  {item.relatedTickers && item.relatedTickers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.relatedTickers.map((ticker) => (
                        <button
                          key={ticker}
                          type="button"
                          onClick={() => onSelectTicker(ticker)}
                          className="rounded border border-accent/40 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-soft-fg transition-colors hover:bg-accent hover:text-accent-fg"
                        >
                          {ticker}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
