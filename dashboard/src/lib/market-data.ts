import YahooFinance from "yahoo-finance2";
import {
  ChartPoint,
  ChartRange,
  StockDetailResponse,
  StockQuote,
  StockSearchResult,
} from "@/types/dashboard";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"],
});

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
};

const QUOTE_CACHE_TTL_MS = 20 * 1000;
const FUNDAMENTALS_CACHE_TTL_MS = 30 * 60 * 1000;
const CRUMB_COOLDOWN_MS = 10 * 60 * 1000;
const quoteCache = new Map<string, { quote: StockQuote; expiresAt: number }>();
const indianFundamentalsCache = new Map<
  string,
  {
    marketCap: number | null;
    trailingPE: number | null;
    dividendYield: number | null;
    expiresAt: number;
  }
>();
let crumbBlockedUntil = 0;

function parseIndianNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d.-]/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

async function fetchIndianFundamentals(symbol: string): Promise<{
  marketCap: number | null;
  trailingPE: number | null;
  dividendYield: number | null;
} | null> {
  if (!symbol.endsWith(".NS") && !symbol.endsWith(".BO")) return null;

  const cached = indianFundamentalsCache.get(symbol);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      marketCap: cached.marketCap,
      trailingPE: cached.trailingPE,
      dividendYield: cached.dividendYield,
    };
  }

  const ticker = symbol.replace(/\.(NS|BO)$/i, "");
  const urls = [
    `https://www.screener.in/company/${encodeURIComponent(ticker)}/consolidated/`,
    `https://www.screener.in/company/${encodeURIComponent(ticker)}/`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: BROWSER_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const ulMatch = html.match(/<ul id="top-ratios"[\s\S]*?<\/ul>/);
      if (!ulMatch) continue;

      const ratios = new Map<string, string>();
      const liRegex =
        /<li[^>]*>[\s\S]*?<span class="name">\s*([^<]+?)\s*<\/span>[\s\S]*?<span class="nowrap value">([\s\S]*?)<\/span>[\s\S]*?<\/li>/g;
      let match: RegExpExecArray | null;
      while ((match = liRegex.exec(ulMatch[0])) !== null) {
        const name = match[1].trim();
        const val = match[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        ratios.set(name, val);
      }

      const capCrores = parseIndianNumber(ratios.get("Market Cap"));
      const pe = parseIndianNumber(ratios.get("Stock P/E"));
      const divYield = parseIndianNumber(ratios.get("Dividend Yield"));

      if (capCrores === null && pe === null && divYield === null) {
        continue;
      }

      const result = {
        marketCap: capCrores !== null ? capCrores * 1e7 : null,
        trailingPE: pe,
        dividendYield: divYield,
      };
      indianFundamentalsCache.set(symbol, {
        ...result,
        expiresAt: Date.now() + FUNDAMENTALS_CACHE_TTL_MS,
      });
      return result;
    } catch {
      // Try standalone route next
    }
  }

  return null;
}

function markCrumbBlockedIfNeeded(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/crumb|429|Too Many Requests|consent/i.test(msg)) {
    crumbBlockedUntil = Date.now() + CRUMB_COOLDOWN_MS;
  }
}

function toNullableNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function mapQuote(raw: Record<string, unknown>, fallbackSymbol: string): StockQuote {
  const price =
    toNullableNumber(raw.regularMarketPrice) ??
    toNullableNumber(raw.fulldayPrice) ??
    0;
  const changePercentRaw =
    toNullableNumber(raw.regularMarketChangePercent) ??
    toNullableNumber(raw.fulldayChangePercent);
  const explicitChange =
    toNullableNumber(raw.regularMarketChange) ??
    toNullableNumber(raw.fulldayChange);
  const previousClose =
    toNullableNumber(raw.regularMarketPreviousClose) ??
    (explicitChange !== null
      ? price - explicitChange
      : changePercentRaw !== null && changePercentRaw !== -100
        ? price / (1 + changePercentRaw / 100)
        : toNullableNumber(raw.chartPreviousClose) ?? price);
  const change = explicitChange ?? price - previousClose;
  const changePercent =
    changePercentRaw ??
    (previousClose > 0 ? (change / previousClose) * 100 : 0);

  return {
    symbol: String(raw.symbol ?? fallbackSymbol),
    name: String(raw.shortName ?? raw.longName ?? fallbackSymbol),
    exchange: String(raw.fullExchangeName ?? raw.exchangeName ?? raw.exchange ?? ""),
    currency: String(raw.currency ?? "USD"),
    price,
    previousClose,
    change,
    changePercent,
    dayHigh: toNullableNumber(raw.regularMarketDayHigh),
    dayLow: toNullableNumber(raw.regularMarketDayLow),
    fiftyTwoWeekHigh: toNullableNumber(raw.fiftyTwoWeekHigh),
    fiftyTwoWeekLow: toNullableNumber(raw.fiftyTwoWeekLow),
    volume: toNullableNumber(raw.regularMarketVolume),
    avgVolume: toNullableNumber(raw.averageDailyVolume3Month),
    marketCap: toNullableNumber(raw.marketCap),
    trailingPE: toNullableNumber(raw.trailingPE),
    forwardPE: toNullableNumber(raw.forwardPE),
    eps: toNullableNumber(raw.epsTrailingTwelveMonths),
    dividendYield: toNullableNumber(raw.dividendYield),
    beta: toNullableNumber(raw.beta),
    marketState: String(raw.marketState ?? "REGULAR"),
    updatedAt: new Date().toISOString(),
  };
}

