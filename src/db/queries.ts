import { sql } from "kysely";
import { computeStoryHotScore } from "@/lib/ranking";
import { community, type StoryRow } from "./community";
import { onNeon } from "./pg/neon";
import { DEFAULT_WATCHLIST_KEYWORDS, DEFAULT_WATCHLIST_TOPICS } from "@/lib/constants";
import { parseJson } from "@/lib/utils";
import type {
  CommentNode,
  CommentStance,
  CoverVariant,
  MarketSnapshot,
  PollOption,
  PollRecord,
  ReactionKind,
  RepoStats,
  ScienceDiscipline,
  StoryCategory,
  StoryRecord,
  WatchlistConfig,
} from "@/types";

function mapStory(
  row: StoryRow,
  reactionsByStory?: Map<number, ReactionKind[]>,
  bookmarkedSet?: Set<number>,
): StoryRecord {
  const repoStats = parseJson<RepoStats>(row.repoStatsJson ?? "{}", {});
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    crispyTake: parseJson<string[]>(row.crispyTakeJson, []),
    whyItMatters: row.whyItMatters,
    bullCase:
      row.bullCase || "Reduces latency or unit cost immediately for production engineering teams.",
    bearCase:
      row.bearCase ||
      "Early-stage tooling risk; watch real-world reliability and total cost at scale.",
    signalScore: row.signalScore ?? 78,
    body: row.body,
    category: row.category as StoryCategory,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    domain: row.domain,
    author: row.author,
    readMinutes: row.readMinutes,
    coverVariant: row.coverVariant as CoverVariant,
    isFeatured: Boolean(row.isFeatured),
    isBreaking: Boolean(row.isBreaking),
    upvotes: row.upvotes,
    fireCount: row.fireCount,
    mindblownCount: row.mindblownCount,
    bullishCount: row.bullishCount,
    skepticCount: row.skepticCount ?? 0,
    commentCount: row.commentCount,
    repoStats,
    imageUrl: repoStats.imageUrl ?? null,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    myReactions: reactionsByStory?.get(row.id) ?? [],
    hasBookmarked: bookmarkedSet ? bookmarkedSet.has(row.id) : false,
  };
}

async function loadReaderState(readerId?: string) {
  const reactionsByStory = new Map<number, ReactionKind[]>();
  const bookmarkedSet = new Set<number>();
  if (!readerId) return { reactionsByStory, bookmarkedSet };

  const db = community();
  const [rRows, bRows] = await Promise.all([
    db
      .selectFrom("storyReactions")
      .select(["storyId", "reaction"])
      .where("readerId", "=", readerId)
      .execute(),
    db.selectFrom("bookmarks").select("storyId").where("readerId", "=", readerId).execute(),
  ]);
  for (const r of rRows) {
    const arr = reactionsByStory.get(r.storyId) ?? [];
    arr.push(r.reaction as ReactionKind);
    reactionsByStory.set(r.storyId, arr);
  }

  for (const b of bRows) {
    bookmarkedSet.add(b.storyId);
  }

  return { reactionsByStory, bookmarkedSet };
}

// The publication only needs a few recent headlines, without bodies or reader state.
export async function getFeedHeadlines() {
  const recent = await community()
    .selectFrom("stories")
    .select(["slug", "title", "sourceName", "publishedAt"])
    .where("category", "in", ["Dev", "Tech", "AI"])
    .where("sourceName", "!=", "Community")
    .orderBy("publishedAt", "desc")
    .limit(24)
    .execute();

  // Give different sources a turn before repeating one.
  const sources = new Set<string>();
  const picks: typeof recent = [];
  for (const story of recent) {
    if (sources.has(story.sourceName)) continue;
    sources.add(story.sourceName);
    picks.push(story);
    if (picks.length === 3) return picks;
  }
  return [...picks, ...recent.filter((story) => !picks.includes(story))].slice(0, 3);
}

