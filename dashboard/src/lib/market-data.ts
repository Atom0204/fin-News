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

function toNullableNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function mapQuote(raw: Record<string, unknown>, fallbackSymbol: string): StockQuote {
  const price = toNullableNumber(raw.regularMarketPrice) ?? 0;
  const previousClose =
    toNullableNumber(raw.regularMarketPreviousClose) ?? price;
  const change =
    toNullableNumber(raw.regularMarketChange) ?? price - previousClose;
  const changePercent =
    toNullableNumber(raw.regularMarketChangePercent) ??
    (previousClose > 0 ? (change / previousClose) * 100 : 0);

  return {
    symbol: String(raw.symbol ?? fallbackSymbol),
    name: String(raw.shortName ?? raw.longName ?? fallbackSymbol),
    exchange: String(raw.fullExchangeName ?? raw.exchange ?? ""),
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

export async function searchStocks(query: string): Promise<StockSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const result = await yahooFinance.search(trimmed, {
    quotesCount: 10,
    newsCount: 0,
  });

  const quotes = Array.isArray(result.quotes) ? result.quotes : [];
  return quotes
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
}

export async function getQuotes(symbols: string[]): Promise<StockQuote[]> {
  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  if (cleanSymbols.length === 0) return [];

  const settled = await Promise.allSettled(
    cleanSymbols.map(async (symbol) => {
      const raw = (await yahooFinance.quote(symbol)) as unknown as Record<
        string,
        unknown
      >;
      return mapQuote(raw, symbol);
    })
  );

  return settled
    .filter(
      (res): res is PromiseFulfilledResult<StockQuote> =>
        res.status === "fulfilled" && res.value.price > 0
    )
    .map((res) => res.value);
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
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: range === "5Y" ? "2-digit" : undefined,
  });
}

export async function getStockDetail(
  symbol: string,
  range: ChartRange = "1M"
): Promise<StockDetailResponse> {
  const normalized = symbol.trim().toUpperCase();
  const { period1, interval } = getChartParams(range);

  const [quoteRaw, chartRaw, newsSearch] = await Promise.all([
    yahooFinance.quote(normalized),
    yahooFinance.chart(normalized, { period1, interval }),
    yahooFinance
      .search(normalized, { newsCount: 5, quotesCount: 0 })
      .catch(() => ({ news: [] })),
  ]);

  const quote = mapQuote(
    quoteRaw as unknown as Record<string, unknown>,
    normalized
  );

  let points: ChartPoint[] = (chartRaw.quotes ?? [])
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

  // For 1D view, keep only the latest trading session's intraday bars
  if (range === "1D" && points.length > 0) {
    const latestDay = points[points.length - 1].time.slice(0, 10);
    const sameDay = points.filter((p) => p.time.startsWith(latestDay));
    if (sameDay.length >= 4) {
      points = sameDay;
    }
  }

  const companyNews = Array.isArray(newsSearch.news)
    ? newsSearch.news.slice(0, 5).map((item) => ({
        title: item.title,
        publisher: item.publisher,
        link: item.link,
        publishedAt:
          item.providerPublishTime instanceof Date
            ? item.providerPublishTime.toISOString()
            : new Date().toISOString(),
      }))
    : [];

  return { quote, history: points, companyNews };
}
