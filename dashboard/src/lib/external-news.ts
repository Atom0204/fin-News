import { DashboardPreferences, MarketRegion } from "@/types/dashboard";
import type { RawNewsArticle } from "./news-sources";

const YAHOO_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
};

function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 56);
}

// ============================================================================
// Quota-Guarded Marketaux Client (Free Plan: 25 req/day, 3 articles/req)
// ============================================================================
const MARKETAUX_DAILY_CAP = 20; // Reserve 5 req/day safety margin
const MARKETAUX_AUTO_COOLDOWN_MS = 60 * 60 * 1000; // 60 mins on normal loads
const MARKETAUX_MANUAL_COOLDOWN_MS = 30 * 60 * 1000; // 30 mins on manual refresh

interface ProviderState {
  dayKey: string;
  callsToday: number;
  lastFetchedAt: number;
  pageCursor: number;
  articles: RawNewsArticle[];
}

const marketauxState: ProviderState = {
  dayKey: "",
  callsToday: 0,
  lastFetchedAt: 0,
  pageCursor: 1,
  articles: [],
};

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function resetIfNewDay(state: ProviderState) {
  const today = getTodayKey();
  if (state.dayKey !== today) {
    state.dayKey = today;
    state.callsToday = 0;
    state.pageCursor = 1;
    state.lastFetchedAt = 0;
  }
}

export async function fetchMarketauxNews(
  prefs: DashboardPreferences,
  forceRefresh: boolean
): Promise<{ articles: RawNewsArticle[]; statusLabel?: string }> {
  const token = process.env.MARKETAUX_API_KEY?.trim();
  if (!token) return { articles: [] };

  resetIfNewDay(marketauxState);

  const now = Date.now();
  const cooldown = forceRefresh
    ? MARKETAUX_MANUAL_COOLDOWN_MS
    : MARKETAUX_AUTO_COOLDOWN_MS;
  const withinCooldown = now - marketauxState.lastFetchedAt < cooldown;
  const budgetExhausted = marketauxState.callsToday >= MARKETAUX_DAILY_CAP;

  if ((withinCooldown && marketauxState.articles.length > 0) || budgetExhausted) {
    return {
      articles: marketauxState.articles,
      statusLabel: `Marketaux (${marketauxState.callsToday}/${MARKETAUX_DAILY_CAP} today, cached)`,
    };
  }

  try {
    // Alternate between watchlist symbols and country macro news so 3-article cap covers both
    const useSymbolsQuery =
      prefs.watchlist.length > 0 && marketauxState.callsToday % 2 === 0;

    const params = new URLSearchParams({
      api_token: token,
      language: "en",
      limit: "3",
      filter_entities: "true",
      page: String(marketauxState.pageCursor),
    });

    if (useSymbolsQuery) {
      params.set("symbols", prefs.watchlist.slice(0, 5).join(","));
    } else {
      const countries: string[] = [];
      if (prefs.markets.includes("IN")) countries.push("in");
      if (prefs.markets.includes("US")) countries.push("us");
      if (countries.length > 0) {
        params.set("countries", countries.join(","));
      }
    }

    const res = await fetch(
      `https://api.marketaux.com/v1/news/all?${params.toString()}`,
      { cache: "no-store", signal: AbortSignal.timeout(3000) }
    );

    if (!res.ok) {
      return {
        articles: marketauxState.articles,
        statusLabel: `Marketaux (${marketauxState.callsToday}/${MARKETAUX_DAILY_CAP} today)`,
      };
    }

    const json = (await res.json()) as {
      data?: {
        title?: string;
        description?: string;
        snippet?: string;
        url?: string;
        source?: string;
        published_at?: string;
        entities?: { country?: string }[];
      }[];
    };

    marketauxState.callsToday += 1;
    marketauxState.lastFetchedAt = now;
    marketauxState.pageCursor = forceRefresh
      ? (marketauxState.pageCursor % 3) + 1
      : 1;

    const mapped: RawNewsArticle[] = (json.data ?? [])
      .filter((d) => Boolean(d.title))
      .map((d) => {
        const title = String(d.title).trim();
        const country = d.entities?.[0]?.country?.toLowerCase();
        const region: MarketRegion =
          country === "in" ? "IN" : country === "us" ? "US" : "GLOBAL";
        const pubMs = d.published_at ? new Date(d.published_at).getTime() : NaN;

        return {
          id: `${region}-${normalizeTitleKey(title)}`,
          title,
          source: d.source ? `${d.source} · Marketaux` : "Marketaux Wire",
          url: d.url || "#",
          publishedAt: Number.isFinite(pubMs)
            ? new Date(pubMs).toISOString()
            : "1970-01-01T00:00:00.000Z",
          snippet: (d.snippet || d.description || "").slice(0, 140),
          region,
        };
      });

    // Keep rolling window of up to 9 recent Marketaux articles across refreshes
    const mergedMap = new Map<string, RawNewsArticle>();
    for (const item of [...mapped, ...marketauxState.articles]) {
      const key = normalizeTitleKey(item.title);
      if (key && !mergedMap.has(key)) mergedMap.set(key, item);
    }
    marketauxState.articles = Array.from(mergedMap.values()).slice(0, 9);

    return {
      articles: marketauxState.articles,
      statusLabel: `Marketaux (${marketauxState.callsToday}/${MARKETAUX_DAILY_CAP} today)`,
    };
  } catch {
    return {
      articles: marketauxState.articles,
      statusLabel: `Marketaux (${marketauxState.callsToday}/${MARKETAUX_DAILY_CAP} today)`,
    };
  }
}

