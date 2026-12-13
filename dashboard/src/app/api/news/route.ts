import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { curateInvestmentNewsWithGemini } from "@/lib/gemini";
import { fetchRawInvestmentNews } from "@/lib/news-sources";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { DashboardPreferences, NewsApiResponse } from "@/types/dashboard";

interface CachedEntry {
  key: string;
  candidateFingerprint: string;
  expiresAt: number;
  payload: NewsApiResponse;
}

const NEWS_CACHE_TTL_MS = 3 * 60 * 1000;
let memoryCache: CachedEntry | null = null;

export async function POST(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      preferences?: Partial<DashboardPreferences>;
      forceRefresh?: boolean;
    };

    const prefs: DashboardPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(body.preferences ?? {}),
    };

    const overrideApiKey = request.headers.get("x-gemini-api-key") ?? undefined;
    const hasEffectiveKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() || overrideApiKey?.trim()
    );

    const cacheKey = JSON.stringify({
      markets: prefs.markets,
      topics: prefs.topics,
      watchlist: prefs.watchlist,
      newsLimit: prefs.newsLimit,
      summaryDepth: prefs.summaryDepth,
      useAiNewsCuration: prefs.useAiNewsCuration,
      hasEffectiveKey,
    });

    if (
      !body.forceRefresh &&
      memoryCache &&
      memoryCache.key === cacheKey &&
      memoryCache.expiresAt > Date.now()
    ) {
      return NextResponse.json(memoryCache.payload);
    }

    const { articles: rawArticles, sourcesSummary } =
      await fetchRawInvestmentNews(prefs, Boolean(body.forceRefresh));
    const candidateFingerprint = rawArticles.map((a) => a.id).join("|");

    // If feeds returned the exact same headlines as the previous check, keep stable order & avoid redundant Gemini re-ranking
    if (
      memoryCache &&
      memoryCache.key === cacheKey &&
      memoryCache.candidateFingerprint === candidateFingerprint
    ) {
      const stablePayload: NewsApiResponse = {
        ...memoryCache.payload,
        fetchedAt: new Date().toISOString(),
        sourcesSummary,
        statusNote: "All sources checked — no newer headlines published yet.",
      };
      memoryCache = {
        ...memoryCache,
        expiresAt: Date.now() + NEWS_CACHE_TTL_MS,
        payload: stablePayload,
      };
      return NextResponse.json(stablePayload);
    }

    const previousIds = new Set(
      memoryCache?.candidateFingerprint
        ? memoryCache.candidateFingerprint.split("|")
        : []
    );
    const newArticleCount =
      previousIds.size > 0
        ? rawArticles.filter((a) => !previousIds.has(a.id)).length
        : 0;

    const curated = await curateInvestmentNewsWithGemini(
      rawArticles,
      prefs,
      overrideApiKey
    );

    const payload: NewsApiResponse = {
      items: curated.items,
      fetchedAt: new Date().toISOString(),
      aiEnhanced: curated.aiEnhanced,
      warning: curated.warning,
      sourcesSummary,
      statusNote:
        body.forceRefresh && newArticleCount > 0
          ? `Added ${newArticleCount} newly published headline${newArticleCount === 1 ? "" : "s"}.`
          : undefined,
    };

    memoryCache = {
      key: cacheKey,
      candidateFingerprint,
      expiresAt: Date.now() + NEWS_CACHE_TTL_MS,
      payload,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("News API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch financial news feeds." },
      { status: 500 }
    );
  }
}
