"use client";

import {
  Sparkles,
  Plus,
  Check,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import {
  ChartRange,
  StockAiAnalysis,
  StockDetailResponse,
} from "@/types/dashboard";
import {
  formatCompactNumber,
  formatCurrency,
  formatNumber,
  formatRelativeTime,
} from "@/lib/format";
import { StockChart } from "./StockChart";

interface StockAnalysisPanelProps {
  symbol: string;
  detail: StockDetailResponse | null;
  range: ChartRange;
  isLoadingDetail: boolean;
  detailError: string | null;
  analysis: StockAiAnalysis | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  inWatchlist: boolean;
  onRangeChange: (range: ChartRange) => void;
  onToggleWatchlist: (symbol: string) => void;
  onRunAnalysis: () => void;
}

export function StockAnalysisPanel({
  symbol,
  detail,
  range,
  isLoadingDetail,
  detailError,
  analysis,
  isAnalyzing,
  analysisError,
  inWatchlist,
  onRangeChange,
  onToggleWatchlist,
  onRunAnalysis,
}: StockAnalysisPanelProps) {
  const quote = detail?.quote;
  const isPositive = (quote?.change ?? 0) >= 0;

  const stanceBadge = (stance: StockAiAnalysis["stance"]) => {
    if (stance === "Constructive") {
      return "border-gain/25 bg-gain-soft text-gain";
    }
    if (stance === "Cautious") {
      return "border-loss/25 bg-loss-soft text-loss";
    }
    return "border-sand bg-muted text-ink";
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-sand bg-surface">
      {/* Header Hero Banner */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b-2 border-accent bg-header p-5 text-header-fg">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-xl font-semibold text-header-fg">
              {quote?.name ?? symbol}
            </h2>
            <span className="rounded border border-header-border bg-header-control px-2 py-0.5 font-mono text-xs font-semibold text-header-fg">
              {symbol}
            </span>
            {quote?.exchange && (
              <span className="rounded bg-header-control px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-header-fg/85">
                {quote.exchange}
              </span>
            )}
          </div>

          {quote ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <span className="font-mono text-2xl font-semibold tabular-nums text-header-fg">
                {formatCurrency(quote.price, quote.currency)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                  isPositive
                    ? "bg-gain-soft text-gain"
                    : "bg-loss-soft text-loss"
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {isPositive ? "+" : ""}
                {formatNumber(quote.change, 2)} ({isPositive ? "+" : ""}
                {quote.changePercent.toFixed(2)}%)
              </span>
              <span className="text-[11px] uppercase tracking-wide text-header-fg/70">
                {quote.marketState}
              </span>
            </div>
          ) : isLoadingDetail ? (
            <div className="mt-2 h-8 w-48 animate-pulse rounded bg-header-control" />
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onToggleWatchlist(symbol)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            inWatchlist
              ? "border-accent bg-accent text-accent-fg"
              : "border-header-border bg-header-control text-header-fg hover:border-accent"
          }`}
        >
          {inWatchlist ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>In Watchlist</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Watchlist</span>
            </>
          )}
        </button>
      </div>

      <div className="px-5 pb-5">
      {detailError && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-loss/30 bg-loss-soft px-3.5 py-2.5 text-xs text-loss">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{detailError}</span>
        </div>
      )}

      {/* Interactive Price Chart */}
      <StockChart
        points={detail?.history ?? []}
        previousClose={quote?.previousClose ?? 0}
        currency={quote?.currency ?? "USD"}
        range={range}
        onRangeChange={onRangeChange}
        isLoading={isLoadingDetail}
      />

      {/* Fundamentals Grid */}
      {quote && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            {
              label: "Market Cap",
              value: formatCompactNumber(quote.marketCap, quote.currency),
            },
            {
              label: "P/E (TTM)",
              value: quote.trailingPE ? quote.trailingPE.toFixed(2) : "—",
            },
            {
              label: "Fwd P/E",
              value: quote.forwardPE ? quote.forwardPE.toFixed(2) : "—",
            },
            {
              label: "EPS (TTM)",
              value: quote.eps ? formatCurrency(quote.eps, quote.currency) : "—",
            },
            {
              label: "Day Range",
              value:
                quote.dayLow && quote.dayHigh
                  ? `${formatNumber(quote.dayLow, 1)} – ${formatNumber(quote.dayHigh, 1)}`
                  : "—",
            },
            {
              label: "52W Range",
              value:
                quote.fiftyTwoWeekLow && quote.fiftyTwoWeekHigh
                  ? `${formatNumber(quote.fiftyTwoWeekLow, 1)} – ${formatNumber(quote.fiftyTwoWeekHigh, 1)}`
                  : "—",
            },
            {
              label: "Volume",
              value: formatCompactNumber(quote.volume),
            },
            {
              label: "Div Yield / Beta",
              value: `${quote.dividendYield !== null ? `${quote.dividendYield.toFixed(2)}%` : "—"} / ${
                quote.beta !== null ? quote.beta.toFixed(2) : "—"
              }`,
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-sand bg-canvas/60 px-3 py-2"
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate">
                {metric.label}
              </div>
              <div className="mt-0.5 break-words font-mono text-[11px] font-semibold leading-snug tabular-nums text-ink sm:text-xs">
                {metric.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Gemini AI Research Brief */}
      <div className="mt-5 rounded-xl border border-sand bg-canvas/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent-text" />
            <h3 className="font-serif text-base font-semibold text-ink">
              Gemini Equity Brief
            </h3>
          </div>

          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={isAnalyzing || !quote}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {analysis && analysis.symbol === symbol
                    ? "Refresh Brief"
                    : "Analyze Stock"}
                </span>
              </>
            )}
          </button>
        </div>

        {analysisError && (
          <div className="mt-3 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-xs text-loss">
            {analysisError}
          </div>
        )}

        {!analysis || analysis.symbol !== symbol ? (
          <p className="mt-2.5 text-xs leading-relaxed text-slate">
            Click <strong className="text-ink">Analyze Stock</strong> to synthesize live
            price action, valuation ratios, and recent company news into a structured
            bull/bear research note using Google Gemini.
          </p>
        ) : (
          <div className="mt-3 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stanceBadge(
                  analysis.stance
                )}`}
              >
                {analysis.stance} Stance
              </span>
              <span className="text-[11px] text-slate">
                Generated {formatRelativeTime(analysis.generatedAt)}
              </span>
            </div>

            <p className="font-serif text-sm font-medium leading-snug text-ink">
              {analysis.headlineThesis}
            </p>

            <p className="text-xs leading-relaxed text-slate">
              {analysis.businessSummary}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-gain/20 bg-surface p-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gain">
                  Bull Case
                </div>
                <ul className="space-y-1.5 text-xs text-ink">
                  {analysis.bullCase.map((pt, i) => (
                    <li key={i} className="flex gap-1.5">
                      <span className="text-gain">+</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-loss/20 bg-surface p-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-loss">
                  Bear Case
                </div>
                <ul className="space-y-1.5 text-xs text-ink">
                  {analysis.bearCase.map((pt, i) => (
                    <li key={i} className="flex gap-1.5">
                      <span className="text-loss">−</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-lg border border-sand bg-surface p-3">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate">
                Valuation &amp; Catalysts
              </div>
              <p className="text-xs leading-relaxed text-ink">
                {analysis.valuationContext}
              </p>
              {analysis.catalystsToWatch.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {analysis.catalystsToWatch.map((cat, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-sand bg-canvas px-2 py-0.5 text-[11px] text-slate"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[10px] text-slate/80">
              AI-generated research summary for informational purposes only; not
              investment advice.
            </p>
          </div>
        )}
      </div>

      {/* Company Headlines */}
      {detail && detail.companyNews.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate">
            Recent {symbol} Headlines
          </h4>
          <ul className="divide-y divide-sand/70 rounded-xl border border-sand bg-canvas/40">
            {detail.companyNews.map((item, idx) => (
              <li key={idx} className="px-3.5 py-2.5">
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 text-xs font-medium text-ink hover:text-accent-text"
                >
                  <span className="leading-snug">{item.title}</span>
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-40 group-hover:opacity-100" />
                </a>
                <div className="mt-0.5 text-[10px] text-slate">
                  {item.publisher} • {formatRelativeTime(item.publishedAt)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      </div>
    </section>
  );
}
