"use client";

import { RefreshCw, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { QuoteRefreshInterval, StockQuote } from "@/types/dashboard";
import { formatCurrency, formatRelativeTime } from "@/lib/format";

interface WatchlistPanelProps {
  watchlist: string[];
  quotes: StockQuote[];
  selectedSymbol: string;
  isLoading: boolean;
  lastUpdated: string | null;
  refreshSeconds: QuoteRefreshInterval;
  onSelectSymbol: (symbol: string) => void;
  onRefreshQuotes: () => void;
}

export function WatchlistPanel({
  watchlist,
  quotes,
  selectedSymbol,
  isLoading,
  lastUpdated,
  refreshSeconds,
  onSelectSymbol,
  onRefreshQuotes,
}: WatchlistPanelProps) {
  const quoteBySymbol = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));

  return (
    <section className="overflow-hidden rounded-2xl border border-sand bg-surface">
      <div className="flex items-center justify-between border-b-2 border-accent bg-header px-5 py-3.5 text-header-fg">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg font-semibold text-header-fg">
              Live Watchlist
            </h2>
            {refreshSeconds > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-header-border bg-header-control px-2 py-0.5 text-[10px] font-medium text-header-fg">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gain" />
                Live {refreshSeconds}s
              </span>
            )}
          </div>
          <p className="text-[11px] text-header-fg/70">
            {lastUpdated
              ? `Quotes synced ${formatRelativeTime(lastUpdated)}`
              : "Fetching live rates..."}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshQuotes}
          disabled={isLoading}
          title="Refresh live stock rates"
          className="inline-flex items-center gap-1.5 rounded-lg border border-header-border bg-header-control px-2.5 py-1.5 text-xs font-medium text-header-fg transition-colors hover:border-accent hover:bg-accent hover:text-accent-fg disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Rates</span>
        </button>
      </div>

      {watchlist.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-slate">
          Your watchlist is empty. Open Preferences or search above to add stocks.
        </div>
      ) : (
        <div className="grid grid-cols-1 bg-surface sm:grid-cols-2">
          {watchlist.map((sym) => {
            const q = quoteBySymbol.get(sym.toUpperCase());
            const isSelected = sym.toUpperCase() === selectedSymbol.toUpperCase();
            const isPositive = (q?.change ?? 0) >= 0;

            return (
              <button
                key={sym}
                type="button"
                onClick={() => onSelectSymbol(sym)}
                className={`flex items-center justify-between border-b border-sand px-4 py-3 text-left transition-colors sm:odd:border-r ${
                  isSelected
                    ? "bg-accent-soft border-l-3 border-l-accent"
                    : "bg-surface hover:bg-muted/50"
                }`}
              >
                <div className="flex min-w-0 flex-1 flex-col pr-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm font-semibold text-ink">
                      {sym}
                    </span>
                    {isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    )}
                  </div>
                  <span className="truncate text-[11px] text-slate">
                    {q?.name ?? "Loading..."}
                  </span>
                </div>

                <div className="flex shrink-0 flex-col items-end text-right">
                  <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                    {q ? formatCurrency(q.price, q.currency) : "—"}
                  </span>
                  {q ? (
                    <span
                      className={`inline-flex items-center font-mono text-[11px] font-semibold tabular-nums ${
                        isPositive ? "text-gain" : "text-loss"
                      }`}
                    >
                      {isPositive ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" />
                      )}
                      {isPositive ? "+" : ""}
                      {q.changePercent.toFixed(2)}%
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate">—</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
