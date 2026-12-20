import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStories, getStoryComments } from "@/db/queries";
import { resolveOrSyncStoryBySlug } from "@/lib/live-sync";
import { enrichStoryForReader } from "@/lib/article-reader";
import { SITE_CONFIG } from "@/lib/constants";
import { getReaderIdFromCookies } from "@/lib/reader";
import { StoryReactionBar } from "@/components/stories/StoryReactionBar";
import { Avatar, SourceMark } from "@/components/feed/Marks";
import { StoryCover } from "@/components/feed/StoryCover";
import { CopyIssueLink } from "@/components/publication/IssuePreview";
import { WeeklySignup } from "@/components/publication/Newsletter";
import { CommentThread } from "@/components/forum/CommentThread";
import { ArrowLeft, ArrowUpRight, FileText, GitBranch, MessageSquare } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const story = await resolveOrSyncStoryBySlug((await params).slug);
  if (!story) return { title: "Thread Not Found" };
  return { title: story.title, description: story.summary };
}

function formatPublishedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const readerId = await getReaderIdFromCookies();
  const story = await resolveOrSyncStoryBySlug((await params).slug, readerId);
  if (!story) notFound();

  const related = (await getStories({ category: story.category, limit: 6, readerId })).filter(
    (s) => s.id !== story.id,
  );
  const reactions = (
    <StoryReactionBar
      storyId={story.id}
      initialCounts={{
        upvotes: story.upvotes,
        fireCount: story.fireCount,
        mindblownCount: story.mindblownCount,
        bullishCount: story.bullishCount,
        skepticCount: story.skepticCount,
      }}
      initialReactions={story.myReactions}
      initialBookmarked={story.hasBookmarked}
    />
  );
  const recommendations = related.length ? (
    <section className="related-stories">
      <h2>More in {story.category}</h2>
      {related.slice(0, 4).map((item) => (
        <Link key={item.id} href={"/story/" + item.slug}>
          <div>
            <span className="story-meta">
              <SourceMark source={item.sourceName} />
              {item.sourceName}
            </span>
            <h3>{item.title}</h3>
          </div>
          <StoryCover story={item} className="size-[68px] shrink-0" />
        </Link>
      ))}
    </section>
  ) : null;
  const back = story.sourceName === "Community" ? "/forum" : "/feed";
  const navigation = (
    <div className="reader-nav" data-story-section={back}>
      <Link href={back}>
        <ArrowLeft size={16} />
        {back === "/forum" ? "Forum" : "Live feed"}
      </Link>
      <CopyIssueLink label="Story link" />
    </div>
  );

  if (story.sourceName === "Community") {
    return (
      <div className="shell reader-thread">
        {navigation}
        <div className="reader-grid">
          <article>
            <header className="reader-heading">
              <p className="byline">
                <span />
                Forum · {story.category}
              </p>
              <h1>{story.title}</h1>
              <div className="reader-author">
                <Avatar name={story.author} />
                <strong>{story.author}</strong>
                <time dateTime={story.publishedAt}>{formatPublishedDate(story.publishedAt)}</time>
              </div>
            </header>
            <div className="reader-prose">
              <p className="whitespace-pre-wrap">{story.summary}</p>
              {story.whyItMatters &&
                story.whyItMatters !== `Shared by a reader in the ${SITE_CONFIG.name} forum.` && (
                  <p>{story.whyItMatters}</p>
                )}
              {/^https?:\/\//i.test(story.sourceUrl) && (
                <a className="source-button" href={story.sourceUrl} rel="ugc nofollow">
                  Visit {story.domain} <ArrowUpRight size={15} />
                </a>
              )}
            </div>
            {reactions}
            <CommentThread storyId={story.id} initialComments={await getStoryComments(story.id)} />
          </article>
          <aside>
            <WeeklySignup />
            {recommendations}
          </aside>
        </div>
      </div>
    );
  }

  const [enriched, comments] = await Promise.all([
    enrichStoryForReader(story),
    Promise.resolve(await getStoryComments(story.id)),
  ]);

  const displayAuthor = enriched.author || story.author;
  const displayDate = formatPublishedDate(enriched.publishedTime || story.publishedAt);
  const displayReadMinutes = enriched.readMinutes || story.readMinutes;

  // Curated local body paragraphs (avoiding summary echo & generic boilerplate)
  const storedBodyParagraphs = (story.body || "")
    .split("\n\n")
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 0 &&
        p !== story.summary.trim() &&
        !p.startsWith("Indexed live from ") &&
        !p.startsWith("Bull Case:") &&
        !p.startsWith("Bear Case:") &&
        !p.startsWith("Source:"),
    );

  // Use live-extracted article/README/abstract paragraphs first, then stored editorial body
  const articleParagraphs =
    enriched.paragraphs.length > 0
      ? enriched.paragraphs.filter(
          (p) =>
            p.trim().slice(0, 70).toLowerCase() !== story.summary.trim().slice(0, 70).toLowerCase(),
        )
      : storedBodyParagraphs;

  const isEditorialCurated =
    story.sourceName === "Open Forum Brief" ||
    story.sourceName === "Market Pulse" ||
    story.sourceName === "Silicon Watch" ||
    story.sourceName === "Founder Wire" ||
    story.sourceName === "GitHub / Dev" ||
    story.sourceName === "Frontier Lab" ||
    story.sourceName === "Product Radar" ||
    story.sourceName === "Fintech Wire" ||
    story.sourceName === "Kyber" ||
    story.sourceName === "Open Dispatch" ||
    story.sourceName === "Mergefinch" ||
    story.sourceName === SITE_CONFIG.name;

  const topicsList = enriched.topics?.length ? enriched.topics : (enriched.paper?.keywords ?? []);

  const stats = story.repoStats;
  const sourceActivity = stats.hnScore
    ? `${stats.hnScore.toLocaleString("en-US")} points${stats.hnComments != null ? " and " + stats.hnComments.toLocaleString("en-US") + " comments" : ""} on Hacker News`
    : stats.lobstersScore
      ? `${stats.lobstersScore} points${stats.lobstersComments != null ? " and " + stats.lobstersComments + " replies" : ""} on Lobsters`
      : null;
  const isRanked = /^Ranked (among|on) /i.test(story.summary);
  const withCover = !!story.imageUrl || story.isFeatured;
  const sourceLabel = enriched.github
    ? "Repository overview"
    : enriched.paper
      ? "Paper abstract"
      : enriched.fetchedFromSource
        ? "From " + story.domain
        : "Story details";
  return (
    <>
      <header className="letterhead reader-hero">
        <div className="shell">
          {navigation}
          <div className={withCover ? "reader-lead" : "reader-lead no-cover"}>
            <div className="reader-heading">
              <div className="reader-meta">
                <SourceMark source={story.sourceName} />
                {story.sourceName}
                <span>·</span>
                {story.category}
                <span>·</span>
                {displayReadMinutes} min read
              </div>
              <h1
                className={
                  !/\s/.test(story.title) && story.title.length > 18 ? "long-identifier" : undefined
                }
              >
                {story.title}
              </h1>
              {!isRanked && <p className="reader-deck">{story.summary}</p>}
              {sourceActivity && <p className="source-activity">{sourceActivity}</p>}
              <div className="reader-author">
                <Avatar name={displayAuthor} />
                <strong>
                  {!enriched.author && sourceActivity ? "Shared by " : ""}
                  {displayAuthor}
                </strong>
                <span>·</span>
                {displayDate}
              </div>
              <div className="reader-actions">
                <a
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="source-button"
                >
                  Read original <ArrowUpRight size={16} />
                </a>
                <a href="#forum">
                  <MessageSquare size={16} />
                  {story.commentCount
                    ? story.commentCount +
                      (story.commentCount === 1 ? " forum reply" : " forum replies")
                    : "Start the discussion"}
                </a>
              </div>
            </div>
            {withCover && <StoryCover story={story} className="reader-cover" />}
          </div>
        </div>
      </header>
      <div className="shell reader-grid">
        <article>
          <section className="reader-prose">
            {articleParagraphs.length > 0 ? (
              <>
                <h2>{sourceLabel}</h2>
                {articleParagraphs.map((paragraph, i) => (
                  <p key={i} dir="auto">
                    {paragraph}
                  </p>
                ))}
                {enriched.headings.length > 0 && (
                  <details className="source-outline">
                    <summary>Sections in the original article</summary>
                    <ul>
                      {enriched.headings.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            ) : (
              <p>
                Read the full story on{" "}
                <a
                  className="section-link"
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {story.domain}&nbsp;<ArrowUpRight aria-hidden="true" size={16} className="inline-block shrink-0 align-[-0.15em]" />
                </a>
                .
              </p>
            )}
            {isEditorialCurated && story.crispyTake.length >= 3 && (
              <section className="story-points">
                <h2>Key points</h2>
                <ol>
                  {story.crispyTake.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ol>
              </section>
            )}
            {topicsList.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {topicsList.map((tag) => (
                  <span key={tag} className="rounded bg-surface-2 px-2 py-1 text-xs text-muted">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
            {articleParagraphs.length > 0 && (
              <a
                className="source-more"
                href={story.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Continue on {story.domain} <ArrowUpRight size={16} />
              </a>
            )}
          </section>
          {reactions}
          <CommentThread storyId={story.id} initialComments={comments} />
        </article>
        <aside>
          <WeeklySignup />
          {(enriched.github || enriched.paper) && (
            <section className="source-details">
              <h2>{enriched.github ? "Repository details" : "Research details"}</h2>
              <dl className="space-y-2 text-sm">
                {enriched.github && (
                  <>
                    <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
                      <dt className="text-muted">Stars / Forks</dt>
                      <dd className="font-semibold text-ink tabular-nums">
                        ★ {enriched.github.stars.toLocaleString()} /{" "}
                        {enriched.github.forks.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted">Open Issues</dt>
                      <dd className="text-ink tabular-nums">
                        {enriched.github.openIssues.toLocaleString()}
                      </dd>
                    </div>
                    {enriched.github.language && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">Language</dt>
                        <dd className="text-ink">{enriched.github.language}</dd>
                      </div>
                    )}
                    {enriched.github.license && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">License</dt>
                        <dd className="text-ink">{enriched.github.license}</dd>
                      </div>
                    )}
                  </>
                )}

                {enriched.paper && (
                  <>
                    <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
                      <dt className="text-muted">arXiv ID</dt>
                      <dd className="font-semibold text-ink">{enriched.paper.arxivId}</dd>
                    </div>
                    {enriched.paper.authors.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <dt className="text-muted">Authors</dt>
                        <dd className="text-[11px] text-ink leading-relaxed">
                          {enriched.paper.authors.join(", ")}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
              <div className="space-y-2">
                {enriched.paper && (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={enriched.paper.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-line bg-surface-2 text-[11px] font-semibold text-ink hover:border-flame"
                    >
                      <FileText className="w-3 h-3 text-flame" />
                      <span>arXiv PDF</span>
                    </a>
                    <a
                      href={enriched.paper.arxivUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-line bg-surface-2 text-[11px] font-semibold text-ink hover:border-flame"
                    >
                      <span>Abstract</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {enriched.github?.homepage && (
                  <a
                    href={enriched.github.homepage}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-between px-3 py-2 rounded-xl border border-line bg-surface-2 text-xs font-medium text-ink hover:border-line-strong transition-colors"
                  >
                    <span>Project Homepage</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}

                {enriched.paper?.githubRepo && (
                  <a
                    href={enriched.paper.githubRepo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-between px-3 py-2 rounded-xl border border-line bg-surface-2 text-xs font-medium text-ink hover:border-line-strong transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-flame" />
                      <span>Paper Code Repo</span>
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </section>
          )}
          {recommendations}
        </aside>
      </div>
    </>
  );
}