function getV8RangeAndInterval(range: ChartRange): {
  rangeParam: string;
  interval: "5m" | "30m" | "1d" | "1wk";
} {
  switch (range) {
    case "1D":
      return { rangeParam: "5d", interval: "5m" };
    case "5D":
      return { rangeParam: "5d", interval: "30m" };
    case "1M":
      return { rangeParam: "1mo", interval: "1d" };
    case "6M":
      return { rangeParam: "6mo", interval: "1d" };
    case "1Y":
      return { rangeParam: "1y", interval: "1d" };
    case "5Y":
      return { rangeParam: "5y", interval: "1wk" };
  }
}

function getChartParams(range: ChartRange): {
  period1: Date;
  interval: "5m" | "30m" | "1d" | "1wk";
} {
  const now = new Date();
  const period1 = new Date(now);

  switch (range) {
    case "1D":
      period1.setDate(now.getDate() - 3);
      return { period1, interval: "5m" };
    case "5D":
      period1.setDate(now.getDate() - 7);
      return { period1, interval: "30m" };
    case "1M":
      period1.setMonth(now.getMonth() - 1);
      return { period1, interval: "1d" };
    case "6M":
      period1.setMonth(now.getMonth() - 6);
      return { period1, interval: "1d" };
    case "1Y":
      period1.setFullYear(now.getFullYear() - 1);
      return { period1, interval: "1d" };
    case "5Y":
      period1.setFullYear(now.getFullYear() - 5);
      return { period1, interval: "1wk" };
  }
}

function formatPointLabel(date: Date, range: ChartRange): string {
  if (range === "1D" || range === "5D") {
    return (
      date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    );
  }
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    year: range === "5Y" ? "2-digit" : undefined,
  });
}

interface YahooV8ChartPayload {
  chart?: {
    result?: {
      meta?: Record<string, unknown>;
      timestamp?: number[];
      indicators?: {
        quote?: {
          close?: (number | null)[];
          volume?: (number | null)[];
        }[];
      };
    }[];
  };
}

/**
 * Direct Yahoo Finance v8 Chart fetch (crumb-free & reliable on Render/Vercel cloud IPs).
 */
