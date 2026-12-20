export default function FeedLoading() {
  return (
    <>
      <header className="community-header section-masthead has-wire" aria-busy="true">
        <div className="shell">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="h-12 w-72 max-w-full rounded-xl bg-surface-2 animate-pulse" />
            <div className="h-4 w-80 max-w-full rounded-md bg-surface-2 animate-pulse" />
            <div className="flex items-center gap-3 pt-1">
              <div className="h-7 w-28 rounded-full bg-surface-2 animate-pulse" />
              <div className="h-4 w-24 rounded-md bg-surface-2 animate-pulse" />
              <div className="h-4 w-20 rounded-md bg-surface-2 animate-pulse" />
            </div>
            <div className="h-2 w-full max-w-[580px] rounded-full bg-surface-2 animate-pulse" />
          </div>
          <div className="panel w-full lg:w-[460px] xl:w-[520px] shrink-0 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <div className="h-3.5 w-32 rounded bg-surface-2 animate-pulse" />
              <div className="h-3.5 w-24 rounded bg-surface-2 animate-pulse" />
            </div>
            <div className="flex items-center gap-3.5 pb-2 border-b border-line/70">
              <div className="w-20 h-14 rounded-lg bg-surface-2 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-32 rounded bg-surface-2 animate-pulse" />
                <div className="h-4 w-full rounded bg-surface-2 animate-pulse" />
              </div>
            </div>
            <div className="h-3.5 w-4/5 rounded bg-surface-2 animate-pulse" />
            <div className="h-3.5 w-3/4 rounded bg-surface-2 animate-pulse" />
          </div>
        </div>
      </header>

      <div className="shell community-layout feed-layout" aria-label="Loading live feed">
        <div className="community-main space-y-4">
          <div className="panel px-4 sm:px-5 py-3 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-5">
                <div className="h-5 w-20 rounded bg-surface-2 animate-pulse" />
                <div className="h-5 w-16 rounded bg-surface-2 animate-pulse" />
                <div className="h-5 w-24 rounded bg-surface-2 animate-pulse" />
                <div className="h-5 w-14 rounded bg-surface-2 animate-pulse" />
              </div>
              <div className="h-8 w-20 rounded-lg bg-surface-2 animate-pulse" />
            </div>
            <div className="flex flex-wrap gap-2 py-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-8 w-20 rounded-full bg-surface-2 animate-pulse" />
              ))}
            </div>
          </div>

          {/* Lead card skeleton */}
          <div className="panel p-6 space-y-4">
            <div className="flex items-center gap-2">
              <div className="h-5 w-16 rounded bg-flame-soft animate-pulse" />
              <div className="h-4 w-28 rounded bg-surface-2 animate-pulse" />
              <div className="h-5 w-14 rounded bg-surface-2 animate-pulse" />
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_200px] items-center">
              <div className="space-y-2.5">
                <div className="h-7 w-full rounded bg-surface-2 animate-pulse" />
                <div className="h-7 w-4/5 rounded bg-surface-2 animate-pulse" />
                <div className="h-4 w-full rounded bg-surface-2 animate-pulse" />
                <div className="h-10 w-full rounded-lg bg-surface-2/80 animate-pulse" />
              </div>
              <div className="hidden sm:block h-36 rounded-xl bg-surface-2 animate-pulse" />
            </div>
          </div>

          {/* Spotlight trio skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="panel p-4 space-y-3">
                <div className="h-24 w-full rounded-lg bg-surface-2 animate-pulse" />
                <div className="h-3 w-24 rounded bg-surface-2 animate-pulse" />
                <div className="h-5 w-full rounded bg-surface-2 animate-pulse" />
                <div className="h-4 w-2/3 rounded bg-surface-2 animate-pulse" />
              </div>
            ))}
          </div>

          {/* Stream card skeletons */}
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="panel p-5 flex items-center justify-between gap-5">
              <div className="flex-1 space-y-2.5">
                <div className="h-3.5 w-44 rounded bg-surface-2 animate-pulse" />
                <div className="h-6 w-11/12 rounded bg-surface-2 animate-pulse" />
                <div className="h-4 w-4/5 rounded bg-surface-2 animate-pulse" />
              </div>
              <div className="hidden sm:block w-36 h-24 rounded-xl bg-surface-2 animate-pulse shrink-0" />
            </div>
          ))}
        </div>

        <div className="feed-secondary">
          <div className="community-side space-y-5">
            <div className="panel p-5 space-y-3">
              <div className="h-6 w-32 rounded bg-surface-2 animate-pulse" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-9 w-full rounded-lg bg-surface-2 animate-pulse" />
              ))}
            </div>
            <div className="panel p-5 space-y-2.5">
              <div className="h-6 w-28 rounded bg-surface-2 animate-pulse" />
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-7 w-full rounded-lg bg-surface-2 animate-pulse" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
