"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import type { StoryRecord } from "@/types";
import { CATEGORY_STYLE } from "@/lib/constants";
import { formatRelativeTime } from "@/lib/utils";
import { SourceMark } from "@/components/feed/Marks";
import { StoryCover } from "@/components/feed/StoryCover";
import { ArrowRight, MessageSquare } from "lucide-react";

interface PulseWindowProps {
  stories: StoryRecord[];
  excludeLeadId?: number;
}

export function PulseWindow({ stories, excludeLeadId }: PulseWindowProps) {
  const newestDispatches = useMemo(() => {
    const sorted = [...stories].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );
    const nonLead =
      excludeLeadId !== undefined && sorted.length > 3
        ? sorted.filter((s) => s.id !== excludeLeadId)
        : sorted;
    return nonLead.slice(0, 12);
  }, [stories, excludeLeadId]);

  const visualDispatch = useMemo(
    () => newestDispatches.slice(0, 6).find((s) => Boolean(s.imageUrl)) ?? newestDispatches[0],
    [newestDispatches],
  );

  const wireList = useMemo(
    () => newestDispatches.filter((s) => s.id !== visualDispatch?.id).slice(0, 2),
    [newestDispatches, visualDispatch],
  );

  if (!visualDispatch && wireList.length === 0) return null;

  return (
    <aside
      aria-label="Latest off the wire"
      className="wire-window panel w-full lg:w-[460px] xl:w-[520px] shrink-0 p-3.5 sm:p-4 space-y-2.5 sm:space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">
          <span className="size-2 rounded-full bg-flame animate-pulse" aria-hidden="true" />
          Latest Off The Wire
        </span>
        <Link
          href="/forum"
          className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-flame hover:underline"
        >
          <MessageSquare className="size-3" aria-hidden="true" />
          <span>Join debates</span>
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      </div>

      {visualDispatch && (
        <Link
          href={`/story/${visualDispatch.slug}`}
          className="group flex items-center gap-3.5 pb-2.5 border-b border-line/70"
        >
          <StoryCover
            story={visualDispatch}
            className="wire-cover w-20 h-14 shrink-0 rounded-lg"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-subtle">
              <SourceMark source={visualDispatch.sourceName} />
              <span className="truncate font-medium text-muted">
                {visualDispatch.sourceName}
              </span>
              <span>·</span>
              <time suppressHydrationWarning dateTime={visualDispatch.publishedAt}>
                {formatRelativeTime(visualDispatch.publishedAt)}
              </time>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-sans font-semibold"
                style={{
                  color: CATEGORY_STYLE[visualDispatch.category].accent,
                  backgroundColor: CATEGORY_STYLE[visualDispatch.category].softBg,
                }}
              >
                {visualDispatch.category}
              </span>
            </div>
            <p className="font-serif text-[15px] font-semibold text-ink group-hover:text-flame line-clamp-2 leading-snug tracking-[-.02em] transition-colors">
              {visualDispatch.title}
            </p>
          </div>
        </Link>
      )}

      <div className="space-y-2">
        {wireList.map((item) => (
          <Link
            key={item.id}
            href={`/story/${item.slug}`}
            className="group flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <SourceMark source={item.sourceName} />
              <span className="text-[13px] font-medium text-ink group-hover:text-flame truncate transition-colors">
                {item.title}
              </span>
            </div>
            <time
              suppressHydrationWarning
              dateTime={item.publishedAt}
              className="font-mono text-[11px] text-subtle shrink-0"
            >
              {formatRelativeTime(item.publishedAt)}
            </time>
          </Link>
        ))}
      </div>
    </aside>
  );
}
