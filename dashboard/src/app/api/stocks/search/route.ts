import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import { searchStocks } from "@/lib/market-data";

export async function GET(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";

  if (!query.trim()) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchStocks(query);
    return NextResponse.json({ results });
  } catch (error) {
    console.error("Stock search error:", error);
    return NextResponse.json(
      { error: "Unable to search stock symbols right now." },
      { status: 500 }
    );
  }
}
