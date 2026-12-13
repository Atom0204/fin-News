"use client";

import { useEffect, useRef, useState } from "react";
import {
  Search,
  SlidersHorizontal,
  Plus,
  Check,
  Loader2,
  TrendingUp,
  Sun,
  Moon,
  Lock,
} from "lucide-react";
import { StockSearchResult } from "@/types/dashboard";

interface TopNavProps {
  onSelectSymbol: (symbol: string) => void;
  onAddToWatchlist: (symbol: string) => void;
  watchlist: string[];
  onOpenPreferences: () => void;
  isDark: boolean;
  onToggleDark: () => void;
  onLock: () => void;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

export function TopNav({
  onSelectSymbol,
  onAddToWatchlist,
  watchlist,
  onOpenPreferences,
  isDark,
  onToggleDark,
  onLock,
  apiFetch,
}: TopNavProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StockSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await apiFetch(
          `/api/stocks/search?q=${encodeURIComponent(trimmed)}`
        );
        if (res.ok) {
          const data = (await res.json()) as { results?: StockSearchResult[] };
          setResults(data.results ?? []);
          setIsOpen(true);
        }
      } catch {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, apiFetch]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (!value.trim()) {
      setResults([]);
      setIsSearching(false);
      setIsOpen(false);
    }
  };

  const handleSelect = (symbol: string) => {
    onSelectSymbol(symbol);
    setIsOpen(false);
    setQuery("");
  };

  return (
    <header className="sticky top-0 z-30 border-b-2 border-accent bg-header text-header-fg">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-fg">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-semibold tracking-tight text-header-fg">
              Kashy&apos;s Ledger
            </h1>
            <p className="hidden text-xs text-header-fg/70 sm:block">
              Financial Intelligence, Live Equities &amp; Research Briefs
            </p>
          </div>
        </div>

        {/* Search + Actions */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-xl">
          <div ref={containerRef} className="relative flex-1">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-header-fg/65" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => {
                  if (results.length > 0) setIsOpen(true);
                }}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Search stocks (AAPL, RELIANCE.NS, NVDA)..."
                aria-label="Search stocks by ticker or company name"
                className="w-full rounded-lg border border-header-border bg-header-control py-2 pl-9 pr-10 text-base text-header-fg placeholder:text-header-fg/55 focus:border-accent focus:outline-none sm:pr-14 sm:text-sm"
              />
              <div className="absolute right-2.5 flex items-center gap-1">
                {isSearching ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                ) : (
                  <kbd className="hidden rounded border border-header-border bg-header px-1.5 py-0.5 font-mono text-[10px] text-header-fg/75 sm:inline-block">
                    /
                  </kbd>
                )}
              </div>
            </div>

            {isOpen && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-sand bg-surface text-ink">
                {results.length === 0 ? (
                  <div className="px-4 py-3 text-sm text-slate">
                    No matching tickers found for &ldquo;{query}&rdquo;. Try adding{" "}
                    <span className="font-mono text-ink">.NS</span> for NSE stocks.
                  </div>
                ) : (
                  <ul className="max-h-80 divide-y divide-sand/70 overflow-y-auto">
                    {results.map((item) => {
                      const inWatchlist = watchlist.includes(item.symbol);
                      return (
                        <li
                          key={item.symbol}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-muted/60"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelect(item.symbol)}
                            className="flex min-w-0 flex-1 flex-col text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-ink">
                                {item.symbol}
                              </span>
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate">
                                {item.exchange || item.quoteType}
                              </span>
                            </div>
                            <span className="truncate text-xs text-slate">
                              {item.longname || item.shortname}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelect(item.symbol)}
                              className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
                            >
                              Analyze
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddToWatchlist(item.symbol)}
                              disabled={inWatchlist}
                              title={
                                inWatchlist ? "Already in Watchlist" : "Add to Watchlist"
                              }
                              className={`rounded-md border p-1.5 transition-colors ${inWatchlist
                                  ? "border-accent bg-accent-soft text-accent-soft-fg"
                                  : "border-sand bg-surface text-slate hover:border-ink hover:text-ink"
                                }`}
                            >
                              {inWatchlist ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Dark Mode Toggle */}
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-header-border bg-header-control p-2 text-header-fg transition-colors hover:border-accent hover:bg-accent hover:text-accent-fg"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Lock Dashboard */}
          <button
            type="button"
            onClick={onLock}
            aria-label="Lock dashboard"
            title="Lock dashboard"
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-header-border bg-header-control p-2 text-header-fg transition-colors hover:border-accent hover:bg-accent hover:text-accent-fg"
          >
            <Lock className="h-4 w-4" />
          </button>

          {/* Preferences */}
          <button
            type="button"
            onClick={onOpenPreferences}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-header-border bg-header-control px-3 py-2 text-sm font-medium text-header-fg transition-colors hover:border-accent hover:bg-accent hover:text-accent-fg"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Preferences</span>
          </button>
        </div>
      </div>
    </header>
  );
}
