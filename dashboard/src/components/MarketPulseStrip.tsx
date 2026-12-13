"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { StockQuote } from "@/types/dashboard";
import { formatNumber, PULSE_LABELS } from "@/lib/format";

interface MarketPulseStripProps {
  quotes: StockQuote[];
  isLoading: boolean;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

export function MarketPulseStrip({
  quotes,
  isLoading,
  selectedSymbol,
  onSelectSymbol,
}: MarketPulseStripProps) {
  return (
    <div className="border-b border-sand bg-canvas">
      <div className="mx-auto flex max-w-[1440px] items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        <span className="shrink-0 pr-2 text-[11px] font-semibold uppercase tracking-wider text-slate">
          Market Pulse
        </span>

        {isLoading && quotes.length === 0 ? (
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-7 w-36 animate-pulse rounded-md border border-sand bg-surface"
              />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {quotes.map((q) => {
              const isPositive = q.change >= 0;
              const isSelected = q.symbol === selectedSymbol;
              const label = PULSE_LABELS[q.symbol] ?? q.symbol;

              return (
                <button
                  key={q.symbol}
                  type="button"
                  onClick={() => onSelectSymbol(q.symbol)}
                  className={`flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    isSelected
                      ? "border-accent bg-header text-header-fg"
                      : "border-sand bg-surface text-ink hover:border-slate/60"
                  }`}
                >
                  <span className="font-semibold tracking-tight">{label}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      isSelected ? "text-header-fg" : "text-ink"
                    }`}
                  >
                    {formatNumber(q.price, 2)}
                  </span>
                  <span
                    className={`inline-flex items-center font-mono tabular-nums font-semibold ${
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
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