async function fetchYahooV8Chart(
  symbol: string,
  range: ChartRange,
  overrideRangeParam?: string
): Promise<{ meta: Record<string, unknown> | null; points: ChartPoint[] }> {
  const { rangeParam, interval } = getV8RangeAndInterval(range);
  const queryRange = overrideRangeParam ?? rangeParam;
  const hosts = ["query2.finance.yahoo.com", "query1.finance.yahoo.com"];

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?range=${queryRange}&interval=${interval}`;
      const res = await fetch(url, {
        headers: BROWSER_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;

      const json = (await res.json()) as YahooV8ChartPayload;
      const result = json.chart?.result?.[0];
      if (!result) continue;

      const timestamps = result.timestamp ?? [];
      const closes = result.indicators?.quote?.[0]?.close ?? [];
      const volumes = result.indicators?.quote?.[0]?.volume ?? [];

      const points: ChartPoint[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const close = closes[i];
        if (typeof ts !== "number" || typeof close !== "number" || !Number.isFinite(close)) {
          continue;
        }
        const date = new Date(ts * 1000);
        points.push({
          time: date.toISOString(),
          label: formatPointLabel(date, range),
          close,
          volume: typeof volumes[i] === "number" ? volumes[i]! : undefined,
        });
      }

      return { meta: result.meta ?? null, points };
    } catch {
      // Try next Yahoo host
    }
  }

  return { meta: null, points: [] };
}

async function fetchSingleQuoteResilient(symbol: string): Promise<StockQuote | null> {
  const cached = quoteCache.get(symbol);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.quote;
  }

  // Tier 1: yahoo-finance2 quote (skip immediately if crumb endpoint is rate-limited on cloud IPs)
  if (Date.now() > crumbBlockedUntil) {
    try {
      const raw = (await yahooFinance.quote(symbol)) as unknown as Record<string, unknown>;
      const mapped = mapQuote(raw, symbol);
      if (mapped.price > 0) {
        quoteCache.set(symbol, {
          quote: mapped,
          expiresAt: Date.now() + QUOTE_CACHE_TTL_MS,
        });
        return mapped;
      }
    } catch (err) {
      markCrumbBlockedIfNeeded(err);
    }
  }

  // Tier 2: Direct Yahoo v8 chart endpoint with 1d range (no crumb/cookie required)
  const v8 = await fetchYahooV8Chart(symbol, "1D", "1d");
  if (v8.meta) {
    const mapped = mapQuote(v8.meta, symbol);
    if (mapped.price > 0) {
      quoteCache.set(symbol, {
        quote: mapped,
        expiresAt: Date.now() + QUOTE_CACHE_TTL_MS,
      });
      return mapped;
    }
  }

  // Emergency stale fallback if temporarily rate-limited
  return cached?.quote ?? null;
}

export async function searchStocks(query: string): Promise<StockSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  if (Date.now() > crumbBlockedUntil) {
    try {
      const result = await yahooFinance.search(trimmed, {
        quotesCount: 10,
        newsCount: 0,
      });

      const quotes = Array.isArray(result.quotes) ? result.quotes : [];
      const mapped = quotes
        .filter(
          (item): item is typeof item & { symbol: string } =>
            "symbol" in item &&
            typeof item.symbol === "string" &&
            item.symbol.length > 0
        )
        .slice(0, 8)
        .map((item) => ({
          symbol: item.symbol,
          shortname:
            ("shortname" in item && typeof item.shortname === "string"
              ? item.shortname
              : undefined) ??
            ("longname" in item && typeof item.longname === "string"
              ? item.longname
              : undefined) ??
            item.symbol,
          longname:
            "longname" in item && typeof item.longname === "string"
              ? item.longname
              : undefined,
          exchange:
            "exchDisp" in item && typeof item.exchDisp === "string"
              ? item.exchDisp
              : "exchange" in item && typeof item.exchange === "string"
                ? item.exchange
                : "",
          quoteType:
            "quoteType" in item && typeof item.quoteType === "string"
              ? item.quoteType
              : "EQUITY",
        }));

      if (mapped.length > 0) return mapped;
    } catch (err) {
      markCrumbBlockedIfNeeded(err);
    }
  }

  for (const host of ["query2.finance.yahoo.com", "query1.finance.yahoo.com"]) {
    try {
      const res = await fetch(
        `https://${host}/v1/finance/search?q=${encodeURIComponent(
          trimmed
        )}&quotesCount=8&newsCount=0`,
        {
          headers: BROWSER_HEADERS,
          cache: "no-store",
          signal: AbortSignal.timeout(5500),
        }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        quotes?: {
          symbol?: string;
          shortname?: string;
          longname?: string;
          exchDisp?: string;
          exchange?: string;
          quoteType?: string;
        }[];
      };
      return (json.quotes ?? [])
        .filter((q) => Boolean(q.symbol))
        .slice(0, 8)
        .map((q) => ({
          symbol: String(q.symbol),
          shortname: q.shortname || q.longname || String(q.symbol),
          longname: q.longname,
          exchange: q.exchDisp || q.exchange || "",
          quoteType: q.quoteType || "EQUITY",
        }));
    } catch {
      // Try next host
    }
  }

  return [];
}

export async function getQuotes(symbols: string[]): Promise<StockQuote[]> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return [];

  const settled = await Promise.allSettled(
    cleanSymbols.map((symbol) => fetchSingleQuoteResilient(symbol))
  );

  return settled
    .filter(
      (res): res is PromiseFulfilledResult<StockQuote> =>
        res.status === "fulfilled" && Boolean(res.value && res.value.price > 0)
    )
    .map((res) => res.value);
}

export async function getStockDetail(
  symbol: string,
  range: ChartRange = "1M"
): Promise<StockDetailResponse> {
  const normalized = symbol.trim().toUpperCase();
  const { period1, interval } = getChartParams(range);

  const skipCrumbClient = Date.now() <= crumbBlockedUntil;
  const [quoteSettled, chartSettled, newsSettled] = await Promise.allSettled([
    fetchSingleQuoteResilient(normalized),
    skipCrumbClient
      ? Promise.reject(new Error("crumb cooldown"))
      : yahooFinance.chart(normalized, { period1, interval }),
    skipCrumbClient
      ? Promise.reject(new Error("crumb cooldown"))
      : yahooFinance.search(normalized, { newsCount: 5, quotesCount: 0 }),
  ]);

  if (chartSettled.status === "rejected") {
    markCrumbBlockedIfNeeded(chartSettled.reason);
  }
  if (newsSettled.status === "rejected") {
    markCrumbBlockedIfNeeded(newsSettled.reason);
  }

  let quote = quoteSettled.status === "fulfilled" ? quoteSettled.value : null;
  let points: ChartPoint[] = [];

  if (chartSettled.status === "fulfilled" && chartSettled.value?.quotes) {
    points = chartSettled.value.quotes
      .filter(
        (q): q is typeof q & { date: Date; close: number } =>
          q.date instanceof Date &&
          typeof q.close === "number" &&
          Number.isFinite(q.close)
      )
      .map((q) => ({
        time: q.date.toISOString(),
        label: formatPointLabel(q.date, range),
        close: q.close,
        volume: typeof q.volume === "number" ? q.volume : undefined,
      }));
  }

  // Fallback to direct v8 chart if yahooFinance.chart failed or returned empty
  if (points.length === 0 || !quote) {
    const v8 = await fetchYahooV8Chart(normalized, range);
    if (points.length === 0 && v8.points.length > 0) {
      points = v8.points;
    }
    if (!quote && v8.meta) {
      quote = mapQuote(v8.meta, normalized);
    }
  }

  if (!quote || quote.price <= 0) {
    throw new Error(`Could not load market data for ${normalized}.`);
  }

  // Enrich Indian NSE/BSE stocks with fundamentals when Yahoo's quote endpoint is rate-limited
  if (
    (normalized.endsWith(".NS") || normalized.endsWith(".BO")) &&
    (quote.marketCap === null ||
      quote.trailingPE === null ||
      quote.dividendYield === null)
  ) {
    const extra = await fetchIndianFundamentals(normalized);
    if (extra) {
      const trailingPE = quote.trailingPE ?? extra.trailingPE;
      const eps =
        quote.eps ??
        (trailingPE !== null && trailingPE > 0
          ? Number((quote.price / trailingPE).toFixed(2))
          : null);
      quote = {
        ...quote,
        marketCap: quote.marketCap ?? extra.marketCap,
        trailingPE,
        dividendYield: quote.dividendYield ?? extra.dividendYield,
        eps,
      };
    }
  }

  // For 1D view, keep only the latest trading session (split on >4h gap so US sessions crossing IST midnight stay intact)
  if (range === "1D" && points.length > 1) {
    const SESSION_GAP_MS = 4 * 60 * 60 * 1000;
    let startIdx = 0;
    for (let i = points.length - 1; i > 0; i--) {
      const prevMs = new Date(points[i - 1].time).getTime();
      const currMs = new Date(points[i].time).getTime();
      if (currMs - prevMs > SESSION_GAP_MS) {
        startIdx = i;
        break;
      }
    }
    const latestSession = points.slice(startIdx);
    if (latestSession.length >= 4) {
      points = latestSession;
    }
  }

  let companyNews: StockDetailResponse["companyNews"] = [];
  if (
    newsSettled.status === "fulfilled" &&
    Array.isArray(newsSettled.value?.news)
  ) {
    companyNews = newsSettled.value.news.slice(0, 5).map((item) => ({
      title: item.title,
      publisher: item.publisher,
      link: item.link,
      publishedAt:
        item.providerPublishTime instanceof Date
          ? item.providerPublishTime.toISOString()
          : new Date().toISOString(),
    }));
  } else {
    // Fallback to direct v1 search news
    try {
      const res = await fetch(
        `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
          normalized
        )}&quotesCount=0&newsCount=5`,
        {
          headers: BROWSER_HEADERS,
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          news?: {
            title?: string;
            publisher?: string;
            link?: string;
            providerPublishTime?: number;
          }[];
        };
        companyNews = (json.news ?? [])
          .filter((n) => Boolean(n.title))
          .slice(0, 5)
          .map((n) => ({
            title: String(n.title),
            publisher: n.publisher || "Market News",
            link: n.link || "#",
            publishedAt:
              typeof n.providerPublishTime === "number"
                ? new Date(n.providerPublishTime * 1000).toISOString()
                : new Date().toISOString(),
          }));
      }
    } catch {
      // Optional company news fallback failed silently
    }
  }

  return { quote, history: points, companyNews };
}
