import Parser from "rss-parser";
import { DashboardPreferences, FinancialNewsItem, MarketRegion } from "@/types/dashboard";
import {
  fetchMarketauxNews,
  fetchNewsDataArticles,
  fetchWatchlistYahooNews,
} from "./external-news";

export interface RawNewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  snippet: string;
  region: MarketRegion;
}

interface FeedSource {
  name: string;
  url: string;
  region: MarketRegion;
}

const FEED_SOURCES: FeedSource[] = [
  // India Markets
  {
    name: "Economic Times Markets",
    url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
    region: "IN",
  },
  {
    name: "LiveMint Markets",
    url: "https://www.livemint.com/rss/markets",
    region: "IN",
  },
  {
    name: "Google News · India Markets",
    url: "https://news.google.com/rss/search?q=Nifty+OR+Sensex+OR+RBI+OR+Indian+stocks+when:2d&hl=en-IN&gl=IN&ceid=IN:en",
    region: "IN",
  },
  // US Markets
  {
    name: "Yahoo Finance",
    url: "https://finance.yahoo.com/news/rssindex",
    region: "US",
  },
  {
    name: "CNBC Investing",
    url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069",
    region: "US",
  },
  {
    name: "MarketWatch",
    url: "https://feeds.content.marketwatch.com/marketwatch/topstories/",
    region: "US",
  },
  // Global Macro & Commodities
  {
    name: "CNBC World Finance",
    url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362",
    region: "GLOBAL",
  },
  {
    name: "Google News · Macro & Commodities",
    url: "https://news.google.com/rss/search?q=Federal+Reserve+OR+gold+prices+OR+crude+oil+OR+global+equities+when:2d&hl=en-US&gl=US&ceid=US:en",
    region: "GLOBAL",
  },
];

const parser = new Parser({
  timeout: 6000,
  headers: {
    "User-Agent": "KashysLedger/1.0 (+personal-investment-dashboard)",
    "Cache-Control": "no-cache, no-store, must-revalidate",
    Pragma: "no-cache",
  },
});

function stripHtml(text: string | undefined): string {
  if (!text) return "";
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 56);
}

export async function fetchRawInvestmentNews(
  prefs: DashboardPreferences,
  forceRefresh = false
): Promise<{ articles: RawNewsArticle[]; sourcesSummary: string }> {
  const activeMarkets = prefs.markets.length
    ? prefs.markets
    : (["IN", "US", "GLOBAL"] as MarketRegion[]);
  const selectedFeeds: FeedSource[] = FEED_SOURCES.filter((f) =>
    activeMarkets.includes(f.region)
  );

  // Add a dynamic topic query feed if user tracks Crypto or Commodities/ETFs
  if (prefs.topics.includes("Crypto")) {
    selectedFeeds.push({
      name: "Google News · Digital Assets",
      url: "https://news.google.com/rss/search?q=Bitcoin+OR+Ethereum+ETF+OR+crypto+regulation+when:2d&hl=en-US&gl=US&ceid=US:en",
      region: "GLOBAL",
    });
  }

  const [rssResults, marketauxRes, newsDataRes, watchlistArticles] =
    await Promise.all([
      Promise.allSettled(
        selectedFeeds.map(async (feed) => {
          const parsed = await parser.parseURL(feed.url);
          return (parsed.items ?? []).slice(0, 10).map((item) => {
            const title = stripHtml(item.title) || "Market Update";
            const snippet = stripHtml(item.contentSnippet || item.content || "");
            const pubDate = item.isoDate || item.pubDate;
            const parsedMs = pubDate ? new Date(pubDate).getTime() : NaN;
            const safeDate = Number.isFinite(parsedMs)
              ? new Date(parsedMs).toISOString()
              : "1970-01-01T00:00:00.000Z";

            return {
              id: `${feed.region}-${normalizeTitleKey(title)}`,
              title,
              source: feed.name,
              url: item.link || "#",
              publishedAt: safeDate,
              snippet: snippet.slice(0, 320),
              region: feed.region,
            } satisfies RawNewsArticle;
          });
        })
      ),
      fetchMarketauxNews(prefs, forceRefresh),
      fetchNewsDataArticles(prefs, forceRefresh),
      fetchWatchlistYahooNews(prefs.watchlist),
    ]);

  const seen = new Set<string>();
  const combined: RawNewsArticle[] = [];

  const pushUnique = (article: RawNewsArticle) => {
    const key = normalizeTitleKey(article.title);
    if (!key || seen.has(key)) return;
    seen.add(key);
    combined.push(article);
  };

  // Prioritize wire APIs and watchlist-specific articles before broad RSS
  for (const article of marketauxRes.articles) pushUnique(article);
  for (const article of newsDataRes.articles) pushUnique(article);
  for (const article of watchlistArticles) pushUnique(article);

  for (const res of rssResults) {
    if (res.status !== "fulfilled") continue;
    for (const article of res.value) pushUnique(article);
  }

  combined.sort((a, b) => {
    const diff =
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  const activeSources = [
    "RSS",
    watchlistArticles.length > 0 ? "Watchlist" : null,
    marketauxRes.statusLabel ?? null,
    newsDataRes.statusLabel ?? null,
  ].filter(Boolean);

  return {
    articles: combined.slice(0, 40),
    sourcesSummary: activeSources.join(" · "),
  };
}

export function fallbackCategorizeNews(
  articles: RawNewsArticle[],
  limit: number,
  preferredTopics?: string[]
): FinancialNewsItem[] {
  const allowed = preferredTopics && preferredTopics.length > 0 ? preferredTopics : null;

  return articles.slice(0, limit).map((a) => {
    const lower = `${a.title} ${a.snippet}`.toLowerCase();
    let category = "Equities";
    if (/fed|rbi|rate|inflation|cpi|gdp|bond|yield|treasury|central bank/.test(lower)) {
      category = "Macro & Rates";
    } else if (/ai|nvidia|apple|microsoft|tech|chip|semiconductor|software/.test(lower)) {
      category = "Tech & AI";
    } else if (/earnings|quarter|q1|q2|q3|q4|profit|revenue|guidance/.test(lower)) {
      category = "Earnings";
    } else if (/gold|silver|oil|crude|opec|commodity/.test(lower)) {
      category = "Commodities & Gold";
    } else if (/bank|hdfc|icici|jpmorgan|credit|loan/.test(lower)) {
      category = "Banking & Finance";
    } else if (/etf|mutual fund|index|sip/.test(lower)) {
      category = "ETFs & Mutual Funds";
    } else if (/bitcoin|crypto|ethereum|btc/.test(lower)) {
      category = "Crypto";
    }

    if (allowed && !allowed.includes(category)) {
      category = allowed[0];
    }

    let sentiment: "Bullish" | "Bearish" | "Neutral" = "Neutral";
    if (/rally|surge|gain|beat|record|upgrade|growth|rise|high/.test(lower)) {
      sentiment = "Bullish";
    } else if (/fall|drop|slump|cut|warn|loss|decline|selloff|risk|concern/.test(lower)) {
      sentiment = "Bearish";
    }

    return {
      id: a.id,
      title: a.title,
      source: a.source,
      url: a.url,
      publishedAt: a.publishedAt,
      region: a.region,
      category,
      sentiment,
      aiSummary:
        a.snippet && a.snippet.length > 24
          ? a.snippet
          : "Tap to read the full market report from the original publisher.",
      relevanceScore: 3,
    };
  });
}
