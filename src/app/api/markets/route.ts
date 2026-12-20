import { NextResponse } from "next/server";
import { getMarketSnapshots } from "@/db/queries";
import { syncLiveMarketsIfStale } from "@/lib/live-sync";
import { fetchExpandedMarkets } from "@/lib/market-intel";
import { internalError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const full = searchParams.get("full") === "1";
    const refresh = searchParams.get("refresh") === "1";

    await syncLiveMarketsIfStale(120_000);
    const markets = await getMarketSnapshots();

    if (!full) {
      return NextResponse.json({ markets });
    }

    const expanded = await fetchExpandedMarkets(refresh);
    return NextResponse.json({
      markets,
      assets: expanded.assets,
      overview: expanded.overview,
    });
  } catch (err: unknown) {
    return internalError("GET /api/markets", err, "Failed to load market quotes.");
  }
}
