import { GoogleGenAI } from "@google/genai";
import {
  DashboardPreferences,
  FinancialNewsItem,
  StockAiAnalysis,
  StockDetailResponse,
} from "@/types/dashboard";
import { fallbackCategorizeNews, RawNewsArticle } from "./news-sources";
import { formatCompactNumber, formatCurrency } from "./format";

function getGeminiClient(overrideApiKey?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || overrideApiKey?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function safeParseJson<T>(text: string | undefined): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    const cleaned = text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      return null;
    }
  }
}

const NEWS_MODEL_FALLBACKS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
];

const ANALYSIS_MODEL_FALLBACKS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
];

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  temperature: number,
  models: string[] = ANALYSIS_MODEL_FALLBACKS
) {
  let lastError: unknown;
  for (const model of models) {
    try {
      return await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature,
        },
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const shouldFallback =
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("429") ||
        msg.includes("overloaded") ||
        msg.includes("404") ||
        msg.includes("NOT_FOUND") ||
        msg.includes("no longer available");
      if (!shouldFallback) throw err;
    }
  }
  throw lastError;
}

interface GeminiCuratedRow {
  id: string;
  category: string;
  sentiment: "Bullish" | "Bearish" | "Neutral";
  aiSummary: string;
  investorTakeaway?: string;
  relevanceScore: number;
  relatedTickers?: string[];
}

export async function curateInvestmentNewsWithGemini(
  articles: RawNewsArticle[],
  prefs: DashboardPreferences,
  overrideApiKey?: string
): Promise<{
  items: FinancialNewsItem[];
  aiEnhanced: boolean;
  warning?: string;
}> {
  if (articles.length === 0) {
    return { items: [], aiEnhanced: false };
  }

  const ai = getGeminiClient(overrideApiKey);
  if (!ai || !prefs.useAiNewsCuration) {
    return {
      items: fallbackCategorizeNews(articles, prefs.newsLimit, prefs.topics),
      aiEnhanced: false,
      warning: !ai
        ? "GEMINI_API_KEY is not configured yet. Showing direct RSS feed summaries."
        : undefined,
    };
  }

  const candidatePool = articles.slice(0, 18);
  const allowedTopics = prefs.topics.length > 0 ? prefs.topics : ["Equities"];
  const isDetailed = prefs.summaryDepth === "detailed";
  const depthInstruction = isDetailed
    ? "Write a crisp 2-3 sentence summary explaining market impact and context."
    : "Write a tight 1-2 sentence investor summary.";

  const takeawaySchema = isDetailed
    ? `\n  "investorTakeaway": "short 6-12 word takeaway",`
    : "";

  const prompt = `You are a senior institutional investment editor.
Filter and annotate the following financial news candidates for an investor with these preferences:
- Markets: ${prefs.markets.join(", ")}
- Focus Topics: ${allowedTopics.join(", ")}
- Watchlist Tickers: ${prefs.watchlist.join(", ")}

Rules:
1. Select up to ${prefs.newsLimit} most relevant investment/market articles. Prioritize stories affecting equities, macro policy, earnings, rates, or the user's watchlist/topics. Skip fluff or irrelevant lifestyle stories.
2. ${depthInstruction}
3. Assign "category" STRICTLY from the user's Focus Topics: ${allowedTopics.join(", ")}. Pick the closest matching topic from that exact list only.
4. Assign sentiment strictly from: "Bullish", "Bearish", "Neutral".
5. Return ONLY a JSON array sorted by relevanceScore (5 = highest, 1 = lowest). Schema per item:
{
  "id": "exact id from input",
  "category": "string",
  "sentiment": "Bullish" | "Bearish" | "Neutral",
  "aiSummary": "string",${takeawaySchema}
  "relevanceScore": 1-5,
  "relatedTickers": ["optional ticker symbols"]
}

Candidates:
${JSON.stringify(
    candidatePool.map((a) => ({
      id: a.id,
      title: a.title,
      source: a.source,
      region: a.region,
      snippet: a.snippet.slice(0, 140),
    }))
  )}`;

  try {
    const response = await generateJsonWithFallback(
      ai,
      prompt,
      0,
      NEWS_MODEL_FALLBACKS
    );

    const parsed = safeParseJson<GeminiCuratedRow[]>(response.text);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return {
        items: fallbackCategorizeNews(articles, prefs.newsLimit, prefs.topics),
        aiEnhanced: false,
        warning: "Gemini returned an unexpected format; showing direct feed items.",
      };
    }

    const byId = new Map(candidatePool.map((a) => [a.id, a]));
    const curated: FinancialNewsItem[] = [];

    for (const row of parsed) {
      const original = byId.get(row.id);
      if (!original) continue;
      const mappedCategory = allowedTopics.includes(row.category as (typeof allowedTopics)[number])
        ? row.category
        : allowedTopics[0];
      curated.push({
        id: original.id,
        title: original.title,
        source: original.source,
        url: original.url,
        publishedAt: original.publishedAt,
        region: original.region,
        category: mappedCategory,
        sentiment:
          row.sentiment === "Bullish" || row.sentiment === "Bearish"
            ? row.sentiment
            : "Neutral",
        aiSummary: row.aiSummary || original.snippet || original.title,
        investorTakeaway: row.investorTakeaway,
        relevanceScore: row.relevanceScore ?? 3,
        relatedTickers: Array.isArray(row.relatedTickers)
          ? row.relatedTickers.slice(0, 4)
          : undefined,
      });
    }

    if (curated.length === 0) {
      return {
        items: fallbackCategorizeNews(articles, prefs.newsLimit, prefs.topics),
        aiEnhanced: false,
      };
    }

    // Keep deterministic newest-first order so identical refreshes never reshuffle stories
    curated.sort((a, b) => {
      const timeDiff =
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      const scoreDiff = (b.relevanceScore ?? 3) - (a.relevanceScore ?? 3);
      return scoreDiff !== 0 ? scoreDiff : a.id.localeCompare(b.id);
    });

    return { items: curated.slice(0, prefs.newsLimit), aiEnhanced: true };
  } catch (err) {
    console.error("Gemini news curation error:", err);
    return {
      items: fallbackCategorizeNews(articles, prefs.newsLimit, prefs.topics),
      aiEnhanced: false,
      warning: "Gemini curation temporarily unavailable; showing direct market feeds.",
    };
  }
}

