"use client";

import { useCallback, useEffect, useState } from "react";
import { Newspaper, TrendingUp, LineChart } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { MarketPulseStrip } from "@/components/MarketPulseStrip";
import { NewsFeed } from "@/components/NewsFeed";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import { StockAnalysisPanel } from "@/components/StockAnalysisPanel";
import { PreferencesDrawer } from "@/components/PreferencesDrawer";
import { PinGateModal } from "@/components/PinGateModal";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from "@/lib/preferences";
import {
  ChartRange,
  DashboardPreferences,
  FinancialNewsItem,
  NewsApiResponse,
  StockAiAnalysis,
  StockDetailResponse,
  StockQuote,
} from "@/types/dashboard";

const PIN_SESSION_KEY = "aurelia_dashboard_pin";
const GEMINI_SESSION_KEY = "aurelia_gemini_key";
const THEME_STORAGE_KEY = "aurelia_theme";

export default function DashboardPage() {
  const [preferences, setPreferences] =
    useState<DashboardPreferences>(DEFAULT_PREFERENCES);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const [geminiConfiguredOnServer, setGeminiConfiguredOnServer] = useState(true);
  const [customGeminiKey, setCustomGeminiKey] = useState("");
  const [pinRequired, setPinRequired] = useState(false);
  const [pinValue, setPinValue] = useState<string>("");

  // Quotes state (Pulse + Watchlist)
  const [pulseQuotes, setPulseQuotes] = useState<StockQuote[]>([]);
  const [watchlistQuotes, setWatchlistQuotes] = useState<StockQuote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesUpdatedAt, setQuotesUpdatedAt] = useState<string | null>(null);

  // News state
  const [newsItems, setNewsItems] = useState<FinancialNewsItem[]>([]);
  const [newsFetchedAt, setNewsFetchedAt] = useState<string | null>(null);
  const [newsAiEnhanced, setNewsAiEnhanced] = useState(false);
  const [newsWarning, setNewsWarning] = useState<string | undefined>(undefined);
  const [newsStatusNote, setNewsStatusNote] = useState<string | undefined>(undefined);
  const [newsSourcesSummary, setNewsSourcesSummary] = useState<string | undefined>(undefined);
  const [newsLoading, setNewsLoading] = useState(false);

  // Mobile phone tab switcher (desktop shows all columns side-by-side)
  const [mobileTab, setMobileTab] = useState<"news" | "watchlist" | "analyze">("news");

  // Stock Analysis state
  const [selectedSymbol, setSelectedSymbol] = useState<string>("RELIANCE.NS");
  const [chartRange, setChartRange] = useState<ChartRange>("1M");
  const [stockDetail, setStockDetail] = useState<StockDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<StockAiAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const apiFetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (pinValue) {
        headers.set("x-dashboard-pin", pinValue);
      }
      if (customGeminiKey) {
        headers.set("x-gemini-api-key", customGeminiKey);
      }
      const res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        setPinRequired(true);
      }
      return res;
    },
    [pinValue, customGeminiKey]
  );

  // Initial load: preferences & health check (all state updates occur after async boundary)
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = loadPreferences();
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (storedTheme === "dark") {
        document.documentElement.classList.add("dark");
      }
      const storedPin = window.sessionStorage.getItem(PIN_SESSION_KEY) ?? "";
      const storedGeminiKey =
        window.sessionStorage.getItem(GEMINI_SESSION_KEY) ?? "";

      try {
        const res = await fetch("/api/health");
        const data = (await res.json()) as {
          geminiConfigured?: boolean;
          pinProtected?: boolean;
        };
        if (!active) return;

        setPreferences(saved);
        setIsDark(storedTheme === "dark");
        if (saved.watchlist.length > 0) {
          setSelectedSymbol(saved.watchlist[0]);
        }
        if (storedPin) {
          setPinValue(storedPin);
        }
        if (storedGeminiKey) {
          setCustomGeminiKey(storedGeminiKey);
        }
        setGeminiConfiguredOnServer(Boolean(data.geminiConfigured));

        if (data.pinProtected) {
          if (!storedPin) {
            setPinRequired(true);
          } else {
            const check = await fetch("/api/health", {
              method: "POST",
              headers: { "x-dashboard-pin": storedPin },
            });
            if (active && !check.ok) {
              setPinRequired(true);
            }
          }
        }
      } catch {
        if (!active) return;
        setPreferences(saved);
        setIsDark(storedTheme === "dark");
        if (saved.watchlist.length > 0) {
          setSelectedSymbol(saved.watchlist[0]);
        }
      } finally {
        if (active) setPrefsLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleUnlockPin = async (pin: string) => {
    const res = await fetch("/api/health", {
      method: "POST",
      headers: { "x-dashboard-pin": pin },
    });
    if (res.ok) {
      setPinValue(pin);
      window.sessionStorage.setItem(PIN_SESSION_KEY, pin);
      setPinRequired(false);
      return true;
    }
    return false;
  };

  // Fetch Pulse & Watchlist live quotes
  const fetchAllQuotes = useCallback(
    async (prefs: DashboardPreferences) => {
      if (pinRequired) return;
      const allSymbols = Array.from(
        new Set([...prefs.pulseIndices, ...prefs.watchlist])
      );
      if (allSymbols.length === 0) return;

      await Promise.resolve();
      setQuotesLoading(true);
      try {
        const res = await apiFetch(
          `/api/stocks/quote?symbols=${encodeURIComponent(allSymbols.join(","))}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          quotes: StockQuote[];
          fetchedAt: string;
        };
        const map = new Map(
          (data.quotes ?? []).map((q) => [q.symbol.toUpperCase(), q])
        );
        setPulseQuotes(
          prefs.pulseIndices
            .map((s) => map.get(s.toUpperCase()))
            .filter((q): q is StockQuote => Boolean(q))
        );
        setWatchlistQuotes(
          prefs.watchlist
            .map((s) => map.get(s.toUpperCase()))
            .filter((q): q is StockQuote => Boolean(q))
        );
        setQuotesUpdatedAt(data.fetchedAt);
      } finally {
        setQuotesLoading(false);
      }
    },
    [apiFetch, pinRequired]
  );

  // Fetch Financial News
  const fetchNews = useCallback(
    async (prefs: DashboardPreferences, forceRefresh: boolean) => {
      if (pinRequired) return;
      await Promise.resolve();
      setNewsLoading(true);
      try {
        const res = await apiFetch("/api/news", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferences: prefs, forceRefresh }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as NewsApiResponse;
        setNewsItems(data.items ?? []);
        setNewsFetchedAt(data.fetchedAt);
        setNewsAiEnhanced(Boolean(data.aiEnhanced));
        setNewsWarning(data.warning);
        setNewsStatusNote(data.statusNote);
        setNewsSourcesSummary(data.sourcesSummary);
      } finally {
        setNewsLoading(false);
      }
    },
    [apiFetch, pinRequired]
  );

  // Fetch selected stock detail
  const fetchDetail = useCallback(
    async (symbol: string, range: ChartRange) => {
      if (pinRequired || !symbol) return;
      await Promise.resolve();
      setDetailLoading(true);
      setDetailError(null);
      try {
        const res = await apiFetch(
          `/api/stocks/detail?symbol=${encodeURIComponent(symbol)}&range=${range}`
        );
        const data = await res.json();
        if (!res.ok) {
          setDetailError(data.error ?? "Unable to load stock detail.");
          setStockDetail(null);
        } else {
          setStockDetail(data as StockDetailResponse);
        }
      } catch {
        setDetailError("Network error while fetching stock chart & quote.");
      } finally {
        setDetailLoading(false);
      }
    },
    [apiFetch, pinRequired]
  );

  // Trigger initial data fetches once preferences & pin state settle
  useEffect(() => {
    if (!prefsLoaded || pinRequired) return;
    const id = setTimeout(() => {
      void fetchAllQuotes(preferences);
      void fetchNews(preferences, false);
    }, 0);
    return () => clearTimeout(id);
  }, [prefsLoaded, pinRequired, preferences, fetchAllQuotes, fetchNews]);

  // Auto-poll live quotes on configured interval
  useEffect(() => {
    if (!prefsLoaded || pinRequired || preferences.quoteRefreshSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      void fetchAllQuotes(preferences);
    }, preferences.quoteRefreshSeconds * 1000);
    return () => clearInterval(timer);
  }, [prefsLoaded, pinRequired, preferences, fetchAllQuotes]);

  // Fetch stock detail when selectedSymbol or chartRange changes
  useEffect(() => {
    if (!prefsLoaded || pinRequired || !selectedSymbol) return;
    const id = setTimeout(() => {
      void fetchDetail(selectedSymbol, chartRange);
    }, 0);
    return () => clearTimeout(id);
  }, [prefsLoaded, pinRequired, selectedSymbol, chartRange, fetchDetail]);

  const handleSelectSymbol = (symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    setSelectedSymbol(clean);
    setAnalysisError(null);
    setMobileTab("analyze");
  };

  const handleToggleWatchlist = (symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    const exists = preferences.watchlist.some(
      (s) => s.toUpperCase() === clean
    );
    const nextWatchlist = exists
      ? preferences.watchlist.filter((s) => s.toUpperCase() !== clean)
      : [...preferences.watchlist, clean];

    const updated = { ...preferences, watchlist: nextWatchlist };
    setPreferences(updated);
    savePreferences(updated);
  };

  const handleAddToWatchlist = (symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    if (preferences.watchlist.some((s) => s.toUpperCase() === clean)) return;
    const updated = {
      ...preferences,
      watchlist: [...preferences.watchlist, clean],
    };
    setPreferences(updated);
    savePreferences(updated);
  };

  const handleSavePreferences = (next: DashboardPreferences) => {
    setPreferences(next);
    savePreferences(next);
    void fetchNews(next, true);
    void fetchAllQuotes(next);
  };

  const handleRunAnalysis = async () => {
    if (!selectedSymbol) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await apiFetch("/api/stocks/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: selectedSymbol, range: chartRange }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalysisError(data.error ?? "Failed to generate stock analysis.");
      } else {
        setAiAnalysis(data as StockAiAnalysis);
      }
    } catch {
      setAnalysisError("Network error while contacting Gemini analysis endpoint.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveCustomGeminiKey = (key: string) => {
    setCustomGeminiKey(key);
    if (key) {
      window.sessionStorage.setItem(GEMINI_SESSION_KEY, key);
    } else {
      window.sessionStorage.removeItem(GEMINI_SESSION_KEY);
    }
  };

  const handleToggleDark = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  const inWatchlist = preferences.watchlist.some(
    (s) => s.toUpperCase() === selectedSymbol.toUpperCase()
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {pinRequired && <PinGateModal onUnlock={handleUnlockPin} />}

      <TopNav
        onSelectSymbol={handleSelectSymbol}
        onAddToWatchlist={handleAddToWatchlist}
        watchlist={preferences.watchlist}
        onOpenPreferences={() => setPrefsOpen(true)}
        isDark={isDark}
        onToggleDark={handleToggleDark}
        apiFetch={apiFetch}
      />

      <MarketPulseStrip
        quotes={pulseQuotes}
        isLoading={quotesLoading}
        selectedSymbol={selectedSymbol}
        onSelectSymbol={handleSelectSymbol}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column: Financial & Investment News */}
          <div
            className={`lg:col-span-7 ${
              mobileTab === "news" ? "block" : "hidden lg:block"
            }`}
          >
            <NewsFeed
              items={newsItems}
              fetchedAt={newsFetchedAt}
              aiEnhanced={newsAiEnhanced}
              warning={newsWarning}
              statusNote={newsStatusNote}
              sourcesSummary={newsSourcesSummary}
              isLoading={newsLoading}
              onRefresh={() => void fetchNews(preferences, true)}
              onSelectTicker={handleSelectSymbol}
            />
          </div>

          {/* Right Column: Live Watchlist + Stock Analysis */}
          <div
            className={`space-y-6 lg:col-span-5 ${
              mobileTab !== "news" ? "block" : "hidden lg:block"
            }`}
          >
            <div
              className={
                mobileTab === "watchlist" ? "block" : "hidden lg:block"
              }
            >
              <WatchlistPanel
                watchlist={preferences.watchlist}
                quotes={watchlistQuotes}
                selectedSymbol={selectedSymbol}
                isLoading={quotesLoading}
                lastUpdated={quotesUpdatedAt}
                refreshSeconds={preferences.quoteRefreshSeconds}
                onSelectSymbol={handleSelectSymbol}
                onRemoveSymbol={handleToggleWatchlist}
                onRefreshQuotes={() => void fetchAllQuotes(preferences)}
              />
            </div>

            <div
              className={mobileTab === "analyze" ? "block" : "hidden lg:block"}
            >
              <StockAnalysisPanel
                symbol={selectedSymbol}
                detail={stockDetail}
                range={chartRange}
                isLoadingDetail={detailLoading}
                detailError={detailError}
                analysis={aiAnalysis}
                isAnalyzing={analyzing}
                analysisError={analysisError}
                inWatchlist={inWatchlist}
                onRangeChange={setChartRange}
                onToggleWatchlist={handleToggleWatchlist}
                onRunAnalysis={handleRunAnalysis}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Navigation for Phones */}
      <nav
        aria-label="Mobile sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-accent bg-header/95 text-header-fg backdrop-blur-md lg:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-3">
          <button
            type="button"
            onClick={() => setMobileTab("news")}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              mobileTab === "news" ? "text-accent" : "text-header-fg/70"
            }`}
          >
            <Newspaper className="h-4 w-4" />
            <span>News</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("watchlist")}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              mobileTab === "watchlist" ? "text-accent" : "text-header-fg/70"
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            <span>Watchlist ({preferences.watchlist.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("analyze")}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              mobileTab === "analyze" ? "text-accent" : "text-header-fg/70"
            }`}
          >
            <LineChart className="h-4 w-4" />
            <span className="max-w-[96px] truncate font-mono text-[10px]">
              {selectedSymbol}
            </span>
          </button>
        </div>
      </nav>

      {prefsOpen && (
        <PreferencesDrawer
          isOpen={prefsOpen}
          preferences={preferences}
          geminiConfiguredOnServer={geminiConfiguredOnServer}
          customGeminiKey={customGeminiKey}
          onSaveCustomGeminiKey={handleSaveCustomGeminiKey}
          onClose={() => setPrefsOpen(false)}
          onSave={handleSavePreferences}
        />
      )}
    </div>
  );
}
