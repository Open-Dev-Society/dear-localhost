import { Flame, Clock3, MessagesSquare, Award, Sparkles, Radio } from "lucide-react";

export default function FeedLoading() {
  return (
    <>
      <header className="community-header section-masthead has-wire" aria-busy="true">
        <div className="shell">
          <div className="min-w-0 flex-1">
            <h1>
              The tech wire<span>.</span>
            </h1>
            <p className="desk-description">Tech news, research, and open-source releases.</p>
            <div className="community-controls">
              <div className="flex items-center gap-2.5 font-mono text-xs text-muted">
                <span className="size-2 rounded-full bg-flame animate-ping" aria-hidden="true" />
                <span>Syncing live wire across 12 feeds…</span>
              </div>
              <div className="w-full pt-1.5 space-y-1.5">
                <div className="h-1.5 w-full max-w-[580px] rounded-full wire-shimmer" />
                <div className="flex flex-wrap gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-3 w-14 rounded wire-shimmer" />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <aside
            aria-label="Loading latest off the wire"
            className="wire-window panel w-full lg:w-[460px] xl:w-[520px] shrink-0 p-3.5 sm:p-4 space-y-2.5 sm:space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">
                <span className="size-2 rounded-full bg-flame animate-pulse" aria-hidden="true" />
                Latest Off The Wire
              </span>
              <span className="font-mono text-[11px] text-subtle">Updating…</span>
            </div>
            <div className="flex items-center gap-3.5 pb-2.5 border-b border-line/70">
              <div className="w-20 h-14 rounded-lg wire-shimmer shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3 w-36 rounded wire-shimmer" />
                <div className="h-4 w-full rounded wire-shimmer" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-11/12 rounded wire-shimmer" />
              <div className="h-3.5 w-4/5 rounded wire-shimmer" />
            </div>
          </aside>
        </div>
      </header>

      <div className="shell community-layout feed-layout" aria-label="Loading live feed">
        <div className="community-main space-y-4">
          <div className="panel relative overflow-hidden px-4 sm:px-5">
            <div className="nav-progress-track" aria-hidden="true">
              <div className="nav-progress-bar" />
            </div>
            <div className="desk-toolbar">
              <div className="flex h-14 gap-4 sm:h-[58px] sm:gap-6 items-center text-subtle">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Flame size={16} className="text-flame" />
                  Trending
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm">
                  <Clock3 size={16} />
                  Latest
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm">
                  <MessagesSquare size={16} />
                  Discussed
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm">
                  <Award size={16} />
                  Top
                </span>
              </div>
              <div className="h-8 w-20 rounded-lg wire-shimmer" />
            </div>
            <div className="flex flex-wrap gap-2 py-3.5 border-b border-line">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-8 w-20 rounded-full wire-shimmer" />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 py-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-6 w-24 rounded-full wire-shimmer" />
              ))}
            </div>
          </div>

          {/* #01 Lead broadsheet skeleton */}
          <div
            className="panel p-5 sm:p-6 space-y-4 border-t-[3px] border-l-[3px]"
            style={{ borderTopColor: "var(--accent)", borderLeftColor: "var(--accent)" }}
          >
            <div className="flex items-center gap-2">
              <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider bg-flame-soft text-flame">
                #01 Lead
              </span>
              <div className="h-4 w-32 rounded wire-shimmer" />
              <div className="h-5 w-14 rounded-md wire-shimmer" />
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_210px] items-center">
              <div className="space-y-3">
                <div className="h-7 w-full rounded wire-shimmer" />
                <div className="h-7 w-3/4 rounded wire-shimmer" />
                <div className="h-4 w-full rounded wire-shimmer" />
                <div className="h-11 w-full rounded-lg wire-shimmer" />
              </div>
              <div className="hidden sm:block h-36 rounded-xl wire-shimmer" />
            </div>
          </div>

          {/* #02-#04 Featured dispatches spotlight skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {["#02", "#03", "#04"].map((rank) => (
              <div key={rank} className="panel p-4 space-y-3">
                <div className="h-28 w-full rounded-lg wire-shimmer" />
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-flame">{rank}</span>
                  <div className="h-3.5 w-24 rounded wire-shimmer" />
                </div>
                <div className="h-5 w-full rounded wire-shimmer" />
                <div className="h-4 w-2/3 rounded wire-shimmer" />
              </div>
            ))}
          </div>

          {/* Main stream card skeletons */}
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="panel p-5 flex items-center justify-between gap-5">
              <div className="flex-1 space-y-2.5">
                <div className="h-3.5 w-44 rounded wire-shimmer" />
                <div className="h-6 w-11/12 rounded wire-shimmer" />
                <div className="h-4 w-4/5 rounded wire-shimmer" />
              </div>
              <div className="hidden sm:block w-36 h-24 rounded-xl wire-shimmer shrink-0" />
            </div>
          ))}
        </div>

        <div className="feed-secondary">
          <div className="community-side space-y-5">
            <div className="panel p-5 space-y-3">
              <div className="flex items-center gap-2 text-ink font-serif text-xl font-semibold">
                <Sparkles size={16} className="text-flame" />
                <span>Market pulse</span>
              </div>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-8 w-full rounded-lg wire-shimmer" />
              ))}
            </div>
            <div className="panel p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-ink font-serif text-xl font-semibold">
                <Radio size={17} className="text-flame" />
                <span>Sources</span>
              </div>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-7 w-full rounded-lg wire-shimmer" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
