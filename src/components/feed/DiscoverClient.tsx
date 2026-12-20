"use client";
import { memberFetch, useMember } from "../auth/MemberProvider";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CATEGORIES,
  CATEGORY_STYLE,
  LIVE_SOURCES,
  SCIENCE_DISCIPLINES,
  SCIENCE_DISCIPLINE_META,
  STANCE_META,
} from "@/lib/constants";
import { computeStoryHotScore } from "@/lib/ranking";
import { resolveStoryScienceDiscipline } from "@/lib/science-discipline";
import { cacheStoriesInBrowser } from "@/lib/story-cache";
import { cn, formatRelativeTime } from "@/lib/utils";
import type {
  CommentStance,
  MarketSnapshot,
  PollRecord,
  ScienceDiscipline,
  StoryCategory,
  StoryRecord,
  WatchlistConfig,
} from "@/types";
import type { CommentPreview } from "@/db/queries";

import { TopicRail } from "../publication/TopicRail";
import { CommunityHeader } from "../publication/CommunityHeader";
import { WeeklySignup } from "../publication/Newsletter";
import { PulseWindow } from "./PulseWindow";
import { StoryCover } from "./StoryCover";
import { Avatar, SourceMark } from "./Marks";
import { MarketPulse } from "@/components/markets/MarketPulse";
import { RadarModal } from "@/components/feed/RadarModal";
import { QuickReadModal } from "@/components/stories/QuickReadModal";
import { PollCard } from "@/components/polls/PollCard";
import { ExtensionModal } from "@/components/extension/ExtensionSetupCard";
import {
  ArrowBigUp,
  ArrowUpRight,
  Award,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock3,
  Download,
  ExternalLink,
  Flame,
  GitBranch,
  List,
  MessageCircle,
  MessagesSquare,
  PanelsTopLeft,
  Plus,
  Puzzle,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

type FilterCategory = "All" | "My Topics" | StoryCategory;
type ScienceFilter = "all" | ScienceDiscipline;
type SortMode = "trending" | "latest" | "discussed" | "top";
type LensMode = "all" | "signal" | "repos" | "papers" | "saved";
const PAPER_SOURCES = new Set([
  "Hugging Face Papers",
  "arXiv",
  "Nature",
  "Quanta Magazine",
  "Phys.org",
  "OpenAlex",
]);
type ViewMode = "editorial" | "compact";

export interface HighlightItem {
  commentId: number;
  authorName: string;
  authorTag: string;
  stance: CommentStance;
  body: string;
  upvotes: number;
  createdAt: string;
  storyTitle: string;
  storySlug: string;
  category: StoryCategory;
}

interface DiscoverClientProps {
  initialStories: StoryRecord[];
  initialMarkets: MarketSnapshot[];
  initialPolls: PollRecord[];
  initialWatchlist: WatchlistConfig;
  initialHighlights: HighlightItem[];
  initialCommentPreviews: Record<number, CommentPreview>;
  initialLastSyncedAt?: string | null;
}

function renderSourceStat(story: StoryRecord): string | null {
  if (story.repoStats?.stars) {
    const k =
      story.repoStats.stars >= 1000
        ? `${(story.repoStats.stars / 1000).toFixed(1)}k`
        : String(story.repoStats.stars);
    return `★ ${k} stars${story.repoStats.language ? ` · ${story.repoStats.language}` : ""}`;
  }
  if (story.repoStats?.hnScore) {
    const replies = story.repoStats.hnComments;
    return replies == null
      ? `${story.repoStats.hnScore} HN pts`
      : `${story.repoStats.hnScore} HN pts · ${replies.toLocaleString("en-US")} ${replies === 1 ? "comment" : "comments"}`;
  }
  if (story.repoStats?.lobstersScore) {
    const replies = story.repoStats.lobstersComments;
    return replies == null
      ? `${story.repoStats.lobstersScore} Lobsters pts`
      : `${story.repoStats.lobstersScore} Lobsters pts · ${replies.toLocaleString("en-US")} ${replies === 1 ? "reply" : "replies"}`;
  }
  if (story.repoStats?.paperId) {
    return `${story.repoStats.hfUpvotes ? `▲ ${story.repoStats.hfUpvotes} · ` : ""}arXiv:${story.repoStats.paperId}`;
  }
  if (typeof story.repoStats?.citedByCount === "number" && story.repoStats.citedByCount > 0) {
    return `${story.repoStats.citedByCount.toLocaleString("en-US")} citations`;
  }
  if (story.repoStats?.devReactions) {
    return `${story.repoStats.devReactions} DEV reactions`;
  }
  return null;
}

const KNOWN_API_SOURCES = new Set<string>(
  LIVE_SOURCES.map((s) => s.key).filter((k) => k !== "Editorial"),
);

export function DiscoverClient({
  initialStories,
  initialMarkets,
  initialPolls,
  initialWatchlist,
  initialHighlights,
  initialCommentPreviews,
  initialLastSyncedAt = null,
}: DiscoverClientProps) {
  const { requireLogin } = useMember();
  const [stories, setStories] = useState<StoryRecord[]>(initialStories);
  const [markets, setMarkets] = useState<MarketSnapshot[]>(initialMarkets);
  const [watchlist, setWatchlist] = useState<WatchlistConfig>(initialWatchlist);
  const [category, setCategory] = useState<FilterCategory>("All");
  const [scienceDiscipline, setScienceDiscipline] = useState<ScienceFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("All");
  const [sort, setSort] = useState<SortMode>("trending");
  const [lens, setLens] = useState<LensMode>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("editorial");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(19);
  const [expandedBriefs, setExpandedBriefs] = useState<Set<number>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeStory, setActiveStory] = useState<StoryRecord | null>(null);
  const [radarOpen, setRadarOpen] = useState(false);
  const [extensionOpen, setExtensionOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const toggleBrief = (storyId: number) => {
    setExpandedBriefs((prev) => {
      const next = new Set(prev);
      if (next.has(storyId)) next.delete(storyId);
      else next.add(storyId);
      return next;
    });
  };

  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialLastSyncedAt);
  const [pendingStories, setPendingStories] = useState<StoryRecord[] | null>(null);
  const [pendingNewCount, setPendingNewCount] = useState(0);

  const refreshFromServer = useCallback(async () => {
    try {
      const [storiesRes, marketsRes] = await Promise.all([
        fetch("/api/stories?limit=350", { cache: "no-store" }),
        fetch("/api/markets", { cache: "no-store" }),
      ]);
      if (storiesRes.ok) {
        const data = await storiesRes.json();
        const list = data.items ?? data.stories;
        if (Array.isArray(list)) {
          setStories(list);
          setPendingStories(null);
          setPendingNewCount(0);
        }
      }
      if (marketsRes.ok) {
        const data = await marketsRes.json();
        if (Array.isArray(data.markets)) setMarkets(data.markets);
      }
    } catch {
      // Keep existing state if background refresh fails.
    }
  }, []);

  useEffect(() => {
    const onFeedUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.stories && Array.isArray(detail.stories)) {
        setStories(detail.stories);
        setPendingStories(null);
        setPendingNewCount(0);
        if (detail.syncedAt) setLastSyncedAt(detail.syncedAt);
        if (Array.isArray(detail.markets)) setMarkets(detail.markets);
        return;
      }
      refreshFromServer();
    };

    window.addEventListener("openforum:feed-updated", onFeedUpdated);
    return () => window.removeEventListener("openforum:feed-updated", onFeedUpdated);
  }, [refreshFromServer]);

  useEffect(() => {
    cacheStoriesInBrowser(stories);
  }, [stories]);

  useEffect(() => {
    const onSlash = (e: KeyboardEvent) => {
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector("dialog[open]")
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setFiltersOpen(true);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    };
    window.addEventListener("keydown", onSlash);
    return () => window.removeEventListener("keydown", onSlash);
  }, []);

  const modalOpenRef = useRef(false);
  const storiesRef = useRef(stories);
  useEffect(() => {
    modalOpenRef.current = Boolean(activeStory || radarOpen);
  }, [activeStory, radarOpen]);
  useEffect(() => {
    storiesRef.current = stories;
  }, [stories]);

  // Quiet real-time sync check every 45s while tab is visible (and on tab focus)
  useEffect(() => {
    let cancelled = false;

    const checkLiveUpdates = async (isInitial: boolean) => {
      if (!isInitial && document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/sync?auto=1&includeFeed=1", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data.lastSyncedAt) setLastSyncedAt(data.lastSyncedAt);
        if (Array.isArray(data.markets)) setMarkets(data.markets);

        if (Array.isArray(data.stories)) {
          const incomingList = data.stories as StoryRecord[];
          const incomingById = new Map(incomingList.map((s) => [s.id, s]));
          const current = storiesRef.current;
          const currentIds = new Set(current.map((s) => s.id));
          const newItems = incomingList.filter((s) => !currentIds.has(s.id));
          const hasScoreOrMetaUpdate = current.some((old) => {
            const fresh = incomingById.get(old.id);
            return (
              fresh &&
              (fresh.upvotes !== old.upvotes ||
                fresh.commentCount !== old.commentCount ||
                fresh.summary !== old.summary ||
                fresh.imageUrl !== old.imageUrl ||
                fresh.repoStats?.hnScore !== old.repoStats?.hnScore ||
                fresh.repoStats?.hnComments !== old.repoStats?.hnComments)
            );
          });

          if (newItems.length === 0 && !hasScoreOrMetaUpdate) return;

          if (
            !modalOpenRef.current &&
            ((typeof window !== "undefined" && window.scrollY < 240) ||
              (isInitial && current.length <= 12))
          ) {
            setStories(incomingList);
            setPendingStories(null);
            setPendingNewCount(0);
            return;
          }

          if (hasScoreOrMetaUpdate) {
            setStories((prev) =>
              prev.map((old) => {
                const fresh = incomingById.get(old.id);
                if (!fresh) return old;
                return {
                  ...old,
                  upvotes: fresh.upvotes,
                  commentCount: fresh.commentCount,
                  summary: fresh.summary,
                  repoStats: fresh.repoStats,
                  imageUrl: fresh.imageUrl,
                };
              }),
            );
          }

          if (newItems.length > 0) {
            setPendingStories(incomingList);
            setPendingNewCount(newItems.length);
          }
        }
      } catch {
        // Ignore transient offline errors during background sync.
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkLiveUpdates(false);
      }
    };

    const initialTimer = setTimeout(() => checkLiveUpdates(true), 600);
    const interval = setInterval(() => checkLiveUpdates(false), 45_000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const applyPendingStories = () => {
    if (!pendingStories) return;
    setStories(pendingStories);
    setPendingStories(null);
    setPendingNewCount(0);
  };

  const matchesWatchlist = useCallback(
    (story: StoryRecord) => {
      if (watchlist.topics.includes(story.category)) return true;
      const hay = `${story.title} ${story.summary} ${story.whyItMatters}`.toLowerCase();
      return watchlist.keywords.some((kw) => hay.includes(kw.toLowerCase()));
    },
    [watchlist],
  );

  const myTopicStories = useMemo(
    () => stories.filter(matchesWatchlist),
    [stories, matchesWatchlist],
  );

  const scienceDisciplineCounts = useMemo(() => {
    const counts: Record<ScienceDiscipline, number> & { total: number } = {
      total: 0,
      physics: 0,
      chemistry: 0,
      math: 0,
      biology: 0,
    };
    for (const s of stories) {
      if (s.category !== "Science") continue;
      counts.total += 1;
      const disc = resolveStoryScienceDiscipline(s);
      if (disc) counts[disc] += 1;
    }
    return counts;
  }, [stories]);

  const matchesSource = useCallback((s: StoryRecord, src: string) => {
    if (src === "All") return true;
    if (src === "Editorial") return !KNOWN_API_SOURCES.has(s.sourceName);
    return s.sourceName === src;
  }, []);

  const countInCategory = useCallback(
    (cat: FilterCategory, disc: ScienceFilter, src: string) => {
      const pool = cat === "My Topics" ? myTopicStories : stories;
      return pool.filter((s) => {
        if (cat !== "All" && cat !== "My Topics" && s.category !== cat) return false;
        if (cat === "Science" && disc !== "all" && resolveStoryScienceDiscipline(s) !== disc) {
          return false;
        }
        return matchesSource(s, src);
      }).length;
    },
    [stories, myTopicStories, matchesSource],
  );

  const selectCategory = (nextCat: FilterCategory) => {
    setCategory(nextCat);
    if (nextCat !== "Science") {
      setScienceDiscipline("all");
    }
    if (sourceFilter !== "All" && countInCategory(nextCat, "all", sourceFilter) === 0) {
      setSourceFilter("All");
    }
  };

  const selectDiscipline = (nextDisc: ScienceFilter) => {
    setCategory("Science");
    setScienceDiscipline(nextDisc);
    if (sourceFilter !== "All" && countInCategory("Science", nextDisc, sourceFilter) === 0) {
      setSourceFilter("All");
    }
  };

  const selectSource = (nextSrc: string) => {
    setSourceFilter(nextSrc);
    if (nextSrc !== "All" && countInCategory(category, scienceDiscipline, nextSrc) === 0) {
      setCategory("All");
      setScienceDiscipline("all");
    }
  };

  const filteredStories = useMemo(() => {
    let base = stories;
    if (category === "My Topics") {
      base = myTopicStories;
    } else if (category !== "All") {
      base = base.filter((s) => s.category === category);
    }

    if (category === "Science" && scienceDiscipline !== "all") {
      base = base.filter((s) => resolveStoryScienceDiscipline(s) === scienceDiscipline);
    }

    if (sourceFilter !== "All") {
      base = base.filter((s) => matchesSource(s, sourceFilter));
    }

    if (lens === "signal") {
      base = base.filter((s) => s.signalScore >= 84);
    } else if (lens === "repos") {
      base = base.filter((s) => s.sourceName === "GitHub Trending" || Boolean(s.repoStats?.stars));
    } else if (lens === "papers") {
      base = base.filter((s) => PAPER_SOURCES.has(s.sourceName));
    } else if (lens === "saved") {
      base = base.filter((s) => Boolean(s.hasBookmarked));
    }

    const q = search.trim().toLowerCase();
    if (q) {
      base = base.filter((s) => {
        const disc = resolveStoryScienceDiscipline(s) ?? "";
        return `${s.title} ${s.summary} ${s.sourceName} ${s.domain} ${s.category} ${disc} ${s.author}`
          .toLowerCase()
          .includes(q);
      });
    }

    const nowMs = Date.now();
    return [...base].sort((a, b) => {
      if (sort === "latest") {
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      }
      if (sort === "discussed") {
        return b.commentCount - a.commentCount || b.upvotes - a.upvotes;
      }
      if (sort === "top") {
        return b.upvotes + b.commentCount * 4 - (a.upvotes + a.commentCount * 4);
      }
      const hotB = computeStoryHotScore({
        upvotes: b.upvotes,
        commentCount: b.commentCount,
        publishedAt: b.publishedAt,
        hnComments: b.repoStats?.hnComments,
        nowMs,
      });
      const hotA = computeStoryHotScore({
        upvotes: a.upvotes,
        commentCount: a.commentCount,
        publishedAt: a.publishedAt,
        hnComments: a.repoStats?.hnComments,
        nowMs,
      });
      return hotB - hotA || b.upvotes - a.upvotes;
    });
  }, [
    stories,
    myTopicStories,
    category,
    scienceDiscipline,
    sourceFilter,
    lens,
    search,
    sort,
    matchesSource,
  ]);

  useEffect(() => {
    setVisibleCount(19);
  }, [category, scienceDiscipline, sourceFilter, lens, search, sort]);

  const savedStories = useMemo(() => stories.filter((s) => Boolean(s.hasBookmarked)), [stories]);

  const sourceBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of stories) {
      const bucket = KNOWN_API_SOURCES.has(s.sourceName) ? s.sourceName : "Editorial";
      map.set(bucket, (map.get(bucket) ?? 0) + 1);
    }
    return LIVE_SOURCES.map((src) => ({
      ...src,
      count: map.get(src.key) ?? 0,
    }));
  }, [stories]);

  const totalReplies = useMemo(
    () => stories.reduce((sum, s) => sum + s.commentCount, 0),
    [stories],
  );

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<StoryCategory, number>();
    for (const s of stories) {
      counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
    }
    const total = Math.max(1, stories.length);
    return CATEGORIES.map((cat) => {
      const count = counts.get(cat) ?? 0;
      return {
        key: cat,
        count,
        pct: (count / total) * 100,
        style: CATEGORY_STYLE[cat],
      };
    }).filter((item) => item.count > 0);
  }, [stories]);

  const openThreads = useMemo(() => {
    return [...stories]
      .filter((s) => s.commentCount === 0)
      .sort((a, b) => b.signalScore - a.signalScore || b.upvotes - a.upvotes)
      .slice(0, 3);
  }, [stories]);

  const codeAndResearchLeaders = useMemo(() => {
    const picked: StoryRecord[] = [];
    const seenIds = new Set<number>();
    const repos = stories
      .filter((s) => s.sourceName === "GitHub Trending")
      .sort((a, b) => (b.repoStats?.stars ?? 0) - (a.repoStats?.stars ?? 0))
      .slice(0, 2);
    const papers = stories
      .filter((s) =>
        ["Hugging Face Papers", "arXiv", "OpenAlex", "Quanta Magazine", "Nature"].includes(
          s.sourceName,
        ),
      )
      .sort(
        (a, b) =>
          (b.repoStats?.citedByCount ?? b.repoStats?.hfUpvotes ?? b.upvotes) -
          (a.repoStats?.citedByCount ?? a.repoStats?.hfUpvotes ?? a.upvotes),
      )
      .slice(0, 2);
    for (const item of [...repos, ...papers]) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        picked.push(item);
      }
    }
    return picked;
  }, [stories]);

  const hotKeywordChips = useMemo(() => {
    const candidates = Array.from(
      new Set([
        ...watchlist.keywords,
        "Agents",
        "Rust",
        "LLM",
        "Open Source",
        "Quantum",
        "Python",
        "GPU",
        "Linux",
      ]),
    );
    return candidates
      .map((kw) => {
        const lower = kw.toLowerCase();
        const count = stories.filter((s) =>
          `${s.title} ${s.summary}`.toLowerCase().includes(lower),
        ).length;
        return { keyword: kw, count };
      })
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [stories, watchlist.keywords]);

  async function updateStory(id: number, action: "upvote" | "bookmark") {
    if (busy || !requireLogin()) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await memberFetch(action === "upvote" ? "/api/reactions" : "/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyId: id, reaction: "upvote" }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setStories((current) =>
        current.map((story) => {
          if (story.id !== id) return story;
          if (action === "bookmark") return { ...story, hasBookmarked: data.bookmarked };
          const reactions = new Set(story.myReactions);
          if (data.active) reactions.add("upvote");
          else reactions.delete("upvote");
          return { ...story, upvotes: data.counts.upvotes, myReactions: Array.from(reactions) };
        }),
      );
    } catch {
      setNotice("Couldn’t save your change. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sync() {
    setSyncing(true);
    setNotice("");
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (!res.ok) throw new Error();
      const detail = await res.json();
      window.dispatchEvent(new CustomEvent("openforum:feed-updated", { detail }));
      setNotice(
        detail.insertedStories ? detail.insertedStories + " new stories added" : "Feed up to date",
      );
    } catch {
      setNotice("Couldn’t refresh the feed. Please try again.");
    } finally {
      setSyncing(false);
    }
  }

  const tabs = [
    ["trending", "Trending", Flame],
    ["latest", "Latest", Clock3],
    ["discussed", "Discussed", MessagesSquare],
    ["top", "Top", Award],
  ] as const;
  const filtered =
    sourceFilter !== "All" || scienceDiscipline !== "all" || lens !== "all" || !!search;
  const reset = () => {
    setSourceFilter("All");
    setCategory("All");
    setScienceDiscipline("all");
    setLens("all");
    setSearch("");
  };
  const bookmark = (id: number) => updateStory(id, "bookmark");
  const compact = viewMode === "compact";
  const lensOptions: Array<{ key: LensMode; label: string }> = [
    { key: "all", label: "All wire" },
    { key: "signal", label: "High Signal 84+" },
    { key: "repos", label: "Repos" },
    { key: "papers", label: "Papers" },
    ...(savedStories.length > 0 ? [{ key: "saved" as const, label: `Saved (${savedStories.length})` }] : []),
  ];
  const showSpotlight =
    !compact && !filtered && category === "All" && sort === "trending" && filteredStories.length >= 4;
  const leadStory = filteredStories[0];
  const spotlightStories = showSpotlight ? filteredStories.slice(1, 4) : [];
  const streamStories = showSpotlight
    ? filteredStories.slice(4, visibleCount)
    : filteredStories.slice(1, visibleCount);
  const renderWireCard = (story: StoryRecord, isLead: boolean) => {
    const url = "/story/" + story.slug;
    const up = story.myReactions?.includes("upvote");
    const style = CATEGORY_STYLE[story.category];
    const preview = initialCommentPreviews[story.id];
    const stat = renderSourceStat(story);
    const repo = story.sourceName === "GitHub Trending" && story.title.split(": ")[0];
    const hasSummary = story.summary && !/^Ranked (among|on) /i.test(story.summary);
    const disc = story.category === "Science" ? resolveStoryScienceDiscipline(story) : null;
    const discMeta = disc ? SCIENCE_DISCIPLINE_META[disc] : null;
    const briefOpen = expandedBriefs.has(story.id);
    const stanceMeta = preview ? STANCE_META[preview.stance] : null;
    return (
      <article
        key={story.id}
        className={cn(
          "feed-item",
          compact ? "compact-item" : "editorial-item",
          isLead && "border-t-[3px]",
        )}
        style={{
          borderLeftWidth: "3px",
          borderLeftColor: style.accent,
          ...(isLead ? { borderTopColor: style.accent } : undefined),
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="story-meta">
            {isLead && (
              <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider bg-flame-soft text-flame">
                #01 Lead
              </span>
            )}
            <a
              href={story.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-muted hover:text-flame"
              title={"Open " + story.domain}
            >
              <SourceMark source={story.sourceName} />
              {story.sourceName}
            </a>
            <span>·</span>
            <time suppressHydrationWarning dateTime={story.publishedAt}>
              {formatRelativeTime(story.publishedAt)}
            </time>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-medium"
              style={{ color: style.accent, background: style.softBg }}
            >
              {story.category}
            </span>
            {disc && discMeta && (
              <button
                type="button"
                onClick={() =>
                  selectDiscipline(
                    category === "Science" && scienceDiscipline === disc ? "all" : disc,
                  )
                }
                title={`Filter Science: ${discMeta.label}`}
                className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-85"
                style={{ color: discMeta.accent, background: discMeta.softBg }}
              >
                {discMeta.label}
              </button>
            )}
            {story.signalScore >= 84 && (
              <span
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-delta-up"
                title="Editorial signal score"
              >
                <Zap size={10} aria-hidden="true" />
                {story.signalScore}
              </span>
            )}
          </div>
          <h3
            className={cn(
              "font-semibold leading-[1.32] tracking-[-.031em]",
              compact ? "text-base" : "story-heading",
            )}
          >
            <Link href={url} className="hover:text-flame">
              {repo || story.title}
            </Link>
          </h3>
          {!compact && hasSummary && !preview && (
            <p className="story-excerpt">{story.summary}</p>
          )}
          {isLead && story.whyItMatters && (
            <p className="mt-2 rounded-lg border border-line/80 bg-canvas/70 px-3 py-2 text-[13px] leading-relaxed text-ink">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-flame mr-1.5">
                Why it matters
              </span>
              {story.whyItMatters}
            </p>
          )}
          {!compact && (stat || story.domain) && (
            <p className="source-stat">
              {stat ? (
                <>
                  {stat}
                  {story.domain && !repo ? (
                    <span className="text-muted/70"> · {story.domain}</span>
                  ) : null}
                </>
              ) : (
                <span>{story.domain}</span>
              )}
              <span> · {story.readMinutes}m read</span>
            </p>
          )}
          {!compact && preview && stanceMeta && (
            <Link
              href={url + "#forum"}
              className="mt-2.5 block rounded-lg border border-line/80 border-l-2 border-l-flame bg-canvas/70 px-3 py-2 hover:border-line-strong transition-colors"
            >
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5 text-[11px]">
                <b className="font-semibold text-ink">{preview.authorName}</b>
                <span
                  className={cn(
                    "rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold",
                    stanceMeta.badge,
                  )}
                >
                  {preview.stance}
                </span>
                <span className="font-mono text-[10px] text-subtle">
                  ▲ {preview.upvotes} · Top reply
                </span>
              </div>
              <p className="line-clamp-2 text-[12.5px] text-muted leading-snug">
                &ldquo;{preview.body}&rdquo;
              </p>
            </Link>
          )}
        </div>
        <div className="row-actions">
          <button
            aria-label={"Upvote " + story.title}
            aria-pressed={!!up}
            onClick={() => updateStory(story.id, "upvote")}
          >
            <ArrowBigUp size={18} className={up ? "fill-current" : ""} />
            {story.upvotes.toLocaleString("en-US")}
          </button>
          <Link href={url + "#forum"} aria-label={story.commentCount + " forum replies"}>
            <MessageCircle size={15} />
            {story.commentCount}
          </Link>
          <button
            onClick={() => setActiveStory(story)}
            title="Quick read"
            aria-label="Quick read"
          >
            <BookOpen size={15} />
            <span>Quick read</span>
          </button>
          <button
            type="button"
            onClick={() => toggleBrief(story.id)}
            aria-expanded={briefOpen}
            title="Toggle Bull vs Bear brief"
            className={cn(briefOpen && "text-flame font-semibold")}
          >
            {briefOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            <span>Brief</span>
          </button>
          <button
            aria-label={story.hasBookmarked ? "Remove bookmark" : "Save story"}
            aria-pressed={!!story.hasBookmarked}
            onClick={() => bookmark(story.id)}
          >
            <Bookmark size={15} className={story.hasBookmarked ? "fill-current" : ""} />
          </button>
          <a
            href={story.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={"Read on " + story.domain}
            title={story.domain}
          >
            <ExternalLink size={14} />
          </a>
        </div>
        {!compact && (
          <Link tabIndex={-1} aria-hidden href={url} className="feed-cover">
            <StoryCover story={story} className="feed-image" />
          </Link>
        )}
        {briefOpen && (
          <div className="feed-brief mt-4 rounded-xl border border-line bg-canvas p-4 space-y-3 text-[13px]">
            {story.whyItMatters && (
              <p className="text-ink leading-relaxed">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-flame mr-1.5">
                  Signal
                </span>
                {story.whyItMatters}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-delta-up">
                  Bull case
                </div>
                <p className="text-xs leading-relaxed text-muted">{story.bullCase}</p>
              </div>
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-1">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-delta-down">
                  Bear case
                </div>
                <p className="text-xs leading-relaxed text-muted">{story.bearCase}</p>
              </div>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <>
      <CommunityHeader
        title="The tech wire"
        section="feed"
        aside={<PulseWindow stories={stories} excludeLeadId={filteredStories[0]?.id} />}
      >
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start sm:gap-5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-5">
            <button
              onClick={sync}
              disabled={syncing}
              aria-label="Refresh live feed"
              className="sync-status shrink-0"
            >
              <span className="size-1.5 rounded-full bg-delta-up" />
              <span suppressHydrationWarning>
                {syncing
                  ? "Refreshing…"
                  : lastSyncedAt
                    ? "Updated " + formatRelativeTime(lastSyncedAt)
                    : "Refresh feed"}
              </span>
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
            </button>
            <span className="truncate font-mono text-xs tabular-nums text-subtle">
              {stories.length} stories{totalReplies > 0 ? ` · ${totalReplies} replies` : ""}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/forum" className="archive-link whitespace-nowrap">
              <span className="sm:hidden">Forum</span>
              <span className="hidden sm:inline">Visit forum</span>
            </Link>
            <button
              type="button"
              onClick={() => setExtensionOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-flame/30 bg-flame-soft px-2.5 py-1 text-xs font-semibold text-flame hover:border-flame/60 transition-colors"
            >
              <Puzzle size={13} aria-hidden="true" />
              <span>Extension</span>
            </button>
          </div>
        </div>
        {categoryBreakdown.length > 0 && (
          <div className="w-full pt-1.5 space-y-1.5">
            <div
              className="flex h-1.5 w-full max-w-[580px] overflow-hidden rounded-full bg-surface-2"
              role="img"
              aria-label="Live topic distribution"
            >
              {categoryBreakdown.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectCategory(category === item.key ? "All" : item.key)}
                  title={`${item.key}: ${item.count} stories`}
                  aria-label={`Filter ${item.key}: ${item.count} stories`}
                  className="h-full transition-opacity hover:opacity-80"
                  style={{
                    width: `${item.pct}%`,
                    backgroundColor: item.style.accent,
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
              {categoryBreakdown.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectCategory(category === item.key ? "All" : item.key)}
                  className={cn(
                    "inline-flex items-center gap-1 hover:text-ink transition-colors",
                    category === item.key && "font-semibold text-ink",
                  )}
                >
                  <span
                    className="size-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.style.accent }}
                  />
                  <span>{item.key}</span>
                  <span className="font-mono text-[10px] text-subtle tabular-nums">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </CommunityHeader>

      <div className="shell community-layout feed-layout">
        <div id="wire" className="community-main">
          <section aria-label="Live news feed" className="space-y-4">
            <div className="panel relative overflow-hidden px-4 sm:px-5">
              {syncing && (
                <div className="nav-progress-track" aria-hidden="true">
                  <div className="nav-progress-bar" />
                </div>
              )}
              <div className="desk-toolbar">
                <div
                  role="group"
                  aria-label="Sort stories"
                  className="flex h-14 gap-3 sm:h-[58px] sm:gap-6 overflow-x-auto no-scrollbar"
                >
                  {tabs.map(([key, label, Icon]) => (
                    <button
                      key={key}
                      onClick={() => setSort(key)}
                      aria-pressed={sort === key}
                      className="feed-tab shrink-0"
                    >
                      <Icon size={17} />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 text-muted sm:gap-2 shrink-0">
                  <button
                    className={cn(
                      "flex h-8 items-center gap-2 rounded-lg px-1 text-[13px] font-medium hover:text-flame sm:border sm:border-line sm:px-3",
                      (filtersOpen || filtered) && "bg-flame-soft text-flame",
                    )}
                    aria-expanded={filtersOpen}
                    aria-label="Filters (press /)"
                    onClick={() => setFiltersOpen(!filtersOpen)}
                  >
                    <SlidersHorizontal size={15} />
                    <span className="hidden sm:inline">Filters</span>
                    <kbd className="hidden md:inline rounded border border-line bg-canvas px-1 text-[10px] font-mono text-subtle">
                      /
                    </kbd>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={compact ? "Show images" : "Compact list"}
                    title={compact ? "Show images" : "Compact list"}
                    onClick={() => setViewMode(compact ? "editorial" : "compact")}
                  >
                    {compact ? <PanelsTopLeft size={18} /> : <List size={19} />}
                  </button>
                </div>
              </div>

              <TopicRail topic={category} onSelect={selectCategory} personal />

              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2.5"
                role="group"
                aria-label="Wire lenses"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle mr-1">
                    Lens
                  </span>
                  {lensOptions.map((opt) => {
                    const active = lens === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLens(active && opt.key !== "all" ? "all" : opt.key)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium border transition-colors",
                          active
                            ? "border-flame/50 bg-flame-soft text-flame font-semibold"
                            : "border-line bg-canvas text-muted hover:text-ink hover:border-line-strong",
                        )}
                      >
                        {opt.key === "signal" && <Zap size={11} aria-hidden="true" />}
                        {opt.key === "repos" && <GitBranch size={11} aria-hidden="true" />}
                        {opt.key === "saved" && <Bookmark size={11} aria-hidden="true" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-subtle">
                  {filteredStories.length} in view
                </span>
              </div>

              {category === "Science" && (
                <div
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-line py-3"
                  role="group"
                  aria-label="Science disciplines"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle mr-1 shrink-0">
                    Discipline
                  </span>
                  <button
                    type="button"
                    aria-pressed={scienceDiscipline === "all"}
                    onClick={() => selectDiscipline("all")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium shrink-0 transition-colors",
                      scienceDiscipline === "all"
                        ? "bg-ink text-surface"
                        : "bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    All Science
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">
                      {scienceDisciplineCounts.total}
                    </span>
                  </button>
                  {SCIENCE_DISCIPLINES.map((d) => {
                    const active = scienceDiscipline === d.key;
                    const count = scienceDisciplineCounts[d.key];
                    return (
                      <button
                        key={d.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectDiscipline(active ? "all" : d.key)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium shrink-0 transition-colors",
                          active ? "font-semibold" : "bg-surface-2 text-muted hover:text-ink",
                        )}
                        style={
                          active ? { backgroundColor: d.softBg, color: d.accent } : undefined
                        }
                      >
                        <span
                          className="size-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: d.accent }}
                        />
                        {d.label}
                        <span className="font-mono text-[10px] opacity-75 tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filtersOpen && (
                <div className="feed-filters border-b-0 border-t border-line">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={search}
                      aria-label="Filter headlines"
                      placeholder="Filter headlines, domains, or authors…"
                      onChange={(e) => setSearch(e.target.value)}
                      className="field flex-1 basis-40"
                    />
                    <select
                      aria-label="Filter by source"
                      className="field"
                      value={sourceFilter}
                      onChange={(e) => selectSource(e.target.value)}
                    >
                      <option value="All">All sources</option>
                      {sourceBreakdown.map((source) => (
                        <option key={source.key} value={source.key}>
                          {source.key} ({source.count})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-between gap-2">
                    <button
                      className="section-link"
                      onClick={() => {
                        if (requireLogin()) setRadarOpen(true);
                      }}
                    >
                      Edit my topics
                    </button>
                    <button className="section-link" onClick={reset}>
                      Reset all filters
                    </button>
                  </div>
                </div>
              )}
            </div>

            {(category !== "All" || filtered) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs text-muted">
                <span>
                  Showing <strong className="font-mono text-ink">{filteredStories.length}</strong>{" "}
                  of <span className="font-mono">{stories.length}</span> stories
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {category !== "All" && (
                    <button
                      type="button"
                      onClick={() => selectCategory("All")}
                      className="choice inline-flex items-center gap-1.5"
                    >
                      {category}
                      <X size={12} />
                    </button>
                  )}
                  {scienceDiscipline !== "all" && (
                    <button
                      type="button"
                      onClick={() => selectDiscipline("all")}
                      className="choice inline-flex items-center gap-1.5"
                    >
                      {SCIENCE_DISCIPLINE_META[scienceDiscipline].label}
                      <X size={12} />
                    </button>
                  )}
                  {sourceFilter !== "All" && (
                    <button
                      type="button"
                      onClick={() => selectSource("All")}
                      className="choice inline-flex items-center gap-1.5"
                    >
                      {sourceFilter}
                      <X size={12} />
                    </button>
                  )}
                  {lens !== "all" && (
                    <button
                      type="button"
                      onClick={() => setLens("all")}
                      className="choice inline-flex items-center gap-1.5"
                    >
                      {lensOptions.find((o) => o.key === lens)?.label ?? lens}
                      <X size={12} />
                    </button>
                  )}
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="choice inline-flex items-center gap-1.5 max-w-[200px] truncate"
                    >
                      &ldquo;{search}&rdquo;
                      <X size={12} />
                    </button>
                  )}
                  <button type="button" onClick={reset} className="section-link ml-1">
                    Reset
                  </button>
                </div>
              </div>
            )}

            {notice && (
              <div
                className="flex items-center justify-between gap-3 rounded-xl border border-flame/25 bg-flame-soft px-4 py-2.5 text-[13px] font-medium text-ink"
                role="status"
              >
                <span>{notice}</span>
                <button
                  onClick={() => setNotice("")}
                  aria-label="Dismiss"
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted hover:text-ink"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {pendingNewCount > 0 && (
              <button
                onClick={applyPendingStories}
                className="w-full rounded-xl border border-flame/25 bg-flame-soft p-3 text-sm font-semibold text-flame hover:brightness-95"
              >
                Show {pendingNewCount} new {pendingNewCount === 1 ? "story" : "stories"}
              </button>
            )}

            {filteredStories.length === 0 && (
              <div className="space-y-3 px-4 py-12 text-center">
                <h2 className="text-lg font-semibold">No matching stories</h2>
                <button className="section-link" onClick={reset}>
                  Clear filters
                </button>
              </div>
            )}

            {showSpotlight ? (
              <>
                {leadStory && <div className="story-stream">{renderWireCard(leadStory, true)}</div>}

                {/* #02-#04 Featured Dispatches 3-column spotlight trio */}
                <section aria-label="Featured dispatches" className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {spotlightStories.map((story, idx) => {
                    const rank = idx + 2;
                    const url = "/story/" + story.slug;
                    const style = CATEGORY_STYLE[story.category];
                    const up = story.myReactions?.includes("upvote");
                    const stat = renderSourceStat(story);
                    const repo =
                      story.sourceName === "GitHub Trending" && story.title.split(": ")[0];
                    return (
                      <article
                        key={story.id}
                        className="group panel p-4 flex flex-col justify-between gap-3 transition-[border-color,transform] hover:border-line-strong hover:-translate-y-0.5"
                      >
                        <div className="space-y-2.5">
                          <Link tabIndex={-1} aria-hidden href={url} className="block">
                            <StoryCover story={story} className="w-full aspect-[16/10]" />
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                            <span className="font-mono font-bold text-flame">
                              #0{rank}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10.5px] font-medium"
                              style={{ color: style.accent, background: style.softBg }}
                            >
                              {story.category}
                            </span>
                            <span className="inline-flex items-center gap-1 truncate">
                              <SourceMark source={story.sourceName} />
                              <span className="truncate">{story.sourceName}</span>
                            </span>
                          </div>
                          <h3 className="font-serif text-[17px] font-semibold leading-snug tracking-[-.025em] text-ink">
                            <Link href={url} className="hover:text-flame">
                              {repo || story.title}
                            </Link>
                          </h3>
                          {stat && (
                            <p className="font-mono text-[11px] text-subtle truncate">{stat}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs text-muted">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              aria-label={"Upvote " + story.title}
                              aria-pressed={!!up}
                              onClick={() => updateStory(story.id, "upvote")}
                              className={cn(
                                "inline-flex items-center gap-1 hover:text-flame",
                                up && "text-flame font-semibold",
                              )}
                            >
                              <ArrowBigUp size={16} className={up ? "fill-current" : ""} />
                              <span className="tabular-nums">
                                {story.upvotes.toLocaleString("en-US")}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveStory(story)}
                              className="inline-flex items-center gap-1 hover:text-flame"
                              aria-label="Quick read"
                            >
                              <BookOpen size={14} />
                              <span>Read</span>
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label={story.hasBookmarked ? "Remove bookmark" : "Save story"}
                            aria-pressed={!!story.hasBookmarked}
                            onClick={() => bookmark(story.id)}
                            className={cn(
                              "hover:text-flame",
                              story.hasBookmarked && "text-flame",
                            )}
                          >
                            <Bookmark
                              size={14}
                              className={story.hasBookmarked ? "fill-current" : ""}
                            />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </section>

                <div className="story-stream">
                  {streamStories.map((story) => renderWireCard(story, false))}
                </div>
              </>
            ) : (
              <div className="story-stream">
                {compact
                  ? filteredStories
                      .slice(0, visibleCount)
                      .map((story) => renderWireCard(story, false))
                  : filteredStories
                      .slice(0, visibleCount)
                      .map((story, idx) => renderWireCard(story, idx === 0))}
              </div>
            )}
            {filteredStories.length > visibleCount && (
              <div className="border-t border-line p-4 text-center">
                <button className="more-stories" onClick={() => setVisibleCount((v) => v + 20)}>
                  Show more stories ({filteredStories.length - visibleCount} left)
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="feed-secondary">
          <aside className="community-side h-full flex flex-col gap-5">
            <MarketPulse markets={markets} />
            {initialHighlights.length > 0 ? (
              <section className="panel px-5 pb-1 xl:px-6">
                <div className="flex h-[60px] items-center justify-between">
                  <h2 className="section-title">
                    <MessagesSquare size={18} className="text-flame" />
                    Forum activity
                  </h2>
                  <Link href="/forum" className="section-link">
                    View all
                  </Link>
                </div>
                {initialHighlights.slice(0, 4).map((h) => {
                  const stance = STANCE_META[h.stance];
                  return (
                    <Link
                      key={h.commentId}
                      href={"/story/" + h.storySlug + "#forum"}
                      className="group block space-y-2 border-t border-line py-4"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <Avatar name={h.authorName} />
                        <span className="text-[13px] font-semibold">{h.authorName}</span>
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium",
                            stance.badge,
                          )}
                        >
                          {h.stance}
                        </span>
                        <span className="ms-auto text-subtle">{formatRelativeTime(h.createdAt)}</span>
                      </div>
                      <p className="line-clamp-2 text-[14px] leading-[1.5] text-ink group-hover:text-flame">
                        {h.body}
                      </p>
                      <p className="line-clamp-1 text-xs text-subtle">On {h.storyTitle}</p>
                    </Link>
                  );
                })}
              </section>
            ) : openThreads.length > 0 ? (
              <section className="panel px-5 pb-2 pt-5 xl:px-6">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="section-title">
                    <MessagesSquare size={18} className="text-flame" />
                    Open debates
                  </h2>
                  <Link href="/forum" className="section-link">
                    Visit forum
                  </Link>
                </div>
                <div className="divide-y divide-line">
                  {openThreads.map((item) => (
                    <Link
                      key={item.id}
                      href={"/story/" + item.slug + "#forum"}
                      className="group block space-y-1.5 py-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-subtle">
                        <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                          <SourceMark source={item.sourceName} />
                          {item.sourceName}
                        </span>
                        <span className="font-mono text-flame">Start thread →</span>
                      </div>
                      <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink group-hover:text-flame">
                        {item.title}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
            {initialPolls[0] && <PollCard initialPoll={initialPolls[0]} />}
            <section className="panel space-y-2.5 p-5">
              <h2 className="section-title pb-1">
                <Radio size={18} className="text-flame" />
                Sources
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 min-[960px]:grid-cols-1 gap-1.5 min-[960px]:gap-1">
                {sourceBreakdown.map((source) => {
                  const maxCount = Math.max(1, ...sourceBreakdown.map((s) => s.count));
                  const barPct = source.count > 0 ? Math.max(6, (source.count / maxCount) * 100) : 0;
                  return (
                    <button
                      key={source.key}
                      onClick={() => {
                        selectSource(sourceFilter === source.key ? "All" : source.key);
                        document.getElementById("wire")?.scrollIntoView();
                      }}
                      className="relative overflow-hidden rounded-lg px-2 py-1.5 flex w-full items-center gap-2 text-[13px] font-medium hover:text-flame aria-pressed:text-flame"
                      aria-pressed={sourceFilter === source.key}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 opacity-10 transition-all"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: source.color,
                        }}
                      />
                      <SourceMark source={source.key} />
                      <span className="relative truncate">{source.key}</span>
                      <span className="relative ms-auto text-xs tabular-nums text-subtle">
                        {source.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Sticky lower sidebar keeps the right column active while scrolling the feed */}
            <div className="min-[960px]:sticky min-[960px]:top-[84px] space-y-5">
              {codeAndResearchLeaders.length > 0 && (
                <section className="panel px-5 pb-2 pt-5 xl:px-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="section-title">
                      <GitBranch size={17} className="text-flame" />
                      Code &amp; research
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        selectCategory("Science");
                        document.getElementById("wire")?.scrollIntoView();
                      }}
                      className="section-link"
                    >
                      Science desk
                    </button>
                  </div>
                  <div className="divide-y divide-line">
                    {codeAndResearchLeaders.map((item) => {
                      const metric = item.repoStats?.stars
                        ? `★ ${(item.repoStats.stars / 1000).toFixed(1)}k`
                        : item.repoStats?.citedByCount
                          ? `${item.repoStats.citedByCount.toLocaleString("en-US")} cites`
                          : item.repoStats?.paperId
                            ? `arXiv:${item.repoStats.paperId}`
                            : `${item.upvotes} pts`;
                      const repoName =
                        item.sourceName === "GitHub Trending"
                          ? item.title.split(": ")[0]
                          : item.title;
                      return (
                        <Link
                          key={item.id}
                          href={"/story/" + item.slug}
                          className="group block space-y-1.5 py-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-subtle">
                            <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                              <SourceMark source={item.sourceName} />
                              {item.sourceName}
                            </span>
                            <span className="font-mono text-ink font-medium tabular-nums">
                              {metric}
                            </span>
                          </div>
                          <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink group-hover:text-flame">
                            {repoName}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}

              {hotKeywordChips.length > 0 && (
                <section className="panel p-5 space-y-3 xl:px-6">
                  <div className="flex items-center justify-between">
                    <h2 className="section-title">
                      <Sparkles size={17} className="text-flame" />
                      Signal radar
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        if (requireLogin()) setRadarOpen(true);
                      }}
                      className="section-link"
                    >
                      Customize
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {hotKeywordChips.map(({ keyword, count }) => {
                      const active = search.trim().toLowerCase() === keyword.toLowerCase();
                      return (
                        <button
                          key={keyword}
                          type="button"
                          onClick={() => {
                            setSearch(active ? "" : keyword);
                            document.getElementById("wire")?.scrollIntoView();
                          }}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                            active
                              ? "border-flame/50 bg-flame-soft text-flame font-semibold"
                              : "border-line bg-canvas text-muted hover:border-line-strong hover:text-ink",
                          )}
                        >
                          <span>{keyword}</span>
                          <span className="font-mono text-[10px] opacity-70 tabular-nums">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {savedStories.length > 0 && (
                <section className="panel px-5 pb-2 pt-5 xl:px-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="section-title">
                      <Bookmark size={17} className="text-flame" />
                      Saved queue
                    </h2>
                    <Link href="/saved" className="section-link">
                      All ({savedStories.length})
                    </Link>
                  </div>
                  <div className="divide-y divide-line">
                    {savedStories.slice(0, 3).map((item) => (
                      <Link
                        key={item.id}
                        href={"/story/" + item.slug}
                        className="group block space-y-1 py-3"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-subtle">
                          <SourceMark source={item.sourceName} />
                          <span>{item.sourceName}</span>
                        </div>
                        <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-ink group-hover:text-flame">
                          {item.title}
                        </p>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              <section className="panel p-5 space-y-3 xl:px-6">
                <h2 className="section-title">Share a dispatch</h2>
                <p className="text-[13px] leading-relaxed text-muted">
                  Spotted a breakout repo, benchmark, or engineering post? Start a thread for the
                  community.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("openforum:compose"))}
                    className="primary-button flex-1 justify-center"
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Submit thread</span>
                  </button>
                  <Link
                    href="/forum"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-canvas px-3 text-[13px] font-medium text-ink hover:border-line-strong"
                  >
                    <span>Forum</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </section>

              <section className="panel p-5 space-y-3 xl:px-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="section-title">
                    <Puzzle size={17} className="text-flame" />
                    Browser extension
                  </h2>
                  <Link href="/extension" className="section-link">
                    Easy setup
                  </Link>
                </div>
                <p className="text-[13px] leading-relaxed text-muted">
                  Watch the wire in Chrome or Edge’s Side Panel and check debates on any tab.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href="/dear-localhost-extension.zip"
                    download="dear-localhost-extension.zip"
                    className="primary-button flex-1 justify-center"
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Download (.zip)</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setExtensionOpen(true)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-canvas px-3 text-[13px] font-medium text-ink hover:border-line-strong"
                  >
                    3-step guide
                  </button>
                </div>
              </section>
            </div>
          </aside>
        </div>
      </div>

      {/* The Friday Merge placed last after scrolling through the feed */}
      <section className="shell feed-bottom-letter">
        <WeeklySignup />
      </section>

      <QuickReadModal
        story={activeStory}
        onClose={() => {
          setActiveStory(null);
          refreshFromServer();
        }}
      />
      <RadarModal
        isOpen={radarOpen}
        onClose={() => setRadarOpen(false)}
        watchlist={watchlist}
        onSave={setWatchlist}
      />
      <ExtensionModal isOpen={extensionOpen} onClose={() => setExtensionOpen(false)} />
    </>
  );
}
