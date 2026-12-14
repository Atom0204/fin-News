import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { curateInvestmentNewsWithGemini } from "@/lib/gemini";
import { fetchRawInvestmentNews } from "@/lib/news-sources";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { getSupabaseAdmin } from "@/lib/supabase";
import { DashboardPreferences, NewsApiResponse } from "@/types/dashboard";

interface CachedEntry {
  key: string;
  candidateFingerprint: string;
  expiresAt: number;
  payload: NewsApiResponse;
}

const NEWS_CACHE_TTL_MS = 5 * 60 * 1000;
const CLOUD_NEWS_CACHE_TTL_MS = 15 * 60 * 1000;
let memoryCache: CachedEntry | null = null;

async function readCloudNewsCache(cacheKey: string): Promise<CachedEntry | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("news_cache")
      .select("candidate_fingerprint, payload, updated_at")
      .eq("cache_key", cacheKey)
      .maybeSingle();

    if (error || !data || !data.payload) return null;
    const updatedMs = new Date(data.updated_at as string).getTime();
    if (!Number.isFinite(updatedMs)) return null;

    return {
      key: cacheKey,
      candidateFingerprint: String(data.candidate_fingerprint ?? ""),
      expiresAt: updatedMs + CLOUD_NEWS_CACHE_TTL_MS,
      payload: data.payload as NewsApiResponse,
    };
  } catch {
    return null;
  }
}

async function writeCloudNewsCache(entry: CachedEntry): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    await supabase.from("news_cache").upsert(
      {
        cache_key: entry.key,
        candidate_fingerprint: entry.candidateFingerprint,
        payload: entry.payload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "cache_key" }
    );
  } catch {
    // Ignore cleanly if news_cache table hasn't been created yet
  }
}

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

    if (!body.forceRefresh) {
      if (
        memoryCache &&
        memoryCache.key === cacheKey &&
        memoryCache.expiresAt > Date.now()
      ) {
        return NextResponse.json(memoryCache.payload);
      }

      // Cold-start fallback: serve recent Supabase-cached digest in ~150ms
      const cloudEntry = await readCloudNewsCache(cacheKey);
      if (cloudEntry && cloudEntry.expiresAt > Date.now()) {
        memoryCache = {
          ...cloudEntry,
          expiresAt: Date.now() + NEWS_CACHE_TTL_MS,
        };
        return NextResponse.json(cloudEntry.payload);
      }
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
      void writeCloudNewsCache(memoryCache);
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
    void writeCloudNewsCache(memoryCache);

    return NextResponse.json(payload);
  } catch (error) {
    console.error("News API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch financial news feeds." },
      { status: 500 }
    );
  }
}