export async function analyzeStockWithGemini(
  detail: StockDetailResponse,
  overrideApiKey?: string
): Promise<StockAiAnalysis> {
  const ai = getGeminiClient(overrideApiKey);
  if (!ai) {
    throw new Error(
      "GEMINI_API_KEY is missing. Add it to dashboard/.env.local (or Vercel env vars) to enable AI stock analysis."
    );
  }

  const { quote, history, companyNews } = detail;
  const firstClose = history[0]?.close ?? quote.previousClose;
  const lastClose = history[history.length - 1]?.close ?? quote.price;
  const periodReturnPct =
    firstClose > 0 ? (((lastClose - firstClose) / firstClose) * 100).toFixed(2) : "N/A";

  const prompt = `You are a disciplined equity research analyst. Provide an objective, grounded investment analysis for ${quote.name} (${quote.symbol}).

Live Market Snapshot:
- Exchange / Currency: ${quote.exchange} (${quote.currency})
- Current Price: ${formatCurrency(quote.price, quote.currency)} (${quote.changePercent >= 0 ? "+" : ""}${quote.changePercent.toFixed(2)}% today)
- Selected Chart Trend Change: ${periodReturnPct}%
- 52-Week Range: ${formatCurrency(quote.fiftyTwoWeekLow, quote.currency)} to ${formatCurrency(quote.fiftyTwoWeekHigh, quote.currency)}
- Market Cap: ${formatCompactNumber(quote.marketCap, quote.currency)}
- Trailing P/E: ${quote.trailingPE?.toFixed(2) ?? "N/A"} | Forward P/E: ${quote.forwardPE?.toFixed(2) ?? "N/A"}
- EPS (TTM): ${quote.eps?.toFixed(2) ?? "N/A"} | Beta: ${quote.beta?.toFixed(2) ?? "N/A"}
- Dividend Yield: ${quote.dividendYield !== null ? `${quote.dividendYield.toFixed(2)}%` : "N/A"}

Recent Headlines:
${companyNews.length > 0
      ? companyNews.map((n) => `- ${n.title} (${n.publisher})`).join("\n")
      : "- No recent company-specific headlines available."
    }

Return ONLY valid JSON matching this exact structure:
{
  "stance": "Constructive" | "Balanced" | "Cautious",
  "headlineThesis": "One sharp sentence summarizing the current setup",
  "businessSummary": "2-3 sentences on company positioning, revenue drivers, and current momentum",
  "bullCase": ["point 1", "point 2", "point 3"],
  "bearCase": ["risk 1", "risk 2", "risk 3"],
  "valuationContext": "2 sentences interpreting its P/E, 52W positioning, and market expectations",
  "catalystsToWatch": ["catalyst 1", "catalyst 2", "catalyst 3"]
}`;

  const response = await generateJsonWithFallback(
    ai,
    prompt,
    0.25,
    ANALYSIS_MODEL_FALLBACKS
  );

  const parsed = safeParseJson<Omit<StockAiAnalysis, "symbol" | "generatedAt">>(
    response.text
  );

  if (!parsed || !parsed.headlineThesis) {
    throw new Error("Unable to parse structured analysis from Gemini response.");
  }

  return {
    symbol: quote.symbol,
    generatedAt: new Date().toISOString(),
    stance:
      parsed.stance === "Constructive" || parsed.stance === "Cautious"
        ? parsed.stance
        : "Balanced",
    headlineThesis: parsed.headlineThesis,
    businessSummary: parsed.businessSummary,
    bullCase: Array.isArray(parsed.bullCase) ? parsed.bullCase.slice(0, 4) : [],
    bearCase: Array.isArray(parsed.bearCase) ? parsed.bearCase.slice(0, 4) : [],
    valuationContext: parsed.valuationContext,
    catalystsToWatch: Array.isArray(parsed.catalystsToWatch)
      ? parsed.catalystsToWatch.slice(0, 4)
      : [],
  };
}