// ============================================================================
// Quota-Guarded NewsData.io Client (Business & Markets)
// ============================================================================
const NEWSDATA_DAILY_CAP = 80;
const NEWSDATA_AUTO_COOLDOWN_MS = 30 * 60 * 1000; // 30 mins
const NEWSDATA_MANUAL_COOLDOWN_MS = 10 * 60 * 1000; // 10 mins

const newsDataState: ProviderState = {
  dayKey: "",
  callsToday: 0,
  lastFetchedAt: 0,
  pageCursor: 1,
  articles: [],
};

export async function fetchNewsDataArticles(
  prefs: DashboardPreferences,
  forceRefresh: boolean
): Promise<{ articles: RawNewsArticle[]; statusLabel?: string }> {
  const apiKey = process.env.NEWSDATA_API_KEY?.trim();
  if (!apiKey) return { articles: [] };

  resetIfNewDay(newsDataState);

  const now = Date.now();
  const cooldown = forceRefresh
    ? NEWSDATA_MANUAL_COOLDOWN_MS
    : NEWSDATA_AUTO_COOLDOWN_MS;
  const withinCooldown = now - newsDataState.lastFetchedAt < cooldown;
  const budgetExhausted = newsDataState.callsToday >= NEWSDATA_DAILY_CAP;

  if ((withinCooldown && newsDataState.articles.length > 0) || budgetExhausted) {
    return {
      articles: newsDataState.articles,
      statusLabel: `NewsData (${newsDataState.callsToday}/${NEWSDATA_DAILY_CAP} today, cached)`,
    };
  }

  try {
    const countries: string[] = [];
    if (prefs.markets.includes("IN")) countries.push("in");
    if (prefs.markets.includes("US")) countries.push("us");
    if (prefs.markets.includes("GLOBAL") && countries.length < 2) {
      countries.push("gb");
    }

    const params = new URLSearchParams({
      apikey: apiKey,
      language: "en",
      category: "business",
    });
    if (countries.length > 0) {
      params.set("country", countries.join(","));
    }

    const res = await fetch(
      `https://newsdata.io/api/1/latest?${params.toString()}`,
      { cache: "no-store", signal: AbortSignal.timeout(3000) }
    );

    if (!res.ok) {
      return {
        articles: newsDataState.articles,
        statusLabel: `NewsData (${newsDataState.callsToday}/${NEWSDATA_DAILY_CAP} today)`,
      };
    }

    const json = (await res.json()) as {
      results?: {
        title?: string;
        link?: string;
        description?: string;
        pubDate?: string;
        source_name?: string;
        source_id?: string;
        country?: string[];
      }[];
    };

    newsDataState.callsToday += 1;
    newsDataState.lastFetchedAt = now;

    const mapped: RawNewsArticle[] = (json.results ?? [])
      .filter((r) => Boolean(r.title))
      .slice(0, 10)
      .map((r) => {
        const title = String(r.title).trim();
        const firstCountry = r.country?.[0]?.toLowerCase() ?? "";
        const region: MarketRegion =
          firstCountry === "india"
            ? "IN"
            : firstCountry === "united states of america"
              ? "US"
              : "GLOBAL";

        let isoDate = "1970-01-01T00:00:00.000Z";
        if (r.pubDate) {
          const normalized = r.pubDate.includes("T")
            ? r.pubDate
            : `${r.pubDate.replace(" ", "T")}Z`;
          const ms = new Date(normalized).getTime();
          if (Number.isFinite(ms)) isoDate = new Date(ms).toISOString();
        }

        return {
          id: `${region}-${normalizeTitleKey(title)}`,
          title,
          source: r.source_name || r.source_id || "NewsData Business",
          url: r.link || "#",
          publishedAt: isoDate,
          snippet: (r.description || "").slice(0, 140),
          region,
        };
      });

    newsDataState.articles = mapped;

    return {
      articles: mapped,
      statusLabel: `NewsData (${newsDataState.callsToday}/${NEWSDATA_DAILY_CAP} today)`,
    };
  } catch {
    return {
      articles: newsDataState.articles,
      statusLabel: `NewsData (${newsDataState.callsToday}/${NEWSDATA_DAILY_CAP} today)`,
    };
  }
}

