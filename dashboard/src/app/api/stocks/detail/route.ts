import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { getStockDetail } from "@/lib/market-data";
import { ChartRange } from "@/types/dashboard";

const VALID_RANGES: ChartRange[] = ["1D", "5D", "1M", "6M", "1Y", "5Y"];

export async function GET(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol")?.trim() ?? "";
  const rangeParam = (searchParams.get("range")?.toUpperCase() ?? "1M") as ChartRange;
  const range = VALID_RANGES.includes(rangeParam) ? rangeParam : "1M";

  if (!symbol) {
    return NextResponse.json(
      { error: "Query parameter 'symbol' is required." },
      { status: 400 }
    );
  }

  try {
    const detail = await getStockDetail(symbol, range);
    return NextResponse.json(detail);
  } catch (error) {
    console.error(`Stock detail error for ${symbol}:`, error);
    return NextResponse.json(
      { error: `Could not load market data for ${symbol}.` },
      { status: 500 }
    );
  }
}