export async function getStories(options?: {
  category?: string;
  source?: string;
  discipline?: ScienceDiscipline;
  sort?: "trending" | "latest" | "discussed" | "signal" | "top";
  query?: string;
  limit?: number;
  readerId?: string;
}) {
  let query = community().selectFrom("stories").selectAll();
  if (options?.category && !["All", "Trending"].includes(options.category))
    query = query.where("category", "=", options.category);
  if (options?.discipline)
    query = query.where("repoStatsJson", "like", `%"scienceDiscipline":"${options.discipline}"%`);
  if (options?.source && options.source !== "All")
    query = query.where("sourceName", "=", options.source);
  if (options?.query?.trim()) {
    const pattern = "%" + options.query.trim() + "%";
    const op = onNeon() ? "ilike" : "like";
    query = query.where((eb) =>
      eb.or(
        (["title", "summary", "category", "sourceName"] as const).map((field) =>
          eb(field, op, pattern),
        ),
      ),
    );
  }
  const sort = {
    latest: "publishedAt",
    discussed: "commentCount",
    signal: "signalScore",
    trending: "upvotes",
    top: "upvotes",
  } as const;
  const order = sort[options?.sort ?? "trending"];
  const trending = !options?.sort || options.sort === "trending";
  const limit = options?.limit ?? 80;
  const [rows, { reactionsByStory, bookmarkedSet }] = await Promise.all([
    query
      .orderBy(order, "desc")
      .$if(order !== "publishedAt", (q) => q.orderBy("publishedAt", "desc"))
      .limit(trending ? Math.max(350, limit) : limit)
      .execute(),
    loadReaderState(options?.readerId),
  ]);
  const stories = rows.map((r) => mapStory(r, reactionsByStory, bookmarkedSet));
  if (!trending) return stories;
  const nowMs = Date.now();
  return stories
    .map((story) => ({
      story,
      score: computeStoryHotScore({
        upvotes: story.upvotes,
        commentCount: story.commentCount,
        publishedAt: story.publishedAt,
        hnComments: story.repoStats?.hnComments,
        nowMs,
      }),
    }))
    .sort((a, b) => b.score - a.score || b.story.upvotes - a.story.upvotes)
    .slice(0, limit)
    .map(({ story }) => story);
}

export async function getStoryBySlug(slug: string, readerId?: string) {
  const [row, { reactionsByStory, bookmarkedSet }] = await Promise.all([
    community().selectFrom("stories").selectAll().where("slug", "=", slug).executeTakeFirst(),
    loadReaderState(readerId),
  ]);
  if (!row) return null;
  return mapStory(row, reactionsByStory, bookmarkedSet);
}

export async function getMarketSnapshots(): Promise<MarketSnapshot[]> {
  const rows = await community().selectFrom("marketSnapshots").selectAll().orderBy("id").execute();
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    price: r.price,
    changePct: r.changePct,
    kind: r.kind as "crypto" | "tech" | "index",
    sparkline: parseJson<number[]>(r.sparklineJson, []),
    isLive: Boolean(r.isLive),
    updatedAt: r.updatedAt,
  }));
}

export async function getPolls(readerId?: string): Promise<PollRecord[]> {
  const db = community();
  const rows = await db.selectFrom("polls").selectAll().orderBy("id", "desc").execute();
  const voteMap = new Map<number, number>();
  if (readerId) {
    const votes = await db
      .selectFrom("pollVotes")
      .select(["pollId", "optionIndex"])
      .where("readerId", "=", readerId)
      .execute();
    for (const v of votes) {
      voteMap.set(v.pollId, v.optionIndex);
    }
  }
  return rows.map((r) => ({
    id: r.id,
    question: r.question,
    category: r.category as StoryCategory,
    options: parseJson<PollOption[]>(r.optionsJson, []),
    totalVotes: r.totalVotes,
    myVoteIndex: voteMap.has(r.id) ? voteMap.get(r.id)! : null,
    createdAt: r.createdAt,
  }));
}

export async function getStoryComments(storyId: number): Promise<CommentNode[]> {
  const rows = await community()
    .selectFrom("comments")
    .selectAll()
    .where("storyId", "=", storyId)
    .orderBy("createdAt")
    .execute();
  const map = new Map<number, CommentNode>();
  const roots: CommentNode[] = [];

  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      storyId: r.storyId,
      parentId: r.parentId ?? null,
      authorName: r.authorName,
      authorTag: r.authorTag,
      stance: (r.stance as CommentStance) || "Member",
      body: r.body,
      upvotes: r.upvotes,
      createdAt: r.createdAt,
      replies: [],
    });
  }

  for (const node of Array.from(map.values())) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export async function getSavedStories(readerId?: string): Promise<StoryRecord[]> {
  if (!readerId) return [];
  const [rows, state] = await Promise.all([
    community()
      .selectFrom("stories")
      .innerJoin("bookmarks", "bookmarks.storyId", "stories.id")
      .selectAll("stories")
      .where("bookmarks.readerId", "=", readerId)
      .orderBy("bookmarks.createdAt", "desc")
      .execute(),
    loadReaderState(readerId),
  ]);
  return rows.map((row) => mapStory(row, state.reactionsByStory, state.bookmarkedSet));
}