// ============================================================================
// Watchlist Ticker Headlines via Crumb-Free Yahoo Search (No API Key)
// ============================================================================
export async function fetchWatchlistYahooNews(
  watchlist: string[]
): Promise<RawNewsArticle[]> {
  const tickers = watchlist.slice(0, 4);
  if (tickers.length === 0) return [];

  const settled = await Promise.allSettled(
    tickers.map(async (sym) => {
      const region: MarketRegion =
        sym.endsWith(".NS") || sym.endsWith(".BO") ? "IN" : "US";

      for (const host of ["query2.finance.yahoo.com", "query1.finance.yahoo.com"]) {
        try {
          const res = await fetch(
            `https://${host}/v1/finance/search?q=${encodeURIComponent(
              sym
            )}&quotesCount=0&newsCount=2`,
            {
              headers: YAHOO_HEADERS,
              cache: "no-store",
              signal: AbortSignal.timeout(2500),
            }
          );
          if (!res.ok) continue;
          const json = (await res.json()) as {
            news?: {
              title?: string;
              publisher?: string;
              link?: string;
              providerPublishTime?: number;
            }[];
          };

          return (json.news ?? []).slice(0, 2).map((item) => {
            const title =
              String(item.title ?? "").trim() || `${sym} Market Update`;
            const publishedAt =
              typeof item.providerPublishTime === "number"
                ? new Date(item.providerPublishTime * 1000).toISOString()
                : "1970-01-01T00:00:00.000Z";

            return {
              id: `${region}-${normalizeTitleKey(title)}`,
              title,
              source: `${item.publisher || "Yahoo Finance"} · ${sym}`,
              url: item.link || "#",
              publishedAt,
              snippet: `Watchlist update related to ${sym}.`,
              region,
            } satisfies RawNewsArticle;
          });
        } catch {
          // Try next host
        }
      }
      return [];
    })
  );

  const items: RawNewsArticle[] = [];
  for (const res of settled) {
    if (res.status === "fulfilled") {
      items.push(...res.value);
    }
  }
  return items;
}
