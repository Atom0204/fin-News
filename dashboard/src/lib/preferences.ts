import { DashboardPreferences, InvestmentTopic, MarketRegion } from "@/types/dashboard";

export const PREFERENCES_STORAGE_KEY = "aurelia_ledger_preferences_v1";

export const ALL_MARKETS: { value: MarketRegion; label: string; description: string }[] = [
  { value: "IN", label: "India (NSE / BSE)", description: "NIFTY, SENSEX, RBI & Indian equities" },
  { value: "US", label: "United States", description: "S&P 500, NASDAQ, Fed & US tech/earnings" },
  { value: "GLOBAL", label: "Global Macro", description: "Central banks, oil, gold & currencies" },
];

export const ALL_TOPICS: InvestmentTopic[] = [
  "Equities",
  "Macro & Rates",
  "Tech & AI",
  "Earnings",
  "Banking & Finance",
  "Commodities & Gold",
  "ETFs & Mutual Funds",
  "Crypto",
];

export const DEFAULT_PREFERENCES: DashboardPreferences = {
  markets: ["IN", "US", "GLOBAL"],
  topics: ["Equities", "Macro & Rates", "Tech & AI", "Earnings"],
  watchlist: ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "AAPL", "NVDA", "MSFT"],
  pulseIndices: ["^NSEI", "^BSESN", "^GSPC", "^IXIC", "GC=F", "INR=X"],
  newsLimit: 14,
  summaryDepth: "concise",
  quoteRefreshSeconds: 60,
  useAiNewsCuration: true,
};

export function loadPreferences(): DashboardPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<DashboardPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      markets: parsed.markets?.length ? parsed.markets : DEFAULT_PREFERENCES.markets,
      topics: parsed.topics?.length ? parsed.topics : DEFAULT_PREFERENCES.topics,
      watchlist: parsed.watchlist?.length ? parsed.watchlist : DEFAULT_PREFERENCES.watchlist,
      pulseIndices: parsed.pulseIndices?.length
        ? parsed.pulseIndices
        : DEFAULT_PREFERENCES.pulseIndices,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: DashboardPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