export async function getWatchlist(readerId?: string): Promise<WatchlistConfig> {
  const row = readerId
    ? await community()
        .selectFrom("watchlists")
        .selectAll()
        .where("readerId", "=", readerId)
        .executeTakeFirst()
    : null;
  if (!row) {
    return {
      topics: DEFAULT_WATCHLIST_TOPICS,
      keywords: DEFAULT_WATCHLIST_KEYWORDS,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    topics: parseJson<StoryCategory[]>(row.topicsJson, DEFAULT_WATCHLIST_TOPICS),
    keywords: parseJson<string[]>(row.keywordsJson, DEFAULT_WATCHLIST_KEYWORDS),
    updatedAt: row.updatedAt,
  };
}

export async function saveWatchlist(
  readerId: string,
  topics: StoryCategory[],
  keywords: string[],
): Promise<WatchlistConfig> {
  const now = new Date().toISOString();
  const values = {
    topicsJson: JSON.stringify(topics),
    keywordsJson: JSON.stringify(keywords),
    updatedAt: now,
  };
  await community()
    .insertInto("watchlists")
    .values({ readerId, ...values })
    .onConflict((c) => c.column("readerId").doUpdateSet(values))
    .execute();
  return { topics, keywords, updatedAt: now };
}

// Include a new discussion immediately, even before its first response. Imported
// stories enter the forum when a reader actually joins the conversation.
export async function getForumThreads(unanswered = false, limit = 60) {
  const query = community()
    .selectFrom("stories")
    .leftJoin("comments as reply", (join) =>
      join.on((eb) =>
        eb(
          "reply.id",
          "=",
          eb
            .selectFrom("comments as c")
            .select("c.id")
            .whereRef("c.storyId", "=", "stories.id")
            .orderBy("c.createdAt", "desc")
            .orderBy("c.id", "desc")
            .limit(1),
        ),
      ),
    )
    .select([
      "stories.slug",
      "stories.title",
      "stories.author",
      "stories.category",
      "stories.sourceName as source",
      "stories.summary",
      "stories.commentCount as count",
      "reply.authorName as lastAuthor",
      "reply.body as lastReply",
    ])
    .select((eb) => eb.fn.coalesce("reply.createdAt", "stories.publishedAt").as("activity"));
  return (
    unanswered
      ? query.where("stories.sourceName", "=", "Community").where("stories.commentCount", "=", 0)
      : query.where((eb) =>
          eb.or([eb("stories.sourceName", "=", "Community"), eb("stories.commentCount", ">", 0)]),
        )
  )
    .orderBy("activity", "desc")
    .orderBy("stories.id", "desc")
    .limit(limit)
    .execute();
}

export async function getRecentForumHighlights(limit = 6) {
  const rows = await community()
    .selectFrom("comments")
    .innerJoin("stories", "stories.id", "comments.storyId")
    .select([
      "comments.id as commentId",
      "comments.authorName",
      "comments.authorTag",
      "comments.stance",
      "comments.body",
      "comments.upvotes",
      "comments.createdAt",
      "stories.title as storyTitle",
      "stories.slug as storySlug",
      "stories.category",
    ])
    .orderBy("comments.upvotes", "desc")
    .orderBy("comments.createdAt", "desc")
    .limit(limit)
    .execute();
  return rows.map((row) => ({
    ...row,
    stance: (row.stance || "Member") as CommentStance,
    category: row.category as StoryCategory,
  }));
}

export async function getLastSyncInfo() {
  const db = community();
  const [last, stories, comments] = await Promise.all([
    db
      .selectFrom("syncRuns")
      .select(["source", "createdAt"])
      .orderBy("id", "desc")
      .executeTakeFirst(),
    db
      .selectFrom("stories")
      .select((eb) => eb.fn.countAll().as("n"))
      .executeTakeFirstOrThrow(),
    db
      .selectFrom("comments")
      .select((eb) => eb.fn.countAll().as("n"))
      .executeTakeFirstOrThrow(),
  ]);
  return {
    lastSyncedAt: last?.createdAt ?? null,
    lastSource: last?.source ?? null,
    totalStories: Number(stories.n),
    totalComments: Number(comments.n),
  };
}

export interface CommentPreview {
  commentId: number;
  storyId: number;
  authorName: string;
  authorTag: string;
  stance: CommentStance;
  body: string;
  upvotes: number;
  createdAt: string;
}

export async function getTopCommentPreviews(): Promise<Record<number, CommentPreview>> {
  const ranked = community()
    .selectFrom("comments")
    .selectAll()
    .select(
      sql<number>`row_number() over (partition by story_id order by upvotes desc, created_at desc, id desc)`.as(
        "rank",
      ),
    )
    .as("ranked");
  const rows = await community().selectFrom(ranked).selectAll().where("rank", "=", 1).execute();
  const previews: Record<number, CommentPreview> = {};
  for (const r of rows) {
    if (previews[r.storyId]) continue;
    previews[r.storyId] = {
      commentId: r.id,
      storyId: r.storyId,
      authorName: r.authorName,
      authorTag: r.authorTag,
      stance: (r.stance as CommentStance) || "Member",
      body: r.body,
      upvotes: r.upvotes,
      createdAt: r.createdAt,
    };
  }
  return previews;
}
