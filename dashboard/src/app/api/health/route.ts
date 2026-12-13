import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      pinProtected: Boolean(process.env.DASHBOARD_PIN?.trim()),
      supabaseConfigured: isSupabaseConfigured(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;
  return NextResponse.json({ ok: true });
}
