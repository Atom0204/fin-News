"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Newspaper, TrendingUp, LineChart, StickyNote, Lock } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { MarketPulseStrip } from "@/components/MarketPulseStrip";
import { NewsFeed } from "@/components/NewsFeed";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import { StockAnalysisPanel } from "@/components/StockAnalysisPanel";
import { NotesPanel } from "@/components/NotesPanel";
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
const LOCAL_LOCK_PIN_KEY = "aurelia_local_lock_pin";
const LOCAL_LOCKED_STATE_KEY = "aurelia_local_locked";
const GEMINI_SESSION_KEY = "aurelia_gemini_key";
const THEME_STORAGE_KEY = "aurelia_theme";
const NEWS_CACHE_KEY = "aurelia_news_cache_v1";

function getNewsCacheKey(prefs: DashboardPreferences): string {
  return JSON.stringify({
    markets: prefs.markets,
    topics: prefs.topics,
    watchlist: prefs.watchlist,
    newsLimit: prefs.newsLimit,
    summaryDepth: prefs.summaryDepth,
    useAiNewsCuration: prefs.useAiNewsCuration,
  });
}

export default function DashboardPage() {
  const [preferences, setPreferences] =
    useState<DashboardPreferences>(DEFAULT_PREFERENCES);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const [geminiConfiguredOnServer, setGeminiConfiguredOnServer] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [customGeminiKey, setCustomGeminiKey] = useState("");
  const [pinProtectedOnServer, setPinProtectedOnServer] = useState(false);
  const [isSettingLocalPin, setIsSettingLocalPin] = useState(false);
  const [pinRequired, setPinRequired] = useState(false);
  const [pinValue, setPinValue] = useState<string>("");
  const cloudHydratedRef = useRef(false);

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

  // Tab switchers: desktop left column & mobile bottom navigation
  const [desktopLeftTab, setDesktopLeftTab] = useState<"news" | "notes">("news");
  const [mobileTab, setMobileTab] = useState<"news" | "watchlist" | "analyze" | "notes">("news");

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
      const res = await fetch(input, {
        cache: "no-store",
        ...init,
        headers,
      });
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
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as {
          geminiConfigured?: boolean;
          pinProtected?: boolean;
          supabaseConfigured?: boolean;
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
        setPinProtectedOnServer(Boolean(data.pinProtected));
        const hasSupabase = Boolean(data.supabaseConfigured);
        setSupabaseConfigured(hasSupabase);
        if (!hasSupabase) {
          setCloudReady(true);
        }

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
        } else if (
          window.sessionStorage.getItem(LOCAL_LOCKED_STATE_KEY) === "1" &&
          window.localStorage.getItem(LOCAL_LOCK_PIN_KEY)
        ) {
          setPinRequired(true);
        }
      } catch {
        if (!active) return;
        setPreferences(saved);
        setIsDark(storedTheme === "dark");
        if (saved.watchlist.length > 0) {
          setSelectedSymbol(saved.watchlist[0]);
        }
        setCloudReady(true);
      } finally {
        if (active) setPrefsLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleUnlockPin = async (pin: string) => {
    if (pinProtectedOnServer) {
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
    }

    if (isSettingLocalPin) {
      window.localStorage.setItem(LOCAL_LOCK_PIN_KEY, pin);
      window.sessionStorage.setItem(LOCAL_LOCKED_STATE_KEY, "1");
      setIsSettingLocalPin(false);
      setPinRequired(true);
      return true;
    }

    const savedLocalPin = window.localStorage.getItem(LOCAL_LOCK_PIN_KEY);
    if (savedLocalPin && pin === savedLocalPin) {
      window.sessionStorage.removeItem(LOCAL_LOCKED_STATE_KEY);
      setPinRequired(false);
      return true;
    }
    return false;
  };

  const handleLockDashboard = () => {
    setPrefsOpen(false);
    cloudHydratedRef.current = false;
    setCloudReady(false);
    if (pinProtectedOnServer) {
      setPinValue("");
      window.sessionStorage.removeItem(PIN_SESSION_KEY);
      setIsSettingLocalPin(false);
      setPinRequired(true);
      return;
    }

    const savedLocalPin = window.localStorage.getItem(LOCAL_LOCK_PIN_KEY);
    if (savedLocalPin) {
      window.sessionStorage.setItem(LOCAL_LOCKED_STATE_KEY, "1");
      setIsSettingLocalPin(false);
      setPinRequired(true);
    } else {
      setIsSettingLocalPin(true);
      setPinRequired(true);
    }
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

  // Fetch Financial News (hydrates from localStorage immediately on initial load)
  const fetchNews = useCallback(
    async (prefs: DashboardPreferences, forceRefresh: boolean) => {
      if (pinRequired) return;
      await Promise.resolve();
      const prefsKey = getNewsCacheKey(prefs);

      if (!forceRefresh) {
        try {
          const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
          if (raw) {
            const cached = JSON.parse(raw) as {
              key?: string;
              savedAt?: number;
              payload?: NewsApiResponse;
            };
            if (
              cached.key === prefsKey &&
              cached.payload?.items?.length &&
              typeof cached.savedAt === "number" &&
              Date.now() - cached.savedAt < 30 * 60 * 1000
            ) {
              setNewsItems(cached.payload.items);
              setNewsFetchedAt(cached.payload.fetchedAt);
              setNewsAiEnhanced(Boolean(cached.payload.aiEnhanced));
              setNewsWarning(cached.payload.warning);
              setNewsSourcesSummary(cached.payload.sourcesSummary);
            }
          }
        } catch {
          // Ignore malformed local cache
        }
      }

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

        try {
          window.localStorage.setItem(
            NEWS_CACHE_KEY,
            JSON.stringify({
              key: prefsKey,
              savedAt: Date.now(),
              payload: data,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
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

  const persistPreferencesToCloud = useCallback(
    async (
      nextPrefs: DashboardPreferences,
      nextDark: boolean
    ): Promise<string | null> => {
      if (!supabaseConfigured || pinRequired) return null;
      try {
        const res = await apiFetch("/api/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            preferences: nextPrefs,
            theme: nextDark ? "dark" : "light",
          }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          return data.error ?? `Failed to save preferences (${res.status}).`;
        }
        return null;
      } catch {
        return "Network error while saving preferences to Supabase.";
      }
    },
    [apiFetch, pinRequired, supabaseConfigured]
  );

  // Hydrate cloud preferences & theme once unlocked
  useEffect(() => {
    if (!prefsLoaded || pinRequired || !supabaseConfigured || cloudHydratedRef.current) {
      return;
    }
    cloudHydratedRef.current = true;

    (async () => {
      try {
        const res = await apiFetch("/api/preferences");
        if (!res.ok) return;
        const data = (await res.json()) as {
          persistedInCloud?: boolean;
          preferences?: DashboardPreferences | null;
          theme?: "light" | "dark" | null;
        };
        if (!data.persistedInCloud) return;

        if (data.preferences) {
          setPreferences(data.preferences);
          savePreferences(data.preferences);
          if (data.preferences.watchlist.length > 0) {
            setSelectedSymbol(data.preferences.watchlist[0]);
          }
        } else {
          await persistPreferencesToCloud(preferences, isDark);
        }

        if (data.theme) {
          const dark = data.theme === "dark";
          setIsDark(dark);
          document.documentElement.classList.toggle("dark", dark);
          window.localStorage.setItem(THEME_STORAGE_KEY, data.theme);
        }
      } catch {
        // Ignore transient network errors on startup
      } finally {
        setCloudReady(true);
      }
    })();
  }, [
    prefsLoaded,
    pinRequired,
    supabaseConfigured,
    apiFetch,
    preferences,
    isDark,
    persistPreferencesToCloud,
  ]);

  // Trigger initial data fetches once preferences, pin state, and cloud sync settle
  useEffect(() => {
    if (!prefsLoaded || pinRequired || !cloudReady) return;
    const id = setTimeout(() => {
      void fetchAllQuotes(preferences);
      void fetchNews(preferences, false);
    }, 0);
    return () => clearTimeout(id);
  }, [prefsLoaded, pinRequired, cloudReady, preferences, fetchAllQuotes, fetchNews]);

  // Auto-poll live quotes on configured interval
  useEffect(() => {
    if (
      !prefsLoaded ||
      pinRequired ||
      !cloudReady ||
      preferences.quoteRefreshSeconds <= 0
    ) {
      return;
    }
    const timer = setInterval(() => {
      void fetchAllQuotes(preferences);
    }, preferences.quoteRefreshSeconds * 1000);
    return () => clearInterval(timer);
  }, [prefsLoaded, pinRequired, cloudReady, preferences, fetchAllQuotes]);

  // Fetch stock detail when selectedSymbol or chartRange changes
  useEffect(() => {
    if (!prefsLoaded || pinRequired || !cloudReady || !selectedSymbol) return;
    const id = setTimeout(() => {
      void fetchDetail(selectedSymbol, chartRange);
    }, 0);
    return () => clearTimeout(id);
  }, [prefsLoaded, pinRequired, cloudReady, selectedSymbol, chartRange, fetchDetail]);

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
    void persistPreferencesToCloud(updated, isDark);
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
    void persistPreferencesToCloud(updated, isDark);
  };

  const handleSavePreferences = async (
    next: DashboardPreferences
  ): Promise<string | null> => {
    setPreferences(next);
    savePreferences(next);
    if (
      next.watchlist.length > 0 &&
      !next.watchlist.some((s) => s.toUpperCase() === selectedSymbol.toUpperCase())
    ) {
      setSelectedSymbol(next.watchlist[0]);
    }
    const err = await persistPreferencesToCloud(next, isDark);
    void fetchNews(next, true);
    void fetchAllQuotes(next);
    return err;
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
    void persistPreferencesToCloud(preferences, next);
  };

  const inWatchlist = preferences.watchlist.some(
    (s) => s.toUpperCase() === selectedSymbol.toUpperCase()
  );

  if (!prefsLoaded) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-ink">
        <div className="flex items-center gap-3 rounded-xl border border-sand bg-surface px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-header text-header-fg">
            <Lock className="h-4 w-4 text-accent" />
          </div>
          <div>
            <div className="font-serif text-base font-semibold text-ink">
              Kashy&apos;s Ledger
            </div>
            <div className="text-xs text-slate">Verifying access...</div>
          </div>
        </div>
      </div>
    );
  }

  if (pinRequired) {
    return (
      <PinGateModal
        key={isSettingLocalPin ? "setup" : "unlock"}
        isSettingLocalPin={isSettingLocalPin}
        onUnlock={handleUnlockPin}
        onCancelSetup={() => {
          setIsSettingLocalPin(false);
          setPinRequired(false);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">

      <TopNav
        onSelectSymbol={handleSelectSymbol}
        onAddToWatchlist={handleAddToWatchlist}
        watchlist={preferences.watchlist}
        onOpenPreferences={() => setPrefsOpen(true)}
        isDark={isDark}
        onToggleDark={handleToggleDark}
        onLock={handleLockDashboard}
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
          {/* Left Column: Financial & Investment News or Quick Notes */}
          <div
            className={`lg:col-span-7 ${
              mobileTab === "news" || mobileTab === "notes"
                ? "block"
                : "hidden lg:block"
            }`}
          >
            {/* Desktop section switcher */}
            <div className="mb-3 hidden items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={() => setDesktopLeftTab("news")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  desktopLeftTab === "news"
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-sand bg-surface text-slate hover:text-ink"
                }`}
              >
                <Newspaper className="h-3.5 w-3.5" />
                <span>Market Briefs</span>
              </button>
              <button
                type="button"
                onClick={() => setDesktopLeftTab("notes")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  desktopLeftTab === "notes"
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-sand bg-surface text-slate hover:text-ink"
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" />
                <span>Quick Notes &amp; Clippings</span>
              </button>
            </div>

            <div
              className={
                mobileTab === "news"
                  ? desktopLeftTab === "news"
                    ? "block"
                    : "block lg:hidden"
                  : desktopLeftTab === "news"
                    ? "hidden lg:block"
                    : "hidden"
              }
            >
              <NewsFeed
                items={newsItems}
                preferredTopics={preferences.topics}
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

            <div
              className={
                mobileTab === "notes"
                  ? desktopLeftTab === "notes"
                    ? "block"
                    : "block lg:hidden"
                  : desktopLeftTab === "notes"
                    ? "hidden lg:block"
                    : "hidden"
              }
            >
              <NotesPanel
                supabaseConfigured={supabaseConfigured}
                isUnlocked={prefsLoaded && !pinRequired}
                apiFetch={apiFetch}
              />
            </div>
          </div>

          {/* Right Column: Live Watchlist + Stock Analysis */}
          <div
            className={`space-y-6 lg:col-span-5 ${
              mobileTab === "watchlist" || mobileTab === "analyze"
                ? "block"
                : "hidden lg:block"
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
        className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-accent bg-header text-header-fg lg:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4">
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
            <span>Watchlist</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("analyze")}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              mobileTab === "analyze" ? "text-accent" : "text-header-fg/70"
            }`}
          >
            <LineChart className="h-4 w-4" />
            <span className="max-w-[76px] truncate font-mono text-[10px]">
              {selectedSymbol}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("notes")}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
              mobileTab === "notes" ? "text-accent" : "text-header-fg/70"
            }`}
          >
            <StickyNote className="h-4 w-4" />
            <span>Notes</span>
          </button>
        </div>
      </nav>

      {prefsOpen && (
        <PreferencesDrawer
          isOpen={prefsOpen}
          preferences={preferences}
          geminiConfiguredOnServer={geminiConfiguredOnServer}
          supabaseConfigured={supabaseConfigured}
          customGeminiKey={customGeminiKey}
          onSaveCustomGeminiKey={handleSaveCustomGeminiKey}
          onClose={() => setPrefsOpen(false)}
          onSave={handleSavePreferences}
        />
      )}
    </div>
  );
}
