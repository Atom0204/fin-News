import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { analyzeStockWithGemini } from "@/lib/gemini";
import { getStockDetail } from "@/lib/market-data";
import { ChartRange } from "@/types/dashboard";

export async function POST(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  try {
    const body = (await request.json()) as {
      symbol?: string;
      range?: ChartRange;
    };

    const symbol = body.symbol?.trim();
    if (!symbol) {
      return NextResponse.json(
        { error: "Ticker symbol is required." },
        { status: 400 }
      );
    }

    const overrideApiKey = request.headers.get("x-gemini-api-key") ?? undefined;
    const detail = await getStockDetail(symbol, body.range ?? "1M");
    const analysis = await analyzeStockWithGemini(detail, overrideApiKey);
    return NextResponse.json(analysis);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyze stock.";
    console.error("Stock analysis error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
