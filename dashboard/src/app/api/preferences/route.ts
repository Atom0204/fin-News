import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { getSupabaseAdmin, OWNER_PROFILE_KEY } from "@/lib/supabase";
import { DashboardPreferences, ThemeMode } from "@/types/dashboard";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { persistedInCloud: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { data, error } = await supabase
      .from("user_preferences")
      .select("preferences, theme, updated_at")
      .eq("profile_key", OWNER_PROFILE_KEY)
      .maybeSingle();

    if (error) {
      console.error("Supabase GET preferences error:", error);
      return NextResponse.json(
        { error: "Failed to load saved preferences from database." },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        {
          persistedInCloud: true,
          preferences: null,
          theme: null,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const mergedPrefs: DashboardPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(data.preferences as Partial<DashboardPreferences>),
    };

    return NextResponse.json(
      {
        persistedInCloud: true,
        preferences: mergedPrefs,
        theme: (data.theme === "dark" ? "dark" : "light") as ThemeMode,
        updatedAt: data.updated_at,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Preferences GET error:", err);
    return NextResponse.json(
      { error: "Unexpected error reading cloud preferences." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ persistedInCloud: false });
  }

  try {
    const body = (await request.json()) as {
      preferences?: Partial<DashboardPreferences>;
      theme?: ThemeMode;
    };

    const nextPrefs: DashboardPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(body.preferences ?? {}),
    };
    const nextTheme: ThemeMode = body.theme === "dark" ? "dark" : "light";
    const updatedAt = new Date().toISOString();

    const { error } = await supabase.from("user_preferences").upsert(
      {
        profile_key: OWNER_PROFILE_KEY,
        preferences: nextPrefs,
        theme: nextTheme,
        updated_at: updatedAt,
      },
      { onConflict: "profile_key" }
    );

    if (error) {
      console.error("Supabase PUT preferences error:", error);
      return NextResponse.json(
        { error: "Failed to save preferences to database." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      persistedInCloud: true,
      preferences: nextPrefs,
      theme: nextTheme,
      updatedAt,
    });
  } catch (err) {
    console.error("Preferences PUT error:", err);
    return NextResponse.json(
      { error: "Unexpected error saving cloud preferences." },
      { status: 500 }
    );
  }
}
