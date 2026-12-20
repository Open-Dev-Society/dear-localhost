"use client";

import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { ArrowRight, Loader2, Radio, X } from "lucide-react";

const DISMISS_KEY = "dl:dismiss-feed-prompt";

function FeedButtonInner({ compact = false }: { compact?: boolean }) {
  const { pending } = useLinkStatus();
  if (compact) {
    return pending ? (
      <>
        <Loader2 size={13} className="animate-spin shrink-0" aria-hidden="true" />
        <span>Loading</span>
      </>
    ) : (
      <>
        <span>Live feed</span>
        <ArrowRight size={13} aria-hidden="true" />
      </>
    );
  }
  return pending ? (
    <>
      <Loader2 size={15} className="animate-spin shrink-0" aria-hidden="true" />
      <span>Opening live wire…</span>
    </>
  ) : (
    <>
      <Radio size={15} aria-hidden="true" />
      <span>Go to Live feed</span>
      <ArrowRight size={15} aria-hidden="true" />
    </>
  );
}

export function LiveFeedPrompt({
  storyCount,
  topHeadline,
}: {
  storyCount: number;
  topHeadline?: { slug: string; title: string; sourceName: string } | null;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // Ignore storage access restriction.
    }
    const timer = setTimeout(() => setVisible(true), 450);
    return () => clearTimeout(timer);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage access restriction.
    }
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Go to Live feed"
      className="anim-fade-up fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-3 right-3 sm:bottom-5 sm:left-auto sm:right-5 sm:w-[372px] z-50 rounded-2xl border border-line-strong bg-surface/95 backdrop-blur-md px-3.5 py-2.5 sm:p-4 shadow-sheet"
    >
      {/* Mobile compact dock bar (< 640px) */}
      <div className="flex items-center gap-2.5 sm:hidden">
        <span className="size-2 rounded-full bg-flame animate-pulse shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-flame">
            Live wire · {storyCount > 0 ? `${storyCount}+ stories` : "Live"}
          </div>
          <p className="truncate text-xs font-medium text-ink">
            {topHeadline ? topHeadline.title : "Tech, AI & science as it breaks"}
          </p>
        </div>
        <Link
          href="/feed"
          className="primary-button min-h-8 px-2.5 py-1 text-[12px] shrink-0"
        >
          <FeedButtonInner compact />
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss live feed prompt"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>

      {/* Tablet/desktop floating editorial card (>= 640px) */}
      <div className="hidden sm:block space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-flame">
            <span className="size-2 rounded-full bg-flame animate-pulse" aria-hidden="true" />
            Live wire · {storyCount > 0 ? `${storyCount}+ stories` : "11 sources"}
          </span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss live feed prompt"
            className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-1">
          <p className="font-serif text-[19px] font-semibold leading-snug tracking-[-.025em] text-ink">
            Follow tech &amp; science as it breaks.
          </p>
          {topHeadline ? (
            <p className="text-xs text-muted line-clamp-2 leading-relaxed">
              <span className="font-semibold text-ink">{topHeadline.sourceName}:</span>{" "}
              {topHeadline.title}
            </p>
          ) : (
            <p className="text-xs text-muted leading-relaxed">
              Real-time stories from Hacker News, GitHub, arXiv, Quanta, Nature, and live markets.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <Link
            href="/feed"
            className="primary-button flex-1 justify-center py-2 text-[13px]"
          >
            <FeedButtonInner />
          </Link>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-line px-3 text-xs font-medium text-muted hover:text-ink"
          >
            Later
          </button>
        </div>
      </div>
    </aside>
  );
}
