import {
  getLastSyncInfo,
  getMarketSnapshots,
  getPolls,
  getRecentForumHighlights,
  getStories,
  getTopCommentPreviews,
  getWatchlist,
} from "@/db/queries";
import { getReaderIdFromCookies } from "@/lib/reader";
import { DiscoverClient } from "@/components/feed/DiscoverClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Live feed",
  description:
    "Browse tech news, open-source releases and developer discussions by topic and source.",
};

export default async function FeedPage() {
  const readerId = await getReaderIdFromCookies();
  const [stories, markets, polls, watchlist, highlights, commentPreviews, syncInfo] =
    await Promise.all([
      getStories({ sort: "trending", limit: 350, readerId }),
      getMarketSnapshots(),
      getPolls(readerId),
      getWatchlist(readerId),
      getRecentForumHighlights(6),
      getTopCommentPreviews(),
      getLastSyncInfo(),
    ]);

  return (
    <DiscoverClient
      initialStories={stories}
      initialMarkets={markets}
      initialPolls={polls}
      initialWatchlist={watchlist}
      initialHighlights={highlights}
      initialCommentPreviews={commentPreviews}
      initialLastSyncedAt={syncInfo.lastSyncedAt}
    />
  );
}
