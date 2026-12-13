import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { getQuotes } from "@/lib/market-data";

export async function GET(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const symbolsParam = searchParams.get("symbols") ?? "";
  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (symbols.length === 0) {
    return NextResponse.json({ quotes: [], fetchedAt: new Date().toISOString() });
  }

  try {
    const quotes = await getQuotes(symbols);
    return NextResponse.json({
      quotes,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Batch quotes error:", error);
    return NextResponse.json(
      { error: "Failed to fetch live market quotes." },
      { status: 500 }
    );
  }
}
