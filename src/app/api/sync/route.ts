import { NextResponse } from "next/server";
import { syncLiveEverything, syncLiveIfStale } from "@/lib/live-sync";
import { getFeedHeadlines, getLastSyncInfo, getMarketSnapshots, getStories } from "@/db/queries";
import { internalError } from "@/lib/api-utils";
import { getReaderIdFromCookies } from "@/lib/reader";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const auto = searchParams.get("auto") === "1";
    const includeFeed = searchParams.get("includeFeed") === "1";

    let staleRes = {
      triggered: false,
      insertedStories: 0,
      updatedMarkets: 0,
      lastSyncedAt: null as string | null,
    };

    if (auto) {
      staleRes = await syncLiveIfStale(120_000);
    }

    if (searchParams.get("preview") === "1") {
      return NextResponse.json({ headlines: await getFeedHeadlines() });
    }

    const info = await getLastSyncInfo();
    const markets = await getMarketSnapshots();
    const readerId = await getReaderIdFromCookies();
    const stories =
      staleRes.triggered || includeFeed
        ? await getStories({ sort: "trending", limit: 350, readerId })
        : undefined;

    return NextResponse.json({
      ok: true,
      ...info,
      triggered: staleRes.triggered,
      insertedStories: staleRes.insertedStories,
      updatedMarkets: staleRes.updatedMarkets,
      markets,
      ...(stories ? { stories } : {}),
    });
  } catch (err: unknown) {
    return internalError("GET /api/sync", err, "Failed to read live sync status.");
  }
}

export async function POST() {
  try {
    const result = await syncLiveEverything();
    const readerId = await getReaderIdFromCookies();
    const stories = await getStories({ sort: "trending", limit: 350, readerId });
    const markets = await getMarketSnapshots();

    return NextResponse.json({
      ok: true,
      ...result,
      stories,
      markets,
      syncedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return internalError("POST /api/sync", err, "Live sync failed.");
  }
}
